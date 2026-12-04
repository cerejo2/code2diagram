// Helpers shared by the text exporters (PlantUML, Mermaid) and draw.io.
import type { DiagramEdge, DiagramModel, DiagramNode, Member } from '../model/types';
import type { Note } from '../app/state/edits';

/** What is shown for a node: its label (flowchart, Chen) or its name. */
export const shown = (n: DiagramNode) => (n.label ?? n.name).trim();

/** Short, stable aliases (n1, n2, …) for languages whose ids must be plain identifiers. */
export function aliases(model: DiagramModel, prefix = 'n'): Map<string, string> {
  return new Map(model.nodes.map((n, i) => [n.id, `${prefix}${i + 1}`]));
}

export const isIdent = (s: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s);

/** Columns or attributes that are part of the primary key. */
export const isKey = (m: Member) => !!m.flags?.some((f) => f === 'pk' || f === 'partial-key');

export const UML_KINDS = new Set(['java.class', 'c.struct']);
export const ER_KINDS = new Set(['sql.relational', 'sql.ssms', 'sql.crowsfoot']);

/** Isa edges grouped by parent, in the order the parents appear. */
export function isaGroups(model: DiagramModel): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of model.edges) if (e.kind === 'isa') out.set(e.to.node, [...(out.get(e.to.node) ?? []), e.from.node]);
  return out;
}

/** Nodes that are only the far end of an edge and were filtered away are not drawn; keep edges whose ends exist. */
export function liveEdges(model: DiagramModel): DiagramEdge[] {
  const ids = new Set(model.nodes.map((n) => n.id));
  return model.edges.filter((e) => ids.has(e.from.node) && ids.has(e.to.node));
}

export interface TextExportInput {
  model: DiagramModel;
  title?: string;
  notes?: readonly Note[];
}
