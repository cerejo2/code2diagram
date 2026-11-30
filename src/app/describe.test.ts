import { describe as group, expect, it } from 'vitest';
import type { DiagramModel } from '../model/types';
import { describe } from './describe';

const edge = (id: string, kind: 'generalization' | 'association', from: string, to: string) => ({
  id,
  kind,
  from: { node: from },
  to: { node: to },
  confidence: 1,
  evidence: [],
});

const model: DiagramModel = {
  lang: 'java',
  kind: 'java.class',
  nodes: ['Shape', 'Circle', 'Square', 'Canvas', 'Lonely'].map((n) => ({ id: `class:${n}`, kind: 'class', name: n })),
  edges: [
    edge('g1', 'generalization', 'class:Circle', 'class:Shape'),
    edge('g2', 'generalization', 'class:Square', 'class:Shape'),
    edge('a1', 'association', 'class:Canvas', 'class:Shape'),
  ],
  diagnostics: [],
};

group('plain-language description', () => {
  it('summarises, names the hierarchy, the hub and the loose elements', () => {
    expect(describe(model, 'pt')).toEqual([
      'Classes com 5 elementos e 3 ligações.',
      'Shape tem 2 subtipos: Circle e Square.',
      'O elemento com mais ligações é Shape (3).',
      'Sem ligações: Lonely.',
    ]);
    expect(describe(model, 'en')[0]).toBe('Classes with 5 elements and 3 links.');
  });
});
