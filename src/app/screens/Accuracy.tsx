// "Precisão": the benchmark numbers (bench.json, built by `npm run bench`).
// Only aggregates are published; the private course material stays private.
import { useLocale, useT, type Key } from '../../i18n';
import { LANGS } from '../../model/kinds';
import type { Lang } from '../../model/types';
import { useAsync } from '../useAsync';
import { ScreenLoading } from './common';

interface Metric {
  tp: number;
  fp: number;
  fn: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
}
/** Roles, multiplicities, columns and counts are scored as right or wrong on the matched elements. */
interface Hits {
  correct: number;
  total: number;
  accuracy: number | null;
}
type LangBench = { cases: number; publicCases: number; privateCases: number } & Record<string, Metric | Hits | number>;

const Score = ({ v }: { v: number | null }) => (
  <span className="f1">
    <span className="f1-bar" style={{ width: `${(v ?? 0) * 100}%` }} aria-hidden="true" />
    <strong>{pct(v)}</strong>
  </span>
);
interface Bench {
  generatedAt: string;
  languages: Partial<Record<Lang, LangBench>>;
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

const pct = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : `${(v * 100).toFixed(1)}%`);

export function Accuracy() {
  const t = useT();
  const locale = useLocale();
  const bench = useAsync('bench', async () => {
    const res = await fetch(`${import.meta.env.BASE_URL}bench.json`);
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as Bench;
  });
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
                        const m = l[k];
                        // Measures with nothing to count in this language's cases are left out.
                        if (!m || typeof m === 'number') return null;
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
                            <td>{pct(m.precision)}</td>
                            <td>{pct(m.recall)}</td>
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
