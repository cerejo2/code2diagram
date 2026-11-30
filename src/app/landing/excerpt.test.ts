import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzerFor } from '../../analyzers';
import { layoutAndScene } from '../../render/pipeline';
import { buildExcerpt } from './excerpt';

describe('hero code excerpt', () => {
  it('keeps the declaration lines and marks names that fly', async () => {
    const content = readFileSync('fixtures/sql/todo-sqlite/input/tarefas.sql', 'utf8');
    const files = [{ path: 'tarefas.sql', content }];
    const model = await analyzerFor('sql').analyze(files, 'sql.crowsfoot');
    const { scene } = await layoutAndScene(model, 'ssms');
    const lines = buildExcerpt(model, scene, files);
    expect(lines[0]).toEqual({ kind: 'file', text: '-- tarefas.sql' });
    const code = lines.filter((l) => l.kind === 'code');
    const flying = code.flatMap((l) => l.tokens.filter((t) => t.main).map((t) => l.text.slice(t.from, t.to)));
    expect(flying.sort()).toEqual(model.nodes.map((n) => n.name).sort());
    // Every main token points at a drawn node.
    for (const l of code) for (const t of l.tokens) expect(scene.nodes.some((n) => n.id === t.node)).toBe(true);
  });

  it('drops member lines before element lines when it must shorten', async () => {
    const content = readFileSync('fixtures/sql/todo-sqlite/input/tarefas.sql', 'utf8');
    const files = [{ path: 'tarefas.sql', content }];
    const model = await analyzerFor('sql').analyze(files, 'sql.crowsfoot');
    const { scene } = await layoutAndScene(model, 'ssms');
    const lines = buildExcerpt(model, scene, files, 4);
    const mains = lines.flatMap((l) => (l.kind === 'code' ? l.tokens.filter((t) => t.main) : []));
    expect(mains).toHaveLength(model.nodes.length);
  });
});
