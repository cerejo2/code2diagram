// The Code2Diagram diagram file: the analysed model and the user's edits, with
// every box's position written down so the drawing reopens exactly as it was
// even if a later version lays it out differently. The source code is not in it.
import { DEFAULT_FILTERS, emptyEdits, type Edits } from '../app/state/edits';
import { DIAGRAM_KINDS, EDGE_KINDS, LANGS, NODE_KINDS, PATTERN_NAMES } from '../model/kinds';
import type { DiagramKind, DiagramModel, Lang } from '../model/types';
import type { Point, Rect } from '../layout/types';
import { THEMES, type ThemeId } from '../render/themes';

export const FORMAT = 'code2diagram';
export const VERSION = 1;

export interface DiagramFile {
  format: typeof FORMAT;
  version: number;
  name: string;
  lang: Lang;
  kind: DiagramKind;
  theme: ThemeId;
  /** The model as the analyzer produced it (edits are applied on top when reopened). */
  model: DiagramModel;
  edits: Edits;
}

export interface JsonInput {
  name: string;
  model: DiagramModel;
  edits: Edits;
  theme: ThemeId;
  /** Where each node is drawn now: frozen into edits.positions. */
  boxes: Record<string, Rect>;
}

export function toJson({ name, model, edits, theme, boxes }: JsonInput): string {
  const positions: Record<string, Point> = { ...edits.positions };
  for (const [id, r] of Object.entries(boxes)) if (!id.startsWith('note:')) positions[id] = { x: r.x, y: r.y };
  const file: DiagramFile = {
    format: FORMAT,
    version: VERSION,
    name,
    lang: model.lang,
    kind: model.kind,
    theme,
    model,
    edits: { ...edits, positions, theme },
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

/** Reads a diagram file; throws an Error whose message is a short code ('json', 'format', 'version', 'model'). */
export function parseDiagramFile(text: string): DiagramFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('json');
  }
  if (!isObj(raw) || raw.format !== FORMAT) throw new Error('format');
  if (typeof raw.version !== 'number' || raw.version > VERSION) throw new Error('version');
  const m = raw.model;
  const okModel =
    isObj(m) &&
    (LANGS as readonly unknown[]).includes(m.lang) &&
    (DIAGRAM_KINDS as readonly unknown[]).includes(m.kind) &&
    Array.isArray(m.nodes) &&
    Array.isArray(m.edges) &&
    m.nodes.every(
      (n) => isObj(n) && isStr(n.id) && isStr(n.name) && (NODE_KINDS as readonly unknown[]).includes(n.kind),
    ) &&
    m.edges.every(
      (e) =>
        isObj(e) &&
        isStr(e.id) &&
        (EDGE_KINDS as readonly unknown[]).includes(e.kind) &&
        isObj(e.from) &&
        isStr(e.from.node) &&
        isObj(e.to) &&
        isStr(e.to.node),
    );
  if (!okModel) throw new Error('model');
  // Design patterns are optional: a list this version cannot read is dropped, not trusted.
  const okPatterns =
    Array.isArray(m.patterns) &&
    m.patterns.every(
      (p) =>
        isObj(p) &&
        isStr(p.id) &&
        (PATTERN_NAMES as readonly unknown[]).includes(p.pattern) &&
        Array.isArray(p.roles) &&
        p.roles.every((r) => isObj(r) && isStr(r.role) && isStr(r.node)) &&
        Array.isArray(p.evidence) &&
        p.evidence.every((e) => isObj(e) && isStr(e.rule)),
    );
  const { patterns: _, ...rest } = m;
  const model = {
    diagnostics: [],
    ...rest,
    ...(okPatterns ? { patterns: m.patterns } : {}),
  } as unknown as DiagramModel;
  const e = isObj(raw.edits) ? raw.edits : {};
  const base = emptyEdits();
  const theme = isStr(raw.theme) && raw.theme in THEMES ? (raw.theme as ThemeId) : 'vp';
  const edits: Edits = {
    positions: isObj(e.positions) ? (e.positions as Edits['positions']) : base.positions,
    hidden: Array.isArray(e.hidden) ? e.hidden.filter(isStr) : base.hidden,
    names: isObj(e.names) ? (e.names as Edits['names']) : base.names,
    edges: isObj(e.edges) ? (e.edges as Edits['edges']) : base.edges,
    notes: Array.isArray(e.notes) ? (e.notes as Edits['notes']) : base.notes,
    filters: { ...DEFAULT_FILTERS, ...(isObj(e.filters) ? e.filters : {}) },
    candidate: typeof e.candidate === 'number' ? e.candidate : 0,
    theme,
  };
  return {
    format: FORMAT,
    version: raw.version,
    name: isStr(raw.name) && raw.name.trim() ? raw.name.trim() : model.kind,
    lang: model.lang,
    kind: model.kind,
    theme,
    model,
    edits,
  };
}
