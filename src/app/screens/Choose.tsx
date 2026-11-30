// "Escolha do diagrama": only the diagrams this code can give, each as a card
// with a real thumbnail drawn by the engine.
import { useT, useLocale, type Key } from '../../i18n';
import { DIAGRAM_KINDS, langOfKind } from '../../model/kinds';
import type { DiagramKind } from '../../model/types';
import { buildScene, prepareLayout } from '../../render';
import { sceneToSvg } from '../../render/svg';
import { defaultTheme } from '../../render/themes';
import { DEFAULT_FILTERS } from '../state/edits';
import { analyze, layoutsFor, openProject, type Project, type ProjectRef } from '../state/project';
import { formatRoute } from '../router';
import { ArrowLeft, Warn } from '../ui/icons';
import { useAsync } from '../useAsync';
import { ProjectMissing, ScreenLoading } from './common';

export function Choose({ project: ref }: { project: ProjectRef }) {
  const t = useT();
  const key = ref.type === 'example' ? `${ref.lang}/${ref.name}` : ref.id;
  const { value: project, error, loading } = useAsync(key, () => openProject(ref));
  if (error) return <ProjectMissing />;
  if (loading || !project) return <ScreenLoading />;

  const kinds = DIAGRAM_KINDS.filter((k) => project.langs.includes(langOfKind(k)));
  const skipped = project.skipped.length + project.unclaimed.length;
  return (
    <div className="screen choose">
      <header className="screen-head">
        <a className="back" href="#/app">
          <ArrowLeft size={18} />
          {t('choose.back')}
        </a>
        <h1>{t('choose.title')}</h1>
        <p className="lede project-line">
          <span className="mono">{project.name}</span>
          <span>{t('choose.files', { n: project.files.length })}</span>
          {project.langs.map((l) => (
            <span key={l} className={`lang-tag lang-${l}`}>
              {t(`lang.${l}` as Key)} · {project.counts[l]}
            </span>
          ))}
        </p>
      </header>

      <ul className="kinds">
        {kinds.map((k) => (
          <li key={k}>
            <KindCard project={project} kind={k} />
          </li>
        ))}
      </ul>

      {skipped > 0 && (
        <details className="skipped">
          <summary>{t('choose.skipped', { n: skipped })}</summary>
          <ul>
            {project.unclaimed.map((p) => (
              <li key={p} className="mono">
                {p}
              </li>
            ))}
            {project.skipped.map((s) => (
              <li key={s.path}>
                <span className="mono">{s.path}</span> · {t(`panel.skip.${s.reason}` as Key)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function KindCard({ project, kind }: { project: Project; kind: DiagramKind }) {
  const t = useT();
  const locale = useLocale();
  const thumb = useAsync(`${project.id}|${kind}|${locale}`, async () => {
    const model = await analyze(project, kind, DEFAULT_FILTERS, locale);
    const theme = defaultTheme(kind);
    const ls = await layoutsFor(`${project.id}|${kind}|base`, model, theme, locale);
    const svg = ls[0] ? sceneToSvg(buildScene(prepareLayout(model, theme, locale), ls[0])) : null;
    return {
      svg,
      nodes: model.nodes.length,
      edges: model.edges.length,
      warnings: model.diagnostics.filter((d) => d.level !== 'info').length,
    };
  });
  const empty = thumb.value && !thumb.value.nodes;
  const href = formatRoute({ page: 'editor', project: project.ref, kind });
  return (
    <a className={`kind${empty ? ' is-empty' : ''}`} href={href} aria-busy={thumb.loading}>
      <div className="thumb" aria-hidden="true">
        {thumb.value?.svg ? (
          // The markup comes from sceneToSvg, which escapes every text and attribute.
          <div className="thumb-svg" dangerouslySetInnerHTML={{ __html: thumb.value.svg }} />
        ) : (
          <span className="thumb-wait">{thumb.loading ? t('choose.counting') : t('choose.empty')}</span>
        )}
      </div>
      <div className="kind-text">
        <h2>{t(`kind.${kind}` as Key)}</h2>
        <p>{t(`notation.${kind}` as Key)}</p>
        {thumb.value && (
          <p className="counts">
            {t('choose.nodes', { n: thumb.value.nodes })} · {t('choose.edges', { n: thumb.value.edges })}
            {thumb.value.warnings > 0 && (
              <span className="warn">
                <Warn size={14} /> {thumb.value.warnings}
              </span>
            )}
          </p>
        )}
      </div>
    </a>
  );
}
