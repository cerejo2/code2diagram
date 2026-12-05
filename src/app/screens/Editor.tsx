// The editor: the diagram is the user's now. The engine's layout is the
// starting point; drags, renames, hidden elements, retyped links and notes are
// kept as edits on top of it (undo/redo, saved per project and diagram).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useT, type Key } from '../../i18n';
import { rerouteLayout } from '../../layout/reroute';
import type { Point } from '../../layout/types';
import { langOfKind } from '../../model/kinds';
import { limitModel, MAX_NODES } from '../../model/limit';
import type { DiagramKind, SourceRef } from '../../model/types';
import { buildScene, prepareLayout } from '../../render';
import { noteNodeId, withNotes } from '../../render/notes';
import { defaultTheme, THEMES, type ThemeId } from '../../render/themes';
import type { Arrival, Focus } from '../Canvas';
import { describe } from '../describe';
import { ExportDialog } from '../editor/ExportDialog';
import { Inspector } from '../editor/Inspector';
import { SourceModal } from '../editor/SourceModal';
import { TableView } from '../editor/TableView';
import { Viewport } from '../editor/Viewport';
import { formatRoute, navigate } from '../router';
import {
  applyEdits,
  commit as commitTo,
  DEFAULT_FILTERS,
  emptyEdits,
  historyOf,
  redo,
  undo,
  type Edits,
} from '../state/edits';
import { loadEdits, saveEdits } from '../state/persist';
import {
  analyze,
  analyzeOptions,
  layoutsFor,
  openProject,
  projectId,
  type Project,
  type ProjectRef,
} from '../state/project';
import { ArrowLeft, Chevron, Diagram, Download, Redo, Replay, TableIcon, Undo } from '../ui/icons';
import { useAsync } from '../useAsync';
import { ProjectMissing, ScreenLoading } from './common';

interface Props {
  project: ProjectRef;
  kind: DiagramKind;
  theme?: ThemeId;
}

export function Editor({ project: ref, kind, theme }: Props) {
  const t = useT();
  const id = projectId(ref);
  const proj = useAsync(id, () => openProject(ref));
  const saved = useAsync(`${id}|${kind}`, () => loadEdits(id, kind));
  if (proj.error) return <ProjectMissing />;
  if (proj.loading || !proj.value || saved.loading) return <ScreenLoading />;
  const project = proj.value;
  if (!project.langs.includes(langOfKind(kind)))
    return (
      <div className="screen center">
        <p>{t('editor.notFound')}</p>
        <a className="btn primary" href={formatRoute({ page: 'choose', project: ref })}>
          {t('editor.back')}
        </a>
      </div>
    );
  const s = saved.value;
  const initial: Edits = s ? { ...emptyEdits(), ...s, filters: { ...DEFAULT_FILTERS, ...s.filters } } : emptyEdits();
  return <EditorBody key={`${id}|${kind}`} project={project} kind={kind} routeTheme={theme} initial={initial} />;
}

type View = 'diagram' | 'table';

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

