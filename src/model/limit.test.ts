import { describe, expect, it } from 'vitest';
import { limitModel } from './limit';
import type { DiagramModel, DiagramNode } from './types';

const node = (id: string, group?: string): DiagramNode => ({ id, kind: 'class', name: id, group });

function model(nodes: DiagramNode[], links: [string, string][] = []): DiagramModel {
  return {
    lang: 'java',
    kind: 'java.class',
    nodes,
    edges: links.map(([a, b]) => ({
      id: `association:${a}->${b}`,
      kind: 'association',
      from: { node: a },
      to: { node: b },
      confidence: 1,
      evidence: [],
    })),
    diagnostics: [],
  };
}

describe('limitModel', () => {
  it('leaves a model under the limit alone', () => {
    const m = model([node('a', 'p'), node('b', 'q')]);
    const l = limitModel(m, undefined, 2);
    expect(l.model).toBe(m);
    expect(l.groups).toEqual([]);
  });

  it('shows the largest group by default, and the one asked for', () => {
    const m = model(
      [node('a', 'p'), node('b', 'q'), node('c', 'q'), node('d', 'r')],
      [
        ['b', 'c'],
        ['a', 'b'],
      ],
    );
    const l = limitModel(m, undefined, 3);
    expect(l.focus).toBe('q');
    expect(l.model.nodes.map((n) => n.id)).toEqual(['b', 'c']);
    expect(l.model.edges.map((e) => e.id)).toEqual(['association:b->c']);
    expect(l.groups).toEqual([
      { key: 'p', count: 1 },
      { key: 'q', count: 2 },
      { key: 'r', count: 1 },
    ]);
    expect(limitModel(m, 'p', 3).model.nodes.map((n) => n.id)).toEqual(['a']);
    expect(limitModel(m, 'gone', 3).focus).toBe('q');
  });

  it('lists groups in natural order', () => {
    const m = model([node('a', 'm10'), node('b', 'm2'), node('c', 'm1')]);
    expect(limitModel(m, undefined, 2).groups.map((g) => g.key)).toEqual(['m1', 'm2', 'm10']);
  });

  it('keeps the most connected elements of a group that is itself too big', () => {
    const m = model(
      [node('a'), node('b'), node('c'), node('d')],
      [
        ['c', 'd'],
        ['c', 'a'],
        ['d', 'b'],
        ['c', 'b'],
      ],
    );
    const l = limitModel(m, undefined, 2);
    expect(l.truncated).toBe(true);
    expect(l.focus).toBe('');
    expect(l.model.nodes.map((n) => n.id)).toEqual(['b', 'c']);
  });
});
