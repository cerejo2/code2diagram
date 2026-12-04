// Large projects (PROMPT §11): a diagram with more than MAX_NODES elements is
// shown one group at a time (a Java package, a C or Bash file, an SQL schema).
// A 380-class drawing cannot be read on one sheet, and routing it would take
// minutes; one package at a time is legible and draws in well under a second.
import type { DiagramModel } from './types';

export const MAX_NODES = 60;

const NATURAL = new Intl.Collator('en', { numeric: true });

export interface GroupInfo {
  /** The nodes' `group`; '' for nodes without one. */
  key: string;
  count: number;
}

export interface Limited {
  model: DiagramModel;
  /** Elements before the limit. */
  total: number;
  /** Every group, by name; empty when the model is under the limit. */
  groups: GroupInfo[];
  /** The group shown, when the model is over the limit. */
  focus?: string;
  /** The group shown is itself over the limit: only its most connected elements are drawn. */
  truncated: boolean;
}

export function limitModel(model: DiagramModel, focus?: string, max = MAX_NODES): Limited {
  const total = model.nodes.length;
  if (total <= max) return { model, total, groups: [], truncated: false };

  const counts = new Map<string, number>();
  for (const n of model.nodes) counts.set(n.group ?? '', (counts.get(n.group ?? '') ?? 0) + 1);
  // Natural order (m2 before m10), with a fixed locale so it is the same everywhere.
  const groups = [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => NATURAL.compare(a.key, b.key));
  // The group asked for, else the largest one (the sort is stable: first by name on a tie).
  const largest = [...groups].sort((a, b) => b.count - a.count)[0]!.key;
  const key = focus !== undefined && counts.has(focus) ? focus : largest;

  let keep = model.nodes.filter((n) => (n.group ?? '') === key);
  const truncated = keep.length > max;
  if (truncated) {
    const degree = new Map<string, number>();
    for (const e of model.edges) {
      degree.set(e.from.node, (degree.get(e.from.node) ?? 0) + 1);
      degree.set(e.to.node, (degree.get(e.to.node) ?? 0) + 1);
    }
    const top = new Set(
      [...keep]
        .sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0) || (a.id < b.id ? -1 : 1))
        .slice(0, max)
        .map((n) => n.id),
    );
    keep = keep.filter((n) => top.has(n.id));
  }
  const ids = new Set(keep.map((n) => n.id));
  return {
    model: {
      ...model,
      nodes: keep,
      edges: model.edges.filter((e) => ids.has(e.from.node) && ids.has(e.to.node)),
    },
    total,
    groups,
    focus: key,
    truncated,
  };
}