function EditorBody({
  project,
  kind,
  routeTheme,
  initial,
}: {
  project: Project;
  kind: DiagramKind;
  routeTheme?: ThemeId;
  initial: Edits;
}) {
  const t = useT();
  const locale = useLocale();
  const [history, setHistory] = useState(() => historyOf(initial));
  const edits = history.present;
  const [view, setView] = useState<View>('diagram');
  const [hover, setHover] = useState<Focus>(null);
  const [selected, setSelected] = useState<Focus>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [motion, setMotion] = useState<{ mode: Arrival['mode']; n: number }>({ mode: 'enter', n: 0 });
  const [source, setSource] = useState<SourceRef | null>(null);
  const theme = edits.theme ?? routeTheme ?? defaultTheme(kind);

  const commit = useCallback((change: (e: Edits) => Edits) => {
    setHistory((h) => commitTo(h, change(h.present)));
    setMotion((m) => (m.mode === 'enter' ? { mode: 'flip', n: m.n } : m));
  }, []);
  const slide = () => setMotion((m) => ({ mode: 'flip', n: m.n + 1 }));

  // Analysis depends on the filters the analyzers know about and the language.
  const optsKey = JSON.stringify(analyzeOptions(edits.filters, locale));
  const analysed = useAsync(`${project.id}|${kind}|${optsKey}`, () => analyze(project, kind, edits.filters, locale));
  const original = analysed.loading ? undefined : analysed.value;
  const limited = useMemo(
    () => (original ? limitModel(applyEdits(original, edits, locale), edits.focus) : undefined),
    [original, edits, locale],
  );
  const model = limited?.model;

  // Layout depends on which elements are there and which members they show.
  const f = edits.filters;
  const plain =
    !edits.hidden.length && JSON.stringify(f) === JSON.stringify(DEFAULT_FILTERS) && edits.focus === undefined;
  const structure = model
    ? plain
      ? `${project.id}|${kind}|base`
      : `${project.id}|${kind}|${optsKey}|${[...edits.hidden].sort().join(',')}|${f.constructors}${f.privates}${f.patterns}|${limited?.focus ?? ''}`
    : null;
  const lay = useAsync(structure && `${structure}|${theme}|${locale}`, () =>
    layoutsFor(structure!, model!, theme, locale),
  );
  const layouts = lay.value ?? [];
  const count = Math.min(3, layouts.length);
  const candidate = Math.min(edits.candidate, Math.max(0, count - 1));
  const base = layouts[candidate];

  const prepared = useMemo(() => (model ? prepareLayout(model, theme, locale) : undefined), [model, theme, locale]);
  const positions = useMemo(() => {
    if (!drag || drag.id.startsWith('note:')) return edits.positions;
    return { ...edits.positions, [drag.id]: { x: drag.x, y: drag.y } };
  }, [edits.positions, drag]);
  const notes = useMemo(
    () =>
      drag?.id.startsWith('note:')
        ? edits.notes.map((n) => (noteNodeId(n.id) === drag.id ? { ...n, x: drag.x, y: drag.y } : n))
        : edits.notes,
    [edits.notes, drag],
  );
  const layout = useMemo(
    () => (prepared && base ? rerouteLayout(prepared.input, base, positions) : undefined),
    [prepared, base, positions],
  );
  const scene = useMemo(
    () => (prepared && layout ? withNotes(buildScene(prepared, layout), notes, prepared.theme) : undefined),
    [prepared, layout, notes],
  );

  const description = useMemo(() => (model ? describe(model, locale) : []), [model, locale]);
  const title = `${t(`kind.${kind}` as Key)} · ${project.name}`;

  // Saved a moment after the last change (not while nothing has changed).
  useEffect(() => {
    if (edits === initial) return;
    const h = setTimeout(() => void saveEdits(project.id, kind, edits), 300);
    return () => clearTimeout(h);
  }, [edits, initial, project.id, kind]);

  const boxOf = (id: string) => scene?.nodes.find((n) => n.id === id)?.box;
  const place = (id: string, p: Point) =>
    commit((e) =>
      id.startsWith('note:')
        ? { ...e, notes: e.notes.map((n) => (noteNodeId(n.id) === id ? { ...n, ...p } : n)) }
        : { ...e, positions: { ...e.positions, [id]: p } },
    );

  const doUndo = () => {
    setHistory(undo);
    slide();
  };
  const doRedo = () => {
    setHistory(redo);
    slide();
  };
  const hideOrDelete = (target: Focus) => {
    if (target?.type !== 'node') return;
    const id = target.id;
    if (id.startsWith('note:')) commit((e) => ({ ...e, notes: e.notes.filter((n) => noteNodeId(n.id) !== id) }));
    else commit((e) => ({ ...e, hidden: [...e.hidden, id] }));
    setSelected(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setHistory(e.shiftKey ? redo : undo);
        setMotion((m) => ({ mode: 'flip', n: m.n + 1 }));
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        setHistory(redo);
        setMotion((m) => ({ mode: 'flip', n: m.n + 1 }));
      } else if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const addNote = () => {
    const at = selected?.type === 'node' ? boxOf(selected.id) : undefined;
    const id = Date.now().toString(36);
    const x = at ? at.x + at.width + 48 : 24;
    const y = at ? at.y : (scene?.height ?? 0) + 8;
    commit((e) => ({
      ...e,
      notes: [
        ...e.notes,
        {
          id,
          text: locale === 'pt' ? 'Nota' : 'Note',
          x,
          y,
          links: at && selected && !selected.id.startsWith('note:') ? [selected.id] : [],
        },
      ],
    }));
    setSelected({ type: 'node', id: noteNodeId(id) });
  };

  const [exporting, setExporting] = useState(false);
  const exportContext = () => ({
    name: project.name,
    kind,
    title,
    model: model!,
    original: original!,
    edits,
    theme: THEMES[theme],
    layout: layout!,
    scene: scene!,
  });

  const shown = hover ?? selected;
  const evidence = useMemo(() => {
    if (!scene || !shown) return null;
    if (shown.type === 'edge') return scene.edges.find((e) => e.id === shown.id)?.sentence ?? null;
    const n = scene.nodes.find((x) => x.id === shown.id);
    return n ? `${n.aria}${n.source ? ` · ${n.source}` : ''}` : null;
  }, [scene, shown]);

  const busy = analysed.loading || lay.loading;
  const over = !!limited?.groups.length;
  const lang = langOfKind(kind);
  const empty = model && !model.nodes.length;

  return (
    <div className="screen editor">
      <div className="toolbar" role="toolbar" aria-label={title}>
        <a className="back" href={formatRoute({ page: 'choose', project: project.ref })}>
          <ArrowLeft size={18} />
          <span className="hide-sm">{t('editor.back')}</span>
        </a>
        <h1 className="ed-title">{title}</h1>
        <div className="segmented two" role="radiogroup" aria-label={t('editor.view.diagram')}>
          {(['diagram', 'table'] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)}>
              {v === 'diagram' ? <Diagram size={16} /> : <TableIcon size={16} />}
              <span className="hide-sm">{t(`editor.view.${v}`)}</span>
            </button>
          ))}
        </div>
        <div className="tool-group">
          <button
            type="button"
            className="icon"
            aria-label={t('editor.undo')}
            title={`${t('editor.undo')} (Ctrl+Z)`}
            onClick={doUndo}
            disabled={!history.past.length}
          >
            <Undo />
          </button>
          <button
            type="button"
            className="icon"
            aria-label={t('editor.redo')}
            title={`${t('editor.redo')} (Ctrl+Shift+Z)`}
            onClick={doRedo}
            disabled={!history.future.length}
          >
            <Redo />
          </button>
        </div>
        <div className="tool-group candidates">
          <button
            type="button"
            className="icon"
            aria-label={t('editor.prevCandidate')}
            disabled={count < 2}
            onClick={() => {
              commit((e) => ({ ...e, candidate: (candidate + count - 1) % count }));
              slide();
            }}
          >
            <Chevron dir="left" />
          </button>
          <span className="count" aria-live="polite">
            {count ? t('editor.candidate', { i: candidate + 1, n: count }) : '—'}
          </span>
          <button
            type="button"
            className="icon"
            aria-label={t('editor.nextCandidate')}
            disabled={count < 2}
            onClick={() => {
              commit((e) => ({ ...e, candidate: (candidate + 1) % count }));
              slide();
            }}
          >
            <Chevron dir="right" />
          </button>
        </div>
        <button type="button" className="btn primary" onClick={() => setExporting(true)} disabled={!scene || !model}>
          <Download size={18} />
          <span>{t('editor.export')}</span>
        </button>
      </div>

      <div className="workbench">
        <div className={`stage-wrap${busy ? ' busy' : ''}${over ? ' limited' : ''}`} aria-busy={busy}>
          {over && limited && (
            <div className="limit-note" role="status">
              <p>
                {t(`editor.limit.note.${lang}` as Key, { n: limited.total })}
                {limited.truncated && ` ${t('editor.limit.truncated', { max: MAX_NODES })}`}
              </p>
              {limited.groups.length > 1 && (
                <label>
                  <span>{t(`editor.limit.group.${lang}` as Key)}</span>
                  <select
                    value={limited.focus}
                    onChange={(e) => {
                      const focus = e.target.value;
                      commit((x) => ({ ...x, focus, candidate: 0 }));
                      setSelected(null);
                    }}
                  >
                    {limited.groups.map((g) => (
                      <option key={g.key} value={g.key}>
                        {`${g.key || t('editor.limit.none')} (${g.count})`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
          {empty ? (
            <p className="empty">{t('editor.empty')}</p>
          ) : !scene ? (
            <p className="empty">{t('editor.busy')}</p>
          ) : view === 'table' && model ? (
            <TableView model={model} scene={scene} onSource={project.files.length ? setSource : undefined} />
          ) : (
            <Viewport
              scene={scene}
              arrival={{ mode: motion.mode, token: `${lay.doneKey}|${motion.n}` }}
              focus={shown}
              selected={selected}
              title={title}
              fitToken={`${lay.doneKey}`}
              onFocus={setHover}
              onPick={setSelected}
              onDrag={(id, x, y) => setDrag({ id, x, y })}
              onDrop={(id, x, y) => {
                setDrag(null);
                place(id, { x, y });
              }}
              onRemove={(id) => hideOrDelete({ type: 'node', id })}
              onNudge={(id, dx, dy) => {
                const b = boxOf(id);
                if (b) place(id, { x: Math.max(8, b.x + dx), y: Math.max(8, b.y + dy) });
              }}
            />
          )}
          <div className="ed-foot">
            <p className={`evidence${evidence ? ' on' : ''}`} aria-live="polite">
              {evidence ?? t('editor.hint')}
            </p>
            <button
              type="button"
              className="ghost sm"
              onClick={() => setMotion((m) => ({ mode: 'enter', n: m.n + 1 }))}
              disabled={!scene || view !== 'diagram'}
            >
              <Replay />
              {t('editor.redraw')}
            </button>
          </div>
        </div>

        {model && original && (
          <Inspector
            kind={kind}
            model={model}
            original={original}
            edits={edits}
            theme={theme}
            selected={selected}
            description={description}
            skipped={project.skipped}
            commit={commit}
            onTheme={(th) => {
              commit((e) => ({ ...e, theme: th }));
              navigate({ page: 'editor', project: project.ref, kind, theme: th }, true);
            }}
            onSource={project.files.length ? setSource : undefined}
            fixed={!!project.models}
            onSelect={setSelected}
            onAddNote={addNote}
            onReset={() => {
              commit((e) => ({ ...e, positions: {}, candidate: 0 }));
              slide();
            }}
          />
        )}
      </div>
      {exporting && scene && model && original && layout && (
        <ExportDialog context={exportContext} onClose={() => setExporting(false)} />
      )}
      {source && (
        <SourceModal
          key={`${source.file}:${source.line}`}
          files={project.files}
          at={source}
          onClose={() => setSource(null)}
        />
      )}
    </div>
  );
}
