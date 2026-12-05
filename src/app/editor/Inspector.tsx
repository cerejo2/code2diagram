// The side panel: what is selected (rename, hide, retype a link, edit a note),
// then the diagram itself (theme, filters, notes, layout), its description and
// its diagnostics.
import { useEffect, useRef, useState } from 'react';
import { useLocale, useT, type Key } from '../../i18n';
import type { Skipped } from '../../io/collect';
import { PATTERNS, ROLE_LABELS, shownPatterns } from '../../model/patterns';
import type {
  DiagramEdge,
  DiagramKind,
  DiagramModel,
  DiagramNode,
  PatternInstance,
  SourceRef,
} from '../../model/types';
import { relationSentence } from '../../render/notations/edges';
import { noteNodeId } from '../../render/notes';
import { THEMES, type ThemeId } from '../../render/themes';
import type { Focus } from '../Canvas';
import { EDITABLE_KINDS, type Edits, type Filters, type Note } from '../state/edits';
import { Check, Code, Copy, EyeOff, Info, NoteIcon, Replay, Trash, Warn } from '../ui/icons';

const THEME_IDS: ThemeId[] = ['vp', 'ssms', 'drawio-dark', 'caderno'];
const UML = new Set<DiagramKind>(['java.class', 'c.struct']);

const FILTERS: Partial<Record<DiagramKind, (keyof Filters)[]>> = {
  'java.class': ['accessors', 'dependencies', 'constructors', 'privates', 'patterns'],
  'c.callgraph': ['externals'],
  'bash.callgraph': ['externals'],
  'bash.dependency': ['externals'],
};

export interface InspectorProps {
  kind: DiagramKind;
  model: DiagramModel;
  /** The analysed model before edits (original names, hidden nodes still there). */
  original: DiagramModel;
  edits: Edits;
  theme: ThemeId;
  selected: Focus;
  description: string[];
  skipped: Skipped[];
  commit(change: (e: Edits) => Edits): void;
  onTheme(t: ThemeId): void;
  /** Absent when the code is not at hand (a diagram reopened from JSON). */
  onSource?(ref: SourceRef): void;
  /** The model cannot be analysed again: hide the filters that would. */
  fixed?: boolean;
  onSelect(f: Focus): void;
  onAddNote(): void;
  onReset(): void;
}

export function Inspector(p: InspectorProps) {
  const t = useT();
  const sel = p.selected;
  const note = sel?.type === 'node' ? p.edits.notes.find((n) => noteNodeId(n.id) === sel.id) : undefined;
  const picked = sel?.type === 'node' && !note ? p.model.nodes.find((n) => n.id === sel.id) : undefined;
  const line = sel?.type === 'edge' ? p.model.edges.find((e) => e.id === sel.id) : undefined;
  // A collaboration, or one of its role lines, shows the pattern it stands for.
  const patternId =
    picked?.kind === 'collaboration' ? picked.id : line?.kind === 'binding' ? line.from.node : undefined;
  const pattern = patternId ? p.original.patterns?.find((x) => x.id === patternId) : undefined;
  const node = pattern ? undefined : picked;
  const edge = pattern ? undefined : line;

  return (
    <aside className="inspector" aria-label={t('panel.diagram')}>
      {note && <NotePanel key={note.id} note={note} {...p} />}
      {pattern && <PatternPanel key={pattern.id} pattern={pattern} {...p} />}
      {node && <NodePanel key={node.id} node={node} {...p} />}
      {edge && <EdgePanel key={edge.id} edge={edge} {...p} />}
      {!note && !node && !edge && !pattern && <p className="hint">{t('panel.select')}</p>}
      <DiagramPanel {...p} />
      <DescriptionPanel lines={p.description} />
      <DiagnosticsPanel model={p.model} skipped={p.skipped} onSource={p.onSource} />
    </aside>
  );
}

function SourceButton({ at, onSource }: { at?: SourceRef; onSource?(r: SourceRef): void }) {
  const t = useT();
  if (!at || !onSource) return null;
  return (
    <button type="button" className="btn sm" onClick={() => onSource(at)}>
      <Code size={16} />
      {t('panel.source')} <span className="mono muted">{`${at.file}:${at.line}`}</span>
    </button>
  );
}

