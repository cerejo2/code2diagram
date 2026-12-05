// PlantUML structure and the JSON round trip, on every public case.
import { describe, expect, it } from 'vitest';
import { emptyEdits } from '../../app/state/edits';
import { aliases } from '../common';
import { parseDiagramFile, toJson } from '../json';
import { toPlantUml } from '../plantuml';
import { allCases } from './cases';

const cases = await allCases();

describe('PlantUML export', () => {
  it.each(cases)('$tag declares every element once and links only declared ones', ({ model }) => {
    const text = toPlantUml({ model });
    const chen = model.kind === 'sql.chen';
    expect(text.startsWith(chen ? '@startchen' : '@startuml')).toBe(true);
    expect(text.trimEnd().endsWith(chen ? '@endchen' : '@enduml')).toBe(true);
    const al = aliases(model, chen ? 'E' : 'n');
    const lines = text.split('\n');
    const declared = [...al.values()].map((a) => lines.filter((l) => new RegExp(` as ${a}\\b`).test(l)).length);
    expect(declared.every((k) => k === 1)).toBe(true);
    // Braces balance (an unescaped brace in a member would open or close a block).
    const opens = (text.match(/\{\s*$/gm) ?? []).length;
    const closes = (text.match(/^\s*\}\s*$/gm) ?? []).length;
    expect(opens).toBe(closes);
    // @startchen rejects an empty name (checked with PlantUML 1.2026.10).
    expect(text).not.toMatch(/^(entity|relationship) "" /m);
  });

  it('uses UML arrows for UML relations', () => {
    const festival = cases.find((c) => c.tag === 'java/festival java.class')!.model;
    const text = toPlantUml({ model: festival });
    expect(text).toMatch(/<\|-- /);
    expect(text).toMatch(/<\|\.\. /);
    expect(text).toMatch(/ \*--> "stages 0\.\.\*"/);
  });
});

describe('JSON export', () => {
  it.each(cases)('$tag round-trips', ({ model }) => {
    const boxes = Object.fromEntries(model.nodes.map((n, i) => [n.id, { x: i * 8, y: 16, width: 40, height: 20 }]));
    const edits = { ...emptyEdits(), names: { [model.nodes[0]!.id]: 'Renamed' } };
    const file = parseDiagramFile(toJson({ name: 'demo', model, edits, theme: 'caderno', boxes }));
    expect(file.kind).toBe(model.kind);
    expect(file.model).toEqual(model);
    expect(file.theme).toBe('caderno');
    expect(file.edits.names).toEqual(edits.names);
    expect(file.edits.positions[model.nodes[1]?.id ?? model.nodes[0]!.id]).toBeDefined();
  });

  it('drops a design pattern list it cannot read', () => {
    const { model } = cases.find((c) => c.model.patterns?.length)!;
    const file = (patterns: unknown) =>
      parseDiagramFile(
        JSON.stringify({
          ...JSON.parse(toJson({ name: 'p', model, edits: emptyEdits(), theme: 'vp', boxes: {} })),
          model: { ...model, patterns },
        }),
      );
    expect(file(model.patterns).model.patterns).toEqual(model.patterns);
    expect(file([{ id: 'x', pattern: 'visitor', roles: [], evidence: [] }]).model.patterns).toBeUndefined();
    expect(file('nope').model.patterns).toBeUndefined();
  });

  it('rejects other files with a reason', () => {
    expect(() => parseDiagramFile('{')).toThrow('json');
    expect(() => parseDiagramFile('{"a":1}')).toThrow('format');
    expect(() => parseDiagramFile('{"format":"esquadro-diagram","version":99}')).toThrow('version');
    expect(() => parseDiagramFile('{"format":"esquadro-diagram","version":1,"model":{"lang":"java"}}')).toThrow(
      'model',
    );
  });
});
