// Re-routing after the user moves nodes by hand. The placement is theirs now;
// only the lines (and Chen's attribute fans) follow. Runs on the main thread
// while a node is dragged, so it never touches ELK.
import type { DiagramKind } from '../model/types';
import { assemble, GRID } from './finish';
import { borderPoint, center, diamondBorderPoint, snapUp } from './geometry';
import type { Placement } from './polish';
import { defaultPolicy, placeLabels, routeEdges } from './routing';
import type { EdgeRoute, Layout, LayoutInput, Point, Rect } from './types';

const UML = new Set<DiagramKind>(['java.class', 'c.struct']);
const TABLES = new Set<DiagramKind>(['sql.ssms', 'sql.crowsfoot']);

/**
 * The layout with nodes moved to `positions` (top-left corners) and sized for
 * their current shapes (a renamed node may need more room), lines re-routed.
 * Without positions the layout is returned as it is.
 */
export function rerouteLayout(
  input: LayoutInput,
  layout: Layout,
  positions: Readonly<Record<string, Point>>,
  force = false,
): Layout {
  const ids = input.model.nodes.map((n) => n.id).filter((id) => layout.nodes[id]);
  const moved = ids.filter((id) => positions[id]);
  const resized = ids.filter((id) => {
    const s = input.sizeOf(id);
    const r = layout.nodes[id]!;
    return snapUp(s.width, GRID) > r.width || snapUp(s.height, GRID) > r.height;
  });
  const missing = input.model.edges.some(
    (e) => !layout.edges[e.id] && layout.nodes[e.from.node] && layout.nodes[e.to.node],
  );
  if (!moved.length && !resized.length && !missing && !force) return layout;

  const nodes: Placement = new Map();
  for (const id of ids) {
    const r = layout.nodes[id]!;
    const s = input.sizeOf(id);
    const p = positions[id];
    nodes.set(id, {
      x: p?.x ?? r.x,
      y: p?.y ?? r.y,
      width: Math.max(r.width, snapUp(s.width, GRID)),
      height: Math.max(r.height, snapUp(s.height, GRID)),
    });
  }

  if (input.model.kind === 'sql.chen') return chen(input, layout, nodes);

  const { edges, trunks } = routeEdges(input.model, nodes, {
    trunks: UML.has(input.model.kind),
    policy: TABLES.has(input.model.kind) ? () => ({}) : defaultPolicy,
    grid: input.grid ?? GRID,
    labelSize: input.labelSize,
    ...(input.model.kind === 'bash.flowchart' ? { bendCost: 80, crossCost: 1000, overlapCost: 600 } : {}),
  });
  return { ...assemble(input, layout.strategy, nodes, edges, trunks), attributes: layout.attributes };
}

/** Chen: straight lines from border to border; attribute ellipses travel with their owner. */
function chen(input: LayoutInput, layout: Layout, nodes: Placement): Layout {
  const { model } = input;
  const kindOf = new Map(model.nodes.map((n) => [n.id, n.kind]));
  const isDiamond = (id: string) => {
    const k = kindOf.get(id);
    return k === 'relationship' || k === 'identifying-relationship';
  };
  const edge = (r: Rect, id: string, toward: Point) =>
    isDiamond(id) ? diamondBorderPoint(r, toward) : borderPoint(r, toward);

  const attributes: Record<string, Rect[]> = {};
  for (const [id, list] of Object.entries(layout.attributes ?? {})) {
    const before = layout.nodes[id];
    const after = nodes.get(id);
    if (!before || !after) continue;
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    attributes[id] = list.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy }));
  }

  const edges: Record<string, EdgeRoute> = {};
  const seen = new Map<string, number>();
  for (const e of model.edges) {
    const a = nodes.get(e.from.node);
    const b = nodes.get(e.to.node);
    if (!a || !b) continue;
    // A second line between the same pair is offset so the two stay apart.
    const pair = [e.from.node, e.to.node].sort().join('|');
    const k = seen.get(pair) ?? 0;
    seen.set(pair, k + 1);
    const ca = center(a);
    const cb = center(b);
    const len = Math.hypot(cb.x - ca.x, cb.y - ca.y) || 1;
    const off = k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 16 : 0;
    const nx = (-(cb.y - ca.y) / len) * off;
    const ny = ((cb.x - ca.x) / len) * off;
    const p1 = edge(a, e.from.node, { x: cb.x + nx, y: cb.y + ny });
    const p2 = edge(b, e.to.node, { x: ca.x + nx, y: ca.y + ny });
    edges[e.id] = { id: e.id, points: [p1, p2], labels: [] };
  }
  placeLabels(model.edges, edges, nodes, input.labelSize);
  return { ...assemble(input, layout.strategy, nodes, edges, []), attributes };
}
