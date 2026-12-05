// Every evidence note and diagnostic the analyzers write for the public
// examples has a Portuguese form, and code fragments are left alone.
import { describe, expect, it } from 'vitest';
import { analyzerFor } from '../..';
import { loadFixtures } from '../../../bench/fixtures';
import { localizeModel, toPortuguese } from '../localize';

const texts = new Map<string, string | undefined>();
for (const f of await loadFixtures({ includePrivate: false })) {
  const a = analyzerFor(f.lang);
  for (const kind of a.kinds) {
    const m = await a.analyze(f.files, kind);
    for (const n of m.nodes) for (const e of n.evidence ?? []) if (e.note) texts.set(e.note, e.rule);
    for (const e of m.edges) for (const ev of e.evidence) if (ev.note) texts.set(ev.note, ev.rule);
    for (const p of m.patterns ?? []) for (const ev of p.evidence) if (ev.note) texts.set(ev.note, ev.rule);
    for (const d of m.diagnostics) texts.set(d.message, undefined);
  }
}

describe('Portuguese notes and diagnostics', () => {
  it('knows every text the public examples produce', () => {
    const unknown = [...texts]
      .filter(([t, rule]) => toPortuguese(t, rule) === undefined)
      .map(([t, r]) => `${r ?? 'diag'}: ${t}`);
    expect(unknown).toEqual([]);
    expect(texts.size).toBeGreaterThan(300);
  });

  it('translates templates and keeps code', () => {
    expect(toPortuguese('table leitura has no primary key; drawn as an entity')).toBe(
      'a tabela leitura não tem chave primária; desenhada como entidade',
    );
    expect(toPortuguese('inner class of Board')).toBe('classe interna de Board');
    expect(toPortuguese('static nested enum of Board')).toBe('enum aninhado estático de Board');
    expect(toPortuguese('return type: public List<Loan> lateLoans(LocalDate today) {')).toBe(
      'tipo de retorno: public List<Loan> lateLoans(LocalDate today) {',
    );
    expect(toPortuguese('board = new Board(size)', 'java.field.creates')).toBe('board = new Board(size)');
    expect(toPortuguese('ORIGEM: Ponto; the class creates the object itself and never receives it from outside')).toBe(
      'ORIGEM: Ponto; a classe cria o objeto e nunca o recebe de fora',
    );
  });

  it('is applied when the locale is Portuguese', async () => {
    const f = (await loadFixtures({ includePrivate: false })).find((c) => c.name === 'shop-mysql')!;
    const pt = await analyzerFor('sql').analyze(f.files, 'sql.chen', { locale: 'pt' });
    const en = await analyzerFor('sql').analyze(f.files, 'sql.chen');
    expect(pt).toEqual(localizeModel(en));
    expect(pt.nodes.some((n) => n.evidence?.some((e) => e.note === 'a PK não tem FK'))).toBe(true);
  });
});
