// The landing page. The hero with the set square arrives in its own step;
// for now the page states what the app does and where to start.
import { useT } from '../../i18n';
import { ArrowRight } from '../ui/icons';

export function Landing() {
  const t = useT();
  return (
    <div className="screen landing">
      <section className="hero-text">
        <p className="eyebrow">{t('landing.eyebrow')}</p>
        <h1>
          {t('landing.title1')}
          <br />
          {t('landing.title2')}
        </h1>
        <p className="lede">{t('landing.sub')}</p>
        <div className="row wrap">
          <a className="btn primary lg" href="#/app">
            {t('landing.cta')}
            <ArrowRight size={18} />
          </a>
          <a className="btn lg" href="#/exemplo/java/festival/class">
            {t('landing.ctaExample')}
          </a>
        </div>
        <p className="note">{t('landing.privacy')}</p>
      </section>
    </div>
  );
}
