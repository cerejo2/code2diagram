// Model + final layout → draw.io file (uncompressed mxGraph XML), so a diagram
// can be edited by hand afterwards. Classes and tables are draw.io's own
// stacked containers (one cell per member), Chen and flowcharts use draw.io's
// shapes, and crow's foot ends use its native ER arrows. Positions and line
// routes are the ones on screen; colours come from the scene.
import type { Note } from '../app/state/edits';
import type { Layout, PlacedLabel, Point, Rect, Trunk } from '../layout/types';
import { formatAttribute, formatOperation } from '../model/format';
import type { DiagramEdge, DiagramModel, DiagramNode, Member } from '../model/types';
import type { Prim, Scene } from '../render/scene';
import type { Theme } from '../render/themes';
import { isKey, liveEdges, shown, UML_KINDS } from './common';

export interface DrawioInput {
  model: DiagramModel;
  layout: Layout;
  scene: Scene;
  theme: Theme;
  title?: string;
  notes?: readonly Note[];
}

const xml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r?\n/g, '&#xa;');
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const r2 = (v: number) => Math.round(v * 100) / 100;
type Style = Record<string, string | number | boolean | undefined>;
const style = (o: Style) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => (v === true ? k : `${k}=${v}`))
    .join(';') + ';';

/** First family of a CSS font stack, without quotes. */
const family = (stack: string) =>
  stack
    .split(',')[0]!
    .trim()
    .replace(/^['"]|['"]$/g, '');

interface Cell {
  id: string;
  value: string;
  style: string;
  parent: string;
  vertex?: boolean;
  edge?: { source?: string; target?: string; points: Point[]; from?: Point; to?: Point };
  geo?: Rect;
  /** Edge label child: position along the edge (-1..1) and offset. */
  rel?: { x: number; offset: Point };
}

function cellXml(c: Cell): string {
  const attrs = [
    `id="${xml(c.id)}"`,
    `value="${xml(c.value)}"`,
    `style="${xml(c.style)}"`,
    `parent="${xml(c.parent)}"`,
  ];
  if (c.vertex) attrs.push('vertex="1"');
  if (c.edge) {
    attrs.push('edge="1"');
    if (c.edge.source) attrs.push(`source="${xml(c.edge.source)}"`);
    if (c.edge.target) attrs.push(`target="${xml(c.edge.target)}"`);
    const pts = c.edge.points.map((p) => `<mxPoint x="${r2(p.x)}" y="${r2(p.y)}"/>`).join('');
    const ends = [
      c.edge.from && !c.edge.source
        ? `<mxPoint x="${r2(c.edge.from.x)}" y="${r2(c.edge.from.y)}" as="sourcePoint"/>`
        : '',
      c.edge.to && !c.edge.target ? `<mxPoint x="${r2(c.edge.to.x)}" y="${r2(c.edge.to.y)}" as="targetPoint"/>` : '',
    ].join('');
    return `<mxCell ${attrs.join(' ')}><mxGeometry relative="1" as="geometry">${ends}${pts ? `<Array as="points">${pts}</Array>` : ''}</mxGeometry></mxCell>`;
  }
  if (c.rel) {
    attrs.push('vertex="1"', 'connectable="0"');
    return `<mxCell ${attrs.join(' ')}><mxGeometry x="${r2(c.rel.x)}" relative="1" as="geometry"><mxPoint x="${r2(c.rel.offset.x)}" y="${r2(c.rel.offset.y)}" as="offset"/></mxGeometry></mxCell>`;
  }
  const g = c.geo!;
  return `<mxCell ${attrs.join(' ')}><mxGeometry x="${r2(g.x)}" y="${r2(g.y)}" width="${r2(g.width)}" height="${r2(g.height)}" as="geometry"/></mxCell>`;
}

/** Fill and stroke of the first outline the scene drew for a node. */
function paintOf(scene: Scene, id: string, theme: Theme): { fill: string; stroke: string } {
  const body = scene.nodes.find((n) => n.id === id)?.body ?? [];
  const p = body.find((b): b is Exclude<Prim, { t: 'text' }> => b.t !== 'text' && b.fill !== 'none');
  return { fill: p?.fill ?? theme.fills.classifier, stroke: p && p.stroke !== 'none' ? p.stroke : theme.stroke };
}

/** Where a point sits on a rectangle, as draw.io's 0..1 constraint. */
const constraint = (p: Point, r: Rect) => ({
  x: Math.min(1, Math.max(0, (p.x - r.x) / r.width)),
  y: Math.min(1, Math.max(0, (p.y - r.y) / r.height)),
});

function polylineLength(pts: readonly Point[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  return s;
}

function pointAt(pts: readonly Point[], t: number): Point {
  let left = polylineLength(pts) * t;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= d && d > 0) return { x: a.x + ((b.x - a.x) * left) / d, y: a.y + ((b.y - a.y) * left) / d };
    left -= d;
  }
  return pts[pts.length - 1]!;
}

export function toDrawio({ model, layout, scene, theme, title, notes = [] }: DrawioInput): string {
  const cells: Cell[] = [];
  const font = family(theme.fontFamily);
  const text = theme.text;
  const base = { fontFamily: font, fontColor: text, fontSize: theme.size.member, html: 1, whiteSpace: 'wrap' };
  const ids = new Map<string, string>();
  model.nodes.forEach((n, i) => ids.set(n.id, `n${i + 1}`));
  const uml = UML_KINDS.has(model.kind);
  const table = model.kind === 'sql.ssms' || model.kind === 'sql.crowsfoot';
  /** Column cells of the relational schema, for FK lines that start and end at a cell. */
  const columnCell = new Map<string, string>();

  for (const n of model.nodes) {
    const box = layout.nodes[n.id];
    if (!box) continue;
    const id = ids.get(n.id)!;
    const paint = paintOf(scene, n.id, theme);
    if (n.kind === 'collaboration')
      // A design pattern: the UML collaboration, a dashed ellipse with the pattern's name.
      cells.push({
        id,
        value: shown(n),
        style: style({
          ellipse: true,
          dashed: 1,
          dashPattern: '7 5',
          fillColor: theme.background,
          strokeColor: paint.stroke,
          ...base,
          fontSize: theme.size.name,
        }),
        parent: '1',
        vertex: true,
        geo: box,
      });
    else if (uml || table) cells.push(...stacked(n, id, box, paint, base, theme, table));
    else if (model.kind === 'sql.relational') cells.push(...relational(n, id, box, paint, base, theme, columnCell));
    else
      cells.push({
        id,
        value: shown(n),
        style: shapeStyle(n, paint, base, theme),
        parent: '1',
        vertex: true,
        geo: box,
      });

    // Chen attributes: ovals around the entity, each tied to it by a plain line.
    (layout.attributes?.[n.id] ?? []).forEach((r, i) => {
      const m = n.attributes?.[i];
      if (!m) return;
      const aid = `${id}a${i + 1}`;
      const key = isKey(m);
      cells.push({
        id: aid,
        value: m.name,
        style: style({
          ellipse: true,
          shape: m.flags?.includes('multivalued') ? 'doubleEllipse' : undefined,
          fillColor: theme.fills.attribute,
          strokeColor: paint.stroke,
          ...base,
          fontStyle: key ? 4 : undefined,
        }),
        parent: '1',
        vertex: true,
        geo: r,
      });
      cells.push({
        id: `${aid}e`,
        value: '',
        style: style({ endArrow: 'none', html: 1, strokeColor: paint.stroke }),
        parent: '1',
        edge: { source: aid, target: id, points: [] },
      });
    });
  }

  const trunkOf = new Map<string, Trunk>();
  for (const t of layout.trunks) for (const e of t.edges) trunkOf.set(e, t);
  const isaCircle = new Map<Trunk, string>();

  liveEdges(model).forEach((e, i) => {
    const eid = `e${i + 1}`;
    const route = layout.edges[e.id];
    const trunk = trunkOf.get(e.id);
    const fromBox = layout.nodes[e.from.node];
    const toBox = layout.nodes[e.to.node];
    let source = ids.get(e.from.node);
    let target = ids.get(e.to.node);
    if (model.kind === 'sql.relational') {
      source = (e.from.column && columnCell.get(`${e.from.node}|${e.from.column}`)) || source;
      target = (e.to.column && columnCell.get(`${e.to.node}|${e.to.column}`)) || target;
    }
    let pts: Point[] = route?.points ?? [];
    if (trunk) {
      const b = trunk.branches[trunk.edges.indexOf(e.id)] ?? [];
      if (trunk.kind === 'isa') {
        // The circle is a shape of its own: children → circle, circle → parent.
        let c = isaCircle.get(trunk);
        if (!c) {
          c = `isa${isaCircle.size + 1}`;
          isaCircle.set(trunk, c);
          const at = trunk.stem[0]!;
          cells.push({
            id: c,
            value: '',
            style: style({ ellipse: true, fillColor: theme.background, strokeColor: theme.stroke, html: 1 }),
            parent: '1',
            vertex: true,
            geo: { x: at.x - 11, y: at.y - 11, width: 22, height: 22 },
          });
          cells.push(edgeCell(`${c}s`, c, ids.get(trunk.parent), trunk.stem.slice(1, -1), 'none', theme, font));
        }
        pts = b;
        target = c;
        cells.push(edgeCell(eid, source, target, pts.slice(1, -1), 'none', theme, font, fromBox, undefined, pts));
        return;
      }
      const bar = b[b.length - 1];
      pts = bar ? [...b, { x: trunk.stem[0]!.x, y: bar.y }, ...trunk.stem] : trunk.stem;
    }
    const s = edgeStyle(e, model.kind);
    const cell = edgeCell(eid, source, target, pts.slice(1, -1), s, theme, font, fromBox, toBox, pts);
    cells.push(cell);
    for (const [k, l] of (route?.labels ?? []).entries())
      cells.push(labelCell(`${eid}l${k + 1}`, eid, l, pts, theme, font));
  });

  // UML notes and their dashed links.
  for (const note of notes) {
    const sn = scene.nodes.find((n) => n.id === `note:${note.id}`);
    const id = `note${note.id}`;
    cells.push({
      id,
      value: note.text,
      style: style({
        shape: 'note',
        size: 14,
        align: 'left',
        verticalAlign: 'top',
        spacingLeft: 6,
        fillColor: '#fffbe6',
        strokeColor: theme.stroke,
        ...base,
      }),
      parent: '1',
      vertex: true,
      geo: sn?.box ?? { x: note.x, y: note.y, width: 160, height: 60 },
    });
    note.links.forEach((l, k) => {
      if (ids.has(l))
        cells.push({
          id: `${id}l${k}`,
          value: '',
          style: style({ endArrow: 'none', dashed: 1, html: 1, strokeColor: theme.stroke }),
          parent: '1',
          edge: { source: id, target: ids.get(l), points: [] },
        });
    });
  }

  const name = xml(title ?? model.title ?? model.kind);
  return [
    `<mxfile host="Code2Diagram" type="device">`,
    `<diagram id="code2diagram" name="${name}">`,
    `<mxGraphModel dx="0" dy="0" grid="1" gridSize="8" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="${Math.ceil(scene.width)}" pageHeight="${Math.ceil(scene.height)}" math="0" shadow="0" background="${xml(theme.background)}">`,
    '<root><mxCell id="0"/><mxCell id="1" parent="0"/>',
    ...cells.map(cellXml),
    '</root></mxGraphModel></diagram></mxfile>',
    '',
  ].join('\n');
}

function edgeCell(
  id: string,
  source: string | undefined,
  target: string | undefined,
  points: Point[],
  s: string | Style,
  theme: Theme,
  font: string,
  fromBox?: Rect,
  toBox?: Rect,
  all?: Point[],
): Cell {
  const extra: Style = typeof s === 'string' ? { endArrow: s, startArrow: 'none' } : { ...s };
  const first = all?.[0];
  const last = all?.[all.length - 1];
  if (first && fromBox) {
    const c = constraint(first, fromBox);
    Object.assign(extra, { exitX: r2(c.x), exitY: r2(c.y), exitDx: 0, exitDy: 0, exitPerimeter: 0 });
  }
  if (last && toBox) {
    const c = constraint(last, toBox);
    Object.assign(extra, { entryX: r2(c.x), entryY: r2(c.y), entryDx: 0, entryDy: 0, entryPerimeter: 0 });
  }
  return {
    id,
    value: '',
    style: style({
      edgeStyle: points.length ? 'orthogonalEdgeStyle' : undefined,
      rounded: 0,
      html: 1,
      strokeColor: theme.stroke,
      fontColor: theme.text,
      fontFamily: font,
      fontSize: theme.size.label,
      ...extra,
    }),
    parent: '1',
    edge: { source, target, points, from: first, to: last },
  };
}

/** A role, multiplicity or flow label kept where the layout placed it, but tied to its line. */
function labelCell(id: string, edge: string, l: PlacedLabel, pts: Point[], theme: Theme, font: string): Cell {
  const centre = { x: l.x + l.width / 2, y: l.y + l.height / 2 };
  const x = l.at === 'source' ? -1 : l.at === 'target' ? 1 : 0;
  const anchor = pts.length ? (x === -1 ? pts[0]! : x === 1 ? pts[pts.length - 1]! : pointAt(pts, 0.5)) : centre;
  return {
    id,
    value: l.text,
    style: style({
      edgeLabel: true,
      resizable: 0,
      html: 1,
      align: 'center',
      verticalAlign: 'middle',
      labelBackgroundColor: 'none',
      fontColor: theme.text,
      fontFamily: font,
      fontSize: theme.size.label,
    }),
    parent: edge,
    rel: { x, offset: { x: centre.x - anchor.x, y: centre.y - anchor.y } },
  };
}

function erEnd(mult: string | undefined): string {
  const m = mult ?? '1';
  const many = /\*|n|m/i.test(m);
  const optional = m.startsWith('0');
  if (many) return optional ? 'ERzeroToMany' : 'ERoneToMany';
  return optional ? 'ERzeroToOne' : 'ERmandOne';
}

function edgeStyle(e: DiagramEdge, kind: DiagramModel['kind']): Style {
  switch (e.kind) {
    case 'generalization':
      return { endArrow: 'block', endFill: 0, endSize: 14, startArrow: 'none' };
    case 'realization':
      return { endArrow: 'block', endFill: 0, endSize: 14, startArrow: 'none', dashed: 1, dashPattern: '8 6' };
    case 'composition':
    case 'aggregation':
      return {
        startArrow: 'diamondThin',
        startFill: e.kind === 'composition' ? 1 : 0,
        startSize: 16,
        endArrow: e.to.navigable ? 'open' : 'none',
      };
    case 'association':
      return { startArrow: e.from.navigable ? 'open' : 'none', endArrow: e.to.navigable ? 'open' : 'none' };
    case 'dependency':
    case 'uses':
      return { endArrow: 'open', startArrow: 'none', dashed: 1, dashPattern: '6 5' };
    case 'nesting':
      return { endArrow: 'circlePlus', endFill: 0, startArrow: 'none' };
    case 'binding':
      return { endArrow: 'none', startArrow: 'none', dashed: 1, dashPattern: '4 4' };
    case 'include':
    case 'source':
      return { endArrow: 'open', startArrow: 'none' };
    case 'call':
    case 'flow':
      return { endArrow: 'block', endFill: 1, endSize: 8, startArrow: 'none' };
    case 'foreign-key':
      if (kind === 'sql.relational') return { endArrow: 'block', endFill: 1, endSize: 8, startArrow: 'none' };
      if (kind === 'sql.ssms')
        return { startArrow: 'ERmany', endArrow: 'ERone', strokeWidth: 2, startSize: 10, endSize: 10 };
      return { startArrow: erEnd(e.from.multiplicity), endArrow: erEnd(e.to.multiplicity), startSize: 12, endSize: 12 };
    case 'participation':
      return e.from.total || e.to.total
        ? { endArrow: 'none', startArrow: 'none', shape: 'link' }
        : { endArrow: 'none', startArrow: 'none' };
    default:
      return { endArrow: 'none', startArrow: 'none' };
  }
}

function shapeStyle(
  n: DiagramNode,
  paint: { fill: string; stroke: string },
  base: Record<string, string | number>,
  theme: Theme,
): string {
  const common = { fillColor: paint.fill, strokeColor: paint.stroke, ...base, fontSize: theme.size.flow };
  switch (n.kind) {
    case 'terminator':
      return style({ rounded: 1, arcSize: 50, ...common });
    case 'decision':
      return style({ rhombus: true, ...common });
    case 'io':
      return style({ shape: 'parallelogram', perimeter: 'parallelogramPerimeter', fixedSize: 1, size: 14, ...common });
    case 'subroutine':
      return style({ shape: 'process', backgroundOutline: 1, size: 0.08, ...common });
    case 'connector':
      return style({ ellipse: true, ...common });
    case 'entity':
      return style({ rounded: 0, ...common, fontSize: theme.size.name, fontStyle: 1 });
    case 'weak-entity':
      return style({ shape: 'ext', margin: 3, double: 1, ...common, fontSize: theme.size.name, fontStyle: 1 });
    case 'relationship':
      return style({ shape: 'rhombus', perimeter: 'rhombusPerimeter', ...common, fontSize: theme.size.name });
    case 'identifying-relationship':
      return style({
        shape: 'rhombus',
        perimeter: 'rhombusPerimeter',
        double: 1,
        ...common,
        fontSize: theme.size.name,
      });
    case 'external':
      return style({ rounded: 1, dashed: 1, ...common, fontSize: theme.size.name });
    case 'package':
      return style({
        shape: 'folder',
        tabWidth: 60,
        tabHeight: 14,
        tabPosition: 'left',
        ...common,
        fontSize: theme.size.name,
        fontStyle: 1,
        verticalAlign: 'top',
        spacingTop: 16,
      });
    case 'source-file':
    case 'header-file':
    case 'script':
      return style({ shape: 'note', size: 12, ...common, fontSize: theme.size.name });
    default:
      return style({ rounded: 1, arcSize: 12, ...common, fontSize: theme.size.name });
  }
}

/** A class or table as draw.io's own stacked container: name on top, one cell per member. */
function stacked(
  n: DiagramNode,
  id: string,
  box: Rect,
  paint: { fill: string; stroke: string },
  base: Record<string, string | number>,
  theme: Theme,
  table: boolean,
): Cell[] {
  const stereo = table ? [] : (n.stereotypes ?? []).map((s) => `«${s}»`);
  const head = stereo.length ? 40 : 28;
  const attrs = n.attributes ?? [];
  const ops = table ? [] : (n.operations ?? []);
  const sep = attrs.length && ops.length ? 8 : 0;
  const rows = attrs.length + ops.length;
  const rowH = rows ? Math.max(16, (box.height - head - sep) / rows) : 0;
  const italic = n.kind === 'abstract' || n.kind === 'interface';
  const label = `${stereo.map((s) => `${html(s)}<br>`).join('')}<b>${italic ? '<i>' : ''}${html(shown(n))}${italic ? '</i>' : ''}</b>`;
  const out: Cell[] = [
    {
      id,
      value: label,
      style: style({
        swimlane: true,
        fontStyle: 0,
        align: 'center',
        verticalAlign: 'top',
        childLayout: 'stackLayout',
        horizontal: 1,
        startSize: head,
        horizontalStack: 0,
        resizeParent: 1,
        resizeParentMax: 0,
        resizeLast: 0,
        collapsible: 0,
        marginBottom: 0,
        fillColor: paint.fill,
        swimlaneFillColor: paint.fill,
        strokeColor: paint.stroke,
        ...base,
        fontSize: theme.size.name,
      }),
      parent: '1',
      vertex: true,
      geo: box,
    },
  ];
  let y = head;
  const row = (m: Member, k: string, textOf: (m: Member) => string) => {
    const key = isKey(m);
    const prefix = table ? `${key ? 'PK ' : ''}${m.flags?.includes('fk') ? 'FK ' : ''}` : '';
    out.push({
      id: `${id}${k}`,
      value: table ? `${prefix}${m.name}${m.type ? ` ${m.type}` : ''}` : textOf(m),
      style: style({
        text: true,
        strokeColor: 'none',
        fillColor: 'none',
        align: 'left',
        verticalAlign: 'middle',
        spacingLeft: 6,
        spacingRight: 4,
        overflow: 'hidden',
        rotatable: 0,
        points: '[[0,0.5],[1,0.5]]',
        portConstraint: 'eastwest',
        ...base,
        html: 0,
        fontStyle:
          (m.flags?.includes('static') || (table && key) ? 4 : 0) + (m.flags?.includes('abstract') ? 2 : 0) ||
          undefined,
      }),
      parent: id,
      vertex: true,
      geo: { x: 0, y, width: box.width, height: rowH },
    });
    y += rowH;
  };
  attrs.forEach((m, i) => row(m, `a${i + 1}`, formatAttribute));
  if (sep) {
    out.push({
      id: `${id}s`,
      value: '',
      style: style({
        line: true,
        strokeWidth: 1,
        fillColor: 'none',
        align: 'left',
        verticalAlign: 'middle',
        spacingTop: -1,
        spacingLeft: 3,
        spacingRight: 3,
        rotatable: 0,
        labelPosition: 'right',
        points: '[]',
        portConstraint: 'eastwest',
        strokeColor: paint.stroke,
      }),
      parent: id,
      vertex: true,
      geo: { x: 0, y, width: box.width, height: sep },
    });
    y += sep;
  }
  ops.forEach((m, i) => row(m, `o${i + 1}`, formatOperation));
  return out;
}

/** Relational schema (FBD): the table name above a row of cells, keys underlined. */
function relational(
  n: DiagramNode,
  id: string,
  box: Rect,
  paint: { fill: string; stroke: string },
  base: Record<string, string | number>,
  theme: Theme,
  columnCell: Map<string, string>,
): Cell[] {
  const cols = n.attributes ?? [];
  const head = Math.round(theme.size.table * 1.6);
  const out: Cell[] = [
    {
      id,
      value: shown(n),
      style: style({
        swimlane: true,
        childLayout: 'stackLayout',
        horizontal: 1,
        horizontalStack: 1,
        startSize: head,
        resizeParent: 1,
        resizeParentMax: 0,
        collapsible: 0,
        marginBottom: 0,
        fillColor: 'none',
        swimlaneLine: 0,
        strokeColor: 'none',
        ...base,
        fontSize: theme.size.table,
        fontStyle: 1,
        align: 'left',
      }),
      parent: '1',
      vertex: true,
      geo: box,
    },
  ];
  const w = cols.length ? box.width / cols.length : box.width;
  cols.forEach((c, i) => {
    const cid = `${id}c${i + 1}`;
    columnCell.set(`${n.id}|${c.name}`, cid);
    out.push({
      id: cid,
      value: c.name,
      style: style({
        rounded: 0,
        fillColor: paint.fill,
        strokeColor: paint.stroke,
        ...base,
        fontSize: theme.size.cell,
        fontStyle: isKey(c) ? 4 : undefined,
      }),
      parent: id,
      vertex: true,
      geo: { x: i * w, y: head, width: w, height: box.height - head },
    });
  });
  return out;
}
