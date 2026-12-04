// @vitest-environment jsdom
// Every exported Mermaid text is accepted by Mermaid's own parser. Rendering
// needs a real browser and is checked in the end-to-end test.
import mermaid from 'mermaid';
import { describe, expect, it } from 'vitest';
import { toMermaid } from '../mermaid';
import { allCases } from './cases';

const cases = await allCases();

describe('Mermaid export', () => {
  it.each(cases)('$tag parses', async ({ model }) => {
    const text = toMermaid({
      model,
      title: 'Test',
      notes: [{ id: 'a', text: 'A "note"', x: 0, y: 0, links: [model.nodes[0]!.id] }],
    });
    const r = await mermaid.parse(text);
    expect(r).toBeTruthy();
  });

  it('picks the diagram type by notation', () => {
    const kinds = new Map(cases.map((c) => [c.model.kind, toMermaid({ model: c.model }).split('\n')[0]]));
    expect(kinds.get('java.class')).toBe('classDiagram');
    expect(kinds.get('sql.crowsfoot')).toBe('erDiagram');
    expect(kinds.get('bash.flowchart')).toBe('flowchart TD');
  });
});
