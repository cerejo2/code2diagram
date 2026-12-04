// @vitest-environment jsdom
// The draw.io file is well-formed mxGraph XML: unique ids, every parent,
// source and target exists, and each box sits where the layout put it.
import { describe, expect, it } from 'vitest';
import { layoutAndScene } from '../../render/pipeline';
import { THEMES } from '../../render/themes';
import { toDrawio } from '../drawio';
import { allCases } from './cases';

const cases = await allCases();

describe('draw.io export', () => {
  it.each(cases)('$tag is a valid mxGraph file', async ({ model }) => {
    const { layouts, scene } = await layoutAndScene(model, 'vp');
    const layout = layouts[0]!;
    const text = toDrawio({
      model,
      layout,
      scene,
      theme: THEMES.vp,
      title: 'T',
      notes: [{ id: 'x', text: 'n', x: 0, y: 0, links: [model.nodes[0]!.id] }],
    });
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    const cells = [...doc.querySelectorAll('mxCell')];
    const ids = cells.map((c) => c.getAttribute('id'));
    expect(new Set(ids).size).toBe(ids.length);
    const has = new Set(ids);
    const missing: string[] = [];
    for (const c of cells) {
      for (const a of ['parent', 'source', 'target']) {
        const v = c.getAttribute(a);
        if (v && !has.has(v)) missing.push(`${c.getAttribute('id')}.${a} → ${v}`);
      }
      if (c.getAttribute('edge') && !c.getAttribute('source') && !c.querySelector('[as=sourcePoint]'))
        missing.push(`${c.getAttribute('id')} has no start`);
    }
    expect(missing).toEqual([]);
    // Edge labels are vertices inside their edge (draw.io draws nothing otherwise).
    const labels = cells.filter((c) => c.getAttribute('style')?.startsWith('edgeLabel'));
    expect(labels.every((c) => c.getAttribute('vertex') === '1')).toBe(true);
    // Top-level shapes keep the layout's boxes.
    model.nodes.forEach((n, i) => {
      const cell = doc.querySelector(`mxCell[id="n${i + 1}"] > mxGeometry`)!;
      const r = layout.nodes[n.id]!;
      expect(Number(cell.getAttribute('x'))).toBeCloseTo(r.x, 1);
      expect(Number(cell.getAttribute('y'))).toBeCloseTo(r.y, 1);
    });
  });

  it('uses native UML and ER ends', async () => {
    const byKind = new Map(cases.map((c) => [c.tag.split(' ')[0] + ' ' + c.model.kind, c.model]));
    const cls = byKind.get('java/festival java.class')!;
    const crow = byKind.get('sql/shop-mysql sql.crowsfoot')!;
    const draw = async (m: typeof cls) => {
      const { layouts, scene } = await layoutAndScene(m, 'vp');
      return toDrawio({ model: m, layout: layouts[0]!, scene, theme: THEMES.vp });
    };
    const a = await draw(cls);
    expect(a).toContain('swimlane');
    expect(a).toContain('startArrow=diamondThin');
    expect(a).toContain('endArrow=block;endFill=0');
    const b = await draw(crow);
    expect(b).toMatch(/startArrow=ERzeroToMany/);
    expect(b).toMatch(/endArrow=ERmandOne/);
  });
});
