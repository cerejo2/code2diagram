// Design pattern collaborations (dashed ellipses) are placed after the
// classes and only right of or below the drawing's top-left corner, so the
// drawing is never shifted and turning patterns on never moves a class
// (classes the user dragged keep their place next to the others). Each ellipse goes to
// the free spot nearest to the classes it binds, as a person would pencil it
// into the gap between them, and away from spots where its lines would cut
// through another class or cross the diagram's own lines.
import type { DiagramModel } from '../model/types';
import type { Placement } from './polish';
import { snapUp } from './geometry';
import type { Point, Rect, Size } from './types';

const MARGIN = 24;
/** Cost of a role line through a class it does not bind: as bad as moving 6 grid steps away. */
const THROUGH = 400;
/** Cost of a role line crossing a relationship line. */
const CROSS = 120;

const overlaps = (a: Rect, b: Rect, m: number) =>
  a.x < b.x + b.width + m && b.x < a.x + a.width + m && a.y < b.y + b.height + m && b.y < a.y + a.height + m;

const centre = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

const orient = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  return orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0;
}

/** Whether segment a-b passes through the rectangle (shrunk a little, so touching an edge does not count). */
function through(a: Point, b: Point, r: Rect): boolean {
  const s = 4;
  const x0 = r.x + s,
    y0 = r.y + s,
    x1 = r.x + r.width - s,
    y1 = r.y + r.height - s;
  const inside = (p: Point) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1;
  if (inside(a) || inside(b)) return true;
  const c = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
  return c.some((p, i) => crosses(a, b, p, c[(i + 1) % 4]!));
}

export function placeCollaborations(
  p: Placement,
  model: DiagramModel,
  sizes: ReadonlyMap<string, Size>,
  grid: number,
): void {
  const collabs = model.nodes.filter((n) => n.kind === 'collaboration');
  // The diagram's own lines, as straight segments between class centres (routing comes later).
  const lines: [Point, Point][] = [];
  for (const e of model.edges) {
    const a = p.get(e.from.node),
      b = p.get(e.to.node);
    if (e.kind !== 'binding' && a && b && e.from.node !== e.to.node) lines.push([centre(a), centre(b)]);
  }
  for (const c of collabs) {
    const raw = sizes.get(c.id) ?? { width: 120, height: 48 };
    const size = { width: snapUp(raw.width, grid), height: snapUp(raw.height, grid) };
    const ids = new Set(model.edges.filter((e) => e.kind === 'binding' && e.from.node === c.id).map((e) => e.to.node));
    const parts = [...ids].map((id) => p.get(id)).filter((r): r is Rect => !!r);
    const placed = [...p.values()];
    const others = [...p.entries()].filter(([id]) => !ids.has(id)).map(([, r]) => r);
    const box = placed.length
      ? placed.reduce(
          (a, r) => ({
            x: Math.min(a.x, r.x),
            y: Math.min(a.y, r.y),
            right: Math.max(a.right, r.x + r.width),
            bottom: Math.max(a.bottom, r.y + r.height),
          }),
          { x: Infinity, y: Infinity, right: -Infinity, bottom: -Infinity },
        )
      : { x: 0, y: 0, right: 0, bottom: 0 };
    const centres = (parts.length ? parts : placed).map(centre);
    const cx = centres.reduce((a, q) => a + q.x, 0) / Math.max(1, centres.length);
    const cy = centres.reduce((a, q) => a + q.y, 0) / Math.max(1, centres.length);
    const cost = (r: Rect) => {
      const m = centre(r);
      // Close to every participant, and not far out of the drawing.
      let d = 0;
      for (const q of centres) {
        d += Math.hypot(m.x - q.x, m.y - q.y);
        for (const o of others) if (through(m, q, o)) d += THROUGH;
        for (const [a, b] of lines) if (crosses(m, q, a, b)) d += CROSS;
      }
      const out =
        Math.max(0, box.x - r.x) +
        Math.max(0, r.x + r.width - box.right) +
        Math.max(0, box.y - r.y) +
        Math.max(0, r.y + r.height - box.bottom);
      return d + 2 * out;
    };
    let best: { r: Rect; c: number } | undefined;
    const step = 2 * grid;
    for (let k = 0; k <= 60; k++) {
      // Square rings around the centre; stop once a ring cannot beat the best found.
      for (let i = -k; i <= k; i++)
        for (const [dx, dy] of k === 0
          ? [[0, 0]]
          : [
              [i, -k],
              [i, k],
              [-k, i],
              [k, i],
            ]) {
          const r = {
            x: Math.round((cx + dx! * step - size.width / 2) / grid) * grid,
            y: Math.round((cy + dy! * step - size.height / 2) / grid) * grid,
            width: size.width,
            height: size.height,
          };
          if (r.x < box.x || r.y < box.y || placed.some((q) => overlaps(r, q, MARGIN))) continue;
          const c2 = cost(r);
          if (!best || c2 < best.c) best = { r, c: c2 };
        }
      if (best && k * step * centres.length > best.c) break;
    }
    const r = best?.r ?? { x: box.right + MARGIN, y: box.y, width: size.width, height: size.height };
    p.set(c.id, r);
    // Later ellipses avoid this one's lines too.
    for (const q of centres) lines.push([centre(r), q]);
  }
}
