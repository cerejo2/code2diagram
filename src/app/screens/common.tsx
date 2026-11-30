import { useT } from '../../i18n';

export function ScreenLoading() {
  const t = useT();
  return (
    <div className="screen center" role="status">
      <span className="spinner" aria-hidden="true" />
      <p className="muted">{t('ui.loading')}</p>
    </div>
  );
}

export function ProjectMissing() {
  const t = useT();
  return (
    <div className="screen center">
      <p>{t('choose.noProject')}</p>
      <a className="btn primary" href="#/app">
        {t('choose.open')}
      </a>
    </div>
  );
}
