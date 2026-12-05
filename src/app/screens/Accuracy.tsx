// "Precisão": the benchmark numbers (bench.json, built by `npm run bench`).
// Only aggregates are published; the private course material stays private.
import { formatPercent, useLocale, useT, type Key } from '../../i18n';
import { LANGS } from '../../model/kinds';
import { PATTERNS } from '../../model/patterns';
import type { PatternName } from '../../model/types';
import { loadBench, type Hits, type LangBench, type Metric } from '../bench';
import { useAsync } from '../useAsync';
import { ScreenLoading } from './common';

function Score({ v }: { v: number | null }) {
  const locale = useLocale();
  return (
    <span className="f1">
      <span className="f1-bar" style={{ width: `${(v ?? 0) * 100}%` }} aria-hidden="true" />
      <strong>{formatPercent(v, locale)}</strong>
    </span>
  );
}

const ORDER = [
  'nodes',
  'edgesStrict',
  'edgesRelaxed',
  'members',
  'columns',
  'roles',
  'multiplicities',
  'calls',
  'counts',
] as const;

/** Design patterns: one row per pattern, and whether the editor shows it (precision ≥ 90%). */
function PatternsTable({ java }: { java: LangBench }) {
  const t = useT();
  const locale = useLocale();
  const rows = Object.entries(java.patternsBy ?? {}) as [
    PatternName,
    NonNullable<LangBench['patternsBy']>[PatternName],
  ][];
  const all = java.patterns as Metric | undefined;
  const roles = java.patternRoles as Metric | undefined;
  return (
    <section className="bench patterns-bench" aria-labelledby="b-patterns">
      <h2 id="b-patterns">{t('accuracy.patterns')}</h2>
      <p className="note">{t('accuracy.patternsLead')}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('accuracy.pattern')}</th>
            <th scope="col">{t('accuracy.precision')}</th>
            <th scope="col">{t('accuracy.recall')}</th>
            <th scope="col">{t('accuracy.instances')}</th>
            <th scope="col">{t('accuracy.shown')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, p]) => (
            <tr key={name} className={PATTERNS[name].enabled ? undefined : 'off'}>
              <th scope="row">{PATTERNS[name].title}</th>
              <td>
                <Score v={p!.score.precision} />
              </td>
              <td>{formatPercent(p!.score.recall, locale)}</td>
              <td className="muted">
                {t('accuracy.instancesOf', { pub: p!.publicInstances, priv: p!.privateInstances })}
              </td>
              <td>{t(PATTERNS[name].enabled ? 'accuracy.yes' : 'accuracy.no')}</td>
            </tr>
          ))}
        </tbody>
        {all && (
          <tfoot>
            <tr>
              <th scope="row">{t('accuracy.allPatterns')}</th>
              <td>
                <Score v={all.precision} />
              </td>
              <td>{formatPercent(all.recall, locale)}</td>
              <td colSpan={2} className="muted">
                {roles && t('accuracy.patternRoles', { v: formatPercent(roles.f1, locale) })}
              </td>
            </tr>
          </tfoot>
        )}
      </table>
      <p className="note">{t('accuracy.patternsBlind')}</p>
    </section>
  );
}

export function Accuracy() {
  const t = useT();
  const locale = useLocale();
  const bench = useAsync('bench', loadBench);
  if (bench.loading) return <ScreenLoading />;
  const b = bench.value;
  return (
    <div className="screen prose-page accuracy">
      <header className="screen-head">
        <h1>{t('accuracy.title')}</h1>
        <p className="lede">{t('accuracy.lead')}</p>
      </header>
      {!b ? (
        <p role="alert">{t('accuracy.error')}</p>
      ) : (
        <>
          <div className="bench-grid">
            {LANGS.map((lang) => {
              const l = b.languages[lang];
              if (!l) return null;
              return (
                <section key={lang} className="bench" aria-labelledby={`b-${lang}`}>
                  <h2 id={`b-${lang}`}>
                    <span className={`lang-tag lang-${lang}`}>{t(`lang.${lang}` as Key)}</span>
                    <span className="muted small">
                      {t('accuracy.cases', { n: l.cases, pub: l.publicCases, priv: l.privateCases })}
                    </span>
                  </h2>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">{t('accuracy.metric')}</th>
                        <th scope="col">{t('accuracy.precision')}</th>
                        <th scope="col">{t('accuracy.recall')}</th>
                        <th scope="col">{t('accuracy.f1')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ORDER.map((k) => {
                        const m = l[k] as Metric | Hits | undefined;
                        // Measures with nothing to count in this language's cases are left out.
                        if (!m) return null;
                        if ('correct' in m)
                          return m.total ? (
                            <tr key={k}>
                              <th scope="row">{t(`accuracy.${k}` as Key)}</th>
                              <td colSpan={2} className="muted">
                                {t('accuracy.correct', { c: m.correct, total: m.total })}
                              </td>
                              <td>
                                <Score v={m.accuracy} />
                              </td>
                            </tr>
                          ) : null;
                        if (m.tp + m.fp + m.fn === 0) return null;
                        return (
                          <tr key={k}>
                            <th scope="row">{t(`accuracy.${k}` as Key)}</th>
                            <td>{formatPercent(m.precision, locale)}</td>
                            <td>{formatPercent(m.recall, locale)}</td>
                            <td>
                              <Score v={m.f1} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </section>
              );
            })}
          </div>
          {b.languages.java?.patternsBy && <PatternsTable java={b.languages.java} />}
          <p className="note">{t('accuracy.strictNote')}</p>
          <p className="note">
            {t('accuracy.generated', {
              date: new Date(b.generatedAt).toLocaleDateString(locale === 'pt' ? 'pt-PT' : 'en-GB', {
                dateStyle: 'long',
              }),
            })}
          </p>
        </>
      )}
    </div>
  );
}
