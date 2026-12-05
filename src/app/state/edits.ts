// What the user changed in a diagram after it was generated. Edits are kept
// apart from the model, so the code can be analysed again (a filter changes,
// the project is reopened) and the hand-made changes are applied on top.
import type { Point } from '../../layout/types';
import { withPatterns } from '../../model/patterns';
import type { DiagramModel, EdgeKind } from '../../model/types';
import type { ThemeId } from '../../render/themes';

export interface Filters {
  /** Trivial getters and setters (hidden by default, §5.3). */
  accessors: boolean;
  /** Weak dependencies. */
  dependencies: boolean;
  /** External functions and commands. */
  externals: boolean;
  constructors: boolean;
  privates: boolean;
  /** Java class diagrams: the design patterns found, as UML collaborations (off by default). */
  patterns: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  accessors: false,
  dependencies: false,
  externals: false,
  constructors: true,
  privates: true,
  patterns: false,
};

export interface EdgeEdit {
  kind?: EdgeKind;
  fromRole?: string;
  fromMultiplicity?: string;
  toRole?: string;
  toMultiplicity?: string;
}

/** A UML note: a box with a folded corner, linked to nodes by dashed lines. */
export interface Note {
  id: string;
  text: string;
  x: number;
  y: number;
  links: string[];
}

export interface Edits {
  positions: Record<string, Point>;
  hidden: string[];
  names: Record<string, string>;
  edges: Record<string, EdgeEdit>;
  notes: Note[];
  filters: Filters;
  candidate: number;
  theme?: ThemeId;
  /** Large diagrams: the group (package, file, schema) shown; see model/limit. */
  focus?: string;
}

export const emptyEdits = (): Edits => ({
  positions: {},
  hidden: [],
  names: {},
  edges: {},
  notes: [],
  filters: { ...DEFAULT_FILTERS },
  candidate: 0,
});

/** Edges whose kind the editor lets the user change (§4.3). */
export const EDITABLE_KINDS: readonly EdgeKind[] = ['association', 'aggregation', 'composition', 'dependency'];

/** The model as the user wants it drawn: renamed, without hidden nodes, edges retyped, members filtered. */
export function applyEdits(source: DiagramModel, edits: Edits, locale: 'pt' | 'en' = 'pt'): DiagramModel {
  const hidden = new Set(edits.hidden);
  const f = edits.filters;
  const model = f.patterns ? withPatterns(source, locale) : source;
  const keepMember = (m: { visibility?: string; flags?: string[] }) =>
    (f.constructors || !m.flags?.includes('ctor')) && (f.privates || m.visibility !== '-');
  const nodes = model.nodes
    .filter((n) => !hidden.has(n.id))
    .map((n) => {
      const name = edits.names[n.id];
      const out = { ...n };
      if (name !== undefined) {
        // Flowchart and Chen nodes show their label; everything else shows the name.
        if (n.label !== undefined || n.kind === 'relationship' || n.kind === 'identifying-relationship')
          out.label = name;
        else out.name = name;
      }
      if (n.attributes) out.attributes = n.attributes.filter(keepMember);
      if (n.operations) out.operations = n.operations.filter(keepMember);
      return out;
    });
  const kept = model.edges
    .filter((e) => !hidden.has(e.from.node) && !hidden.has(e.to.node))
    .map((e) => {
      const ed = edits.edges[e.id];
      if (!ed) return e;
      return {
        ...e,
        kind: ed.kind ?? e.kind,
        from: { ...e.from, role: ed.fromRole ?? e.from.role, multiplicity: ed.fromMultiplicity ?? e.from.multiplicity },
        to: { ...e.to, role: ed.toRole ?? e.to.role, multiplicity: ed.toMultiplicity ?? e.to.multiplicity },
      };
    });
  // A pattern whose classes are all hidden has nothing left to point at.
  const bound = new Set(kept.filter((e) => e.kind === 'binding').map((e) => e.from.node));
  const shown = nodes.filter((n) => n.kind !== 'collaboration' || bound.has(n.id));
  return { ...model, nodes: shown, edges: kept };
}

/** Undo and redo over whole edit snapshots (small objects, so copies are cheap). */
export interface History {
  past: Edits[];
  present: Edits;
  future: Edits[];
}

export const historyOf = (present: Edits): History => ({ past: [], present, future: [] });

export function commit(h: History, next: Edits): History {
  if (JSON.stringify(next) === JSON.stringify(h.present)) return h;
  return { past: [...h.past, h.present].slice(-100), present: next, future: [] };
}

export function undo(h: History): History {
  const prev = h.past[h.past.length - 1];
  return prev ? { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] } : h;
}

export function redo(h: History): History {
  const next = h.future[0];
  return next ? { past: [...h.past, h.present], present: next, future: h.future.slice(1) } : h;
}