function NodePanel({
  node,
  model,
  original,
  edits,
  commit,
  onSource,
  onSelect,
}: InspectorProps & { node: DiagramNode }) {
  const t = useT();
  const locale = useLocale();
  // The node's links, so a line can be chosen from the keyboard too (lines are not in the Tab order).
  const links = model.edges.filter((e) => e.from.node === node.id || e.to.node === node.id);
  const orig = original.nodes.find((n) => n.id === node.id);
  const shown = node.label ?? node.name;
  const rename = (value: string) => {
    const v = value.trim();
    const base = orig?.label ?? orig?.name;
    commit((e) => {
      const names = { ...e.names };
      if (!v || v === base) delete names[node.id];
      else names[node.id] = v;
      return { ...e, names };
    });
  };
  return (
    <section className="panel" aria-labelledby="sel-h">
      <h2 id="sel-h" className="panel-h">
        {shown}
      </h2>
      <label className="field">
        <span>{t('panel.name')}</span>
        <input
          defaultValue={edits.names[node.id] ?? shown}
          onBlur={(e) => rename(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          spellCheck={false}
        />
      </label>
      <div className="row wrap">
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            commit((e) => ({ ...e, hidden: [...e.hidden, node.id] }));
            onSelect(null);
          }}
        >
          <EyeOff size={16} />
          {t('panel.hide')}
        </button>
        <SourceButton at={node.ref ?? node.evidence?.find((x) => x.ref)?.ref} onSource={onSource} />
      </div>
      {links.length > 0 && (
        <div className="node-links">
          <h3 className="sub-h">{t('panel.links')}</h3>
          <ul className="links">
            {links.map((e) => (
              <li key={e.id}>
                <button type="button" className="link-pick" onClick={() => onSelect({ type: 'edge', id: e.id })}>
                  {relationSentence(e, model, locale)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function PatternPanel({ pattern, model, commit, onSource, onSelect }: InspectorProps & { pattern: PatternInstance }) {
  const t = useT();
  const locale = useLocale();
  const spec = PATTERNS[pattern.pattern];
  const name = (id: string) => {
    const n = model.nodes.find((x) => x.id === id);
    return n ? (n.label ?? n.name) : undefined;
  };
  // Roles in the pattern's own order, each with the classes that play it.
  const roles = spec.roles
    .map((role) => ({ role, nodes: pattern.roles.filter((r) => r.role === role).map((r) => r.node) }))
    .filter((r) => r.nodes.length);
  return (
    <section className="panel" aria-labelledby="sel-h">
      <p className="eyebrow">{t('panel.pattern')}</p>
      <h2 id="sel-h" className="panel-h">
        {spec.title}
      </h2>
      <p className="about">{t(`pattern.${pattern.pattern}` as Key)}</p>
      <h3 className="sub-h">{t('panel.roles')}</h3>
      <dl className="roles">
        {roles.map(({ role, nodes }) => (
          <div key={role}>
            <dt>{ROLE_LABELS[locale][role] ?? role}</dt>
            {nodes.map((id) => (
              <dd key={id}>
                {name(id) !== undefined ? (
                  <button type="button" className="link-pick" onClick={() => onSelect({ type: 'node', id })}>
                    {name(id)}
                  </button>
                ) : (
                  <span className="muted">{id.replace(/^.*\./, '')}</span>
                )}
              </dd>
            ))}
          </div>
        ))}
      </dl>
      {pattern.evidence.length > 0 && (
        <div className="evidence-list">
          <h3>{t('panel.evidence')}</h3>
          <ul>
            {pattern.evidence.map((ev, i) => (
              <li key={i}>
                <span>{ev.note ?? ev.rule}</span>
                <SourceButton at={ev.ref} onSource={onSource} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="row wrap">
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            commit((e) => ({ ...e, hidden: [...e.hidden, pattern.id] }));
            onSelect(null);
          }}
        >
          <EyeOff size={16} />
          {t('panel.hide')}
        </button>
      </div>
    </section>
  );
}

function EdgePanel({ edge, kind, model, original, commit, onSource }: InspectorProps & { edge: DiagramEdge }) {
  const t = useT();
  const name = (id: string) => {
    const n = model.nodes.find((x) => x.id === id);
    return n ? (n.label ?? n.name) : id;
  };
  const orig = original.edges.find((e) => e.id === edge.id) ?? edge;
  const editable = EDITABLE_KINDS.includes(orig.kind);
  const set = (field: 'kind' | 'fromRole' | 'toRole' | 'fromMultiplicity' | 'toMultiplicity', value: string) =>
    commit((e) => {
      const cur = { ...e.edges[edge.id] };
      const base = {
        kind: orig.kind,
        fromRole: orig.from.role,
        toRole: orig.to.role,
        fromMultiplicity: orig.from.multiplicity,
        toMultiplicity: orig.to.multiplicity,
      }[field];
      if ((value || undefined) === base) delete cur[field];
      else (cur as Record<string, string>)[field] = value;
      const edges = { ...e.edges };
      if (Object.keys(cur).length) edges[edge.id] = cur;
      else delete edges[edge.id];
      return { ...e, edges };
    });
  const end = (side: 'from' | 'to') => (
    <fieldset className="end">
      <legend>
        {t(side === 'from' ? 'panel.from' : 'panel.to')}: <strong>{name(edge[side].node)}</strong>
      </legend>
      <label className="field">
        <span>{t('panel.role')}</span>
        <input
          defaultValue={edge[side].role ?? ''}
          onBlur={(e) => set(side === 'from' ? 'fromRole' : 'toRole', e.target.value.trim())}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          spellCheck={false}
        />
      </label>
      <label className="field">
        <span>{t('panel.multiplicity')}</span>
        <input
          defaultValue={edge[side].multiplicity ?? ''}
          list="mults"
          onBlur={(e) => set(side === 'from' ? 'fromMultiplicity' : 'toMultiplicity', e.target.value.trim())}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          spellCheck={false}
        />
      </label>
    </fieldset>
  );
  // Chosen from a node's links: the button is gone, so give focus to the heading
  // (the panel is keyed by edge, so this runs once per edge).
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus();
  }, []);
  return (
    <section className="panel" aria-labelledby="sel-h">
      <h2 id="sel-h" className="panel-h" ref={heading} tabIndex={-1}>
        {name(edge.from.node)} → {name(edge.to.node)}
      </h2>
      {editable && (
        <label className="field">
          <span>{t('panel.edgeKind')}</span>
          <select value={edge.kind} onChange={(e) => set('kind', e.target.value)}>
            {EDITABLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`edge.${k}` as Key)}
              </option>
            ))}
          </select>
        </label>
      )}
      {editable && UML.has(kind) && (
        <>
          {end('from')}
          {end('to')}
          <datalist id="mults">
            {['1', '0..1', '*', '0..*', '1..*'].map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </>
      )}
      {edge.evidence.length > 0 && (
        <div className="evidence-list">
          <h3>{t('panel.evidence')}</h3>
          <ul>
            {edge.evidence.map((ev, i) => (
              <li key={i}>
                <span>{ev.note ?? ev.rule}</span>
                <SourceButton at={ev.ref} onSource={onSource} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function NotePanel({ note, model, commit, onSelect }: InspectorProps & { note: Note }) {
  const t = useT();
  const update = (change: Partial<Note>) =>
    commit((e) => ({ ...e, notes: e.notes.map((n) => (n.id === note.id ? { ...n, ...change } : n)) }));
  const name = (id: string) => {
    const n = model.nodes.find((x) => x.id === id);
    return n ? (n.label ?? n.name) : id;
  };
  const free = model.nodes.filter((n) => !note.links.includes(n.id));
  return (
    <section className="panel" aria-labelledby="sel-h">
      <h2 id="sel-h" className="panel-h">
        <NoteIcon size={18} /> {t('panel.note')}
      </h2>
      <label className="field">
        <span>{t('panel.noteText')}</span>
        <textarea defaultValue={note.text} rows={4} onBlur={(e) => update({ text: e.target.value })} />
      </label>
      {note.links.length > 0 && (
        <ul className="links">
          {note.links.map((l) => (
            <li key={l}>
              {name(l)}
              <button
                type="button"
                className="icon sm"
                aria-label={`${t('panel.delete')}: ${name(l)}`}
                onClick={() => update({ links: note.links.filter((x) => x !== l) })}
              >
                <Trash size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="field">
        <span>{t('panel.noteLink')}</span>
        <select value="" onChange={(e) => e.target.value && update({ links: [...note.links, e.target.value] })}>
          <option value="">{t('panel.noteNone')}</option>
          {free.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label ?? n.name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="btn sm danger"
        onClick={() => {
          commit((e) => ({ ...e, notes: e.notes.filter((n) => n.id !== note.id) }));
          onSelect(null);
        }}
      >
        <Trash size={16} />
        {t('panel.delete')}
      </button>
    </section>
  );
}

/** Filters the analyzers apply (the others only change what is drawn). */
const ANALYSIS: ReadonlySet<keyof Filters> = new Set(['accessors', 'dependencies', 'externals']);

function DiagramPanel({ kind, original, edits, theme, fixed, commit, onTheme, onAddNote, onReset }: InspectorProps) {
  const t = useT();
  const locale = useLocale();
  const filters = (FILTERS[kind] ?? []).filter((f) => !fixed || !ANALYSIS.has(f));
  const patterns = shownPatterns(original).length;
  return (
    <section className="panel" aria-labelledby="dg-h">
      <h2 id="dg-h" className="panel-h small">
        {t('panel.diagram')}
      </h2>
      <label className="field">
        <span>{t('editor.theme')}</span>
        <select value={theme} onChange={(e) => onTheme(e.target.value as ThemeId)}>
          {THEME_IDS.map((id) => (
            <option key={id} value={id}>
              {THEMES[id].name[locale]}
            </option>
          ))}
        </select>
      </label>
      {filters.length > 0 && (
        <fieldset className="checks">
          <legend>{t('editor.filters')}</legend>
          {filters.map((f) => (
            <label key={f} className="check">
              <input
                type="checkbox"
                checked={edits.filters[f]}
                disabled={f === 'patterns' && !patterns && !edits.filters[f]}
                onChange={(e) => commit((x) => ({ ...x, filters: { ...x.filters, [f]: e.target.checked } }))}
              />
              {t(`editor.filter.${f}` as Key, { n: patterns })}
            </label>
          ))}
        </fieldset>
      )}
      <div className="row wrap">
        <button type="button" className="btn sm" onClick={onAddNote}>
          <NoteIcon size={16} />
          {t('panel.newNote')}
        </button>
        <button type="button" className="btn sm" onClick={onReset}>
          <Replay />
          {t('editor.reset')}
        </button>
        {edits.hidden.length > 0 && (
          <button type="button" className="btn sm" onClick={() => commit((e) => ({ ...e, hidden: [] }))}>
            {t('panel.showAll', { n: edits.hidden.length })}
          </button>
        )}
      </div>
    </section>
  );
}

function DescriptionPanel({ lines }: { lines: string[] }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = () =>
    void navigator.clipboard?.writeText(lines.join(' ')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  return (
    <details className="panel fold" open>
      <summary className="panel-h small">{t('panel.description')}</summary>
      <div className="description" aria-live="polite">
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
      <button type="button" className="btn sm" onClick={copy}>
        {copied ? <Check size={16} /> : <Copy size={16} />}
        {t(copied ? 'desc.copied' : 'desc.copy')}
      </button>
    </details>
  );
}

function DiagnosticsPanel({
  model,
  skipped,
  onSource,
}: {
  model: DiagramModel;
  skipped: Skipped[];
  onSource?(r: SourceRef): void;
}) {
  const t = useT();
  const n = model.diagnostics.length;
  return (
    <details className="panel fold">
      <summary className="panel-h small">
        {t('panel.diagnostics')} {n > 0 && <span className="badge">{n}</span>}
      </summary>
      {n === 0 && <p className="muted">{t('panel.noDiagnostics')}</p>}
      <ul className="diags">
        {model.diagnostics.map((d, i) => (
          <li key={i} className={`diag ${d.level}`}>
            {d.level === 'info' ? <Info size={16} /> : <Warn size={16} />}
            <span>{d.message}</span>
            {d.ref &&
              (onSource ? (
                <button type="button" className="link mono" onClick={() => onSource(d.ref!)}>
                  {d.ref.file}:{d.ref.line}
                </button>
              ) : (
                <span className="mono">
                  {d.ref.file}:{d.ref.line}
                </span>
              ))}
          </li>
        ))}
      </ul>
      {skipped.length > 0 && (
        <>
          <h3 className="sub-h">{t('panel.skippedFiles')}</h3>
          <ul className="diags">
            {skipped.map((s) => (
              <li key={s.path} className="diag info">
                <span className="mono">{s.path}</span> · {t(`panel.skip.${s.reason}` as Key)}
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
