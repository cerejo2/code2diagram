import { describe, expect, it } from 'vitest';
import type { DiagramModel } from '../../model/types';
import { applyEdits, commit, emptyEdits, historyOf, redo, undo } from './edits';

const model: DiagramModel = {
  lang: 'java',
  kind: 'java.class',
  nodes: [
    {
      id: 'class:A',
      kind: 'class',
      name: 'A',
      attributes: [{ name: 'x', visibility: '-' }],
      operations: [
        { name: 'A', visibility: '+', flags: ['ctor'] },
        { name: 'run', visibility: '+' },
      ],
    },
    { id: 'class:B', kind: 'class', name: 'B' },
  ],
  edges: [
    {
      id: 'e1',
      kind: 'association',
      from: { node: 'class:A' },
      to: { node: 'class:B', multiplicity: '1' },
      confidence: 1,
      evidence: [],
    },
  ],
  diagnostics: [],
};

describe('edits', () => {
  it('renames, retypes edges and filters members', () => {
    const e = emptyEdits();
    e.names['class:A'] = 'Alpha';
    e.edges.e1 = { kind: 'composition', toMultiplicity: '0..*' };
    e.filters.constructors = false;
    e.filters.privates = false;
    const m = applyEdits(model, e);
    expect(m.nodes[0]!.name).toBe('Alpha');
    expect(m.nodes[0]!.attributes).toEqual([]);
    expect(m.nodes[0]!.operations!.map((o) => o.name)).toEqual(['run']);
    expect(m.edges[0]!.kind).toBe('composition');
    expect(m.edges[0]!.to.multiplicity).toBe('0..*');
    // The original model is untouched.
    expect(model.nodes[0]!.name).toBe('A');
  });

  it('hides a node with its edges', () => {
    const e = emptyEdits();
    e.hidden.push('class:B');
    const m = applyEdits(model, e);
    expect(m.nodes.map((n) => n.id)).toEqual(['class:A']);
    expect(m.edges).toEqual([]);
  });

  it('drops a design pattern whose classes are all hidden', () => {
    const withPattern: DiagramModel = {
      ...model,
      patterns: [
        {
          id: 'pattern:adapter:class:A',
          pattern: 'adapter',
          roles: [
            { role: 'adapter', node: 'class:A' },
            { role: 'adaptee', node: 'class:B' },
          ],
          confidence: 1,
          evidence: [],
        },
      ],
    };
    const e = emptyEdits();
    e.filters.patterns = true;
    expect(applyEdits(withPattern, e).nodes.map((n) => n.kind)).toContain('collaboration');
    e.hidden.push('class:B');
    expect(applyEdits(withPattern, e).nodes.map((n) => n.kind)).toContain('collaboration');
    e.hidden.push('class:A');
    expect(applyEdits(withPattern, e).nodes.map((n) => n.id)).toEqual([]);
  });

  it('undoes and redoes, and ignores no-op commits', () => {
    let h = historyOf(emptyEdits());
    const moved = { ...h.present, positions: { 'class:A': { x: 40, y: 40 } } };
    h = commit(h, moved);
    expect(commit(h, { ...moved })).toBe(h);
    h = undo(h);
    expect(h.present.positions).toEqual({});
    h = redo(h);
    expect(h.present.positions['class:A']).toEqual({ x: 40, y: 40 });
  });
});
