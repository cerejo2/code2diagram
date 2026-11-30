import { describe, expect, it } from 'vitest';
import { formatRoute, parseRoute } from './router';

describe('router', () => {
  it('reads and writes every screen', () => {
    const hashes = [
      '#/',
      '#/app',
      '#/precisao',
      '#/sobre',
      '#/exemplo/java/festival',
      '#/exemplo/java/festival/class',
      '#/exemplo/sql/shop-mysql/chen/caderno',
      '#/projeto/ab12cd34',
      '#/projeto/ab12cd34/bash.flowchart/vp',
    ];
    for (const h of hashes) expect(formatRoute(parseRoute(h))).toBe(h);
  });

  it('opens Phase 2 links as examples', () => {
    expect(parseRoute('#/java/festival/class/caderno')).toEqual({
      page: 'editor',
      project: { type: 'example', lang: 'java', name: 'festival' },
      kind: 'java.class',
      theme: 'caderno',
    });
  });

  it('falls back on unknown parts', () => {
    expect(parseRoute('#/exemplo/cobol/x')).toEqual({ page: 'input' });
    expect(parseRoute('#/exemplo/java/festival/nope')).toEqual({
      page: 'choose',
      project: { type: 'example', lang: 'java', name: 'festival' },
    });
    expect(parseRoute('#/whatever')).toEqual({ page: 'landing' });
  });
});
