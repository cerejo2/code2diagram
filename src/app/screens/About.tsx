// "Sobre": what the app does, where the code goes (nowhere), how it works, and the notations.
import { useT, type Key } from '../../i18n';
import { DIAGRAM_KINDS } from '../../model/kinds';

export function About() {
  const t = useT();
  return (
    <div className="screen prose-page about">
      <header className="screen-head">
        <h1>{t('about.title')}</h1>
        <p className="lede">{t('about.lead')}</p>
      </header>
      <section>
        <h2>{t('about.privacy.title')}</h2>
        <p>{t('about.privacy.body')}</p>
      </section>
      <section>
        <h2>{t('about.how.title')}</h2>
        <p>{t('about.how.body')}</p>
      </section>
      <section>
        <h2>{t('about.notations.title')}</h2>
        <dl className="notations">
          {DIAGRAM_KINDS.map((k) => (
            <div key={k}>
              <dt>{t(`kind.${k}` as Key)}</dt>
              <dd>{t(`notation.${k}` as Key)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2>{t('about.code.title')}</h2>
        <p>
          {t('about.code.body')}{' '}
          <a href="https://github.com/cerejo2/esquadro-diagrams" rel="noopener">
            github.com/cerejo2/esquadro-diagrams
          </a>
        </p>
      </section>
    </div>
  );
}
