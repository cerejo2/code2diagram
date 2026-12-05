// "Entrada": examples first, then every way to bring code (drop, pick, zip,
// paste, GitHub) and the projects opened before.
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { translate, useLocale, useT, type Key } from '../../i18n';
import {
  fromDataTransfer,
  fromFileList,
  fromGitHub,
  fromPaste,
  GITHUB_LIMITS,
  GitHubError,
  parseGitHubUrl,
  type Collected,
} from '../../io/collect';
import { LANGS } from '../../model/kinds';
import type { Lang } from '../../model/types';
import { EXAMPLES } from '../examples';
import { navigate } from '../router';
import { forgetProject, loadRecent, type ProjectSource, type RecentProject } from '../state/persist';
import { parseDiagramFile } from '../../export/json';
import { createDiagramProject, createProject } from '../state/project';
import { ArrowRight, Clipboard, Close, FileIcon, Folder, GitHub, Upload } from '../ui/icons';
import { useAsync } from '../useAsync';

type Busy = { text: string } | null;

export function Input() {
  const t = useT();
  const locale = useLocale();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [recentKey, setRecentKey] = useState(0);
  const recent = useAsync(`recent${recentKey}`, loadRecent);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const accept = async (name: string, source: ProjectSource, collect: () => Promise<Collected>) => {
    setError(null);
    setBusy({ text: t('input.readingLocal') });
    try {
      const c = await collect();
      const project = await createProject(name, source, c);
      if (!project.langs.length) {
        setError(t('input.empty'));
        return;
      }
      navigate({ page: 'choose', project: project.ref });
    } catch (e) {
      if (e instanceof GitHubError) setError(t(`input.err.${e.code}` as Key));
      else setError(t('input.err.zip'));
    } finally {
      setBusy(null);
    }
  };

  /** An Code2Diagram diagram file opens straight in the editor. */
  const openDiagram = async (file: File) => {
    setError(null);
    setBusy({ text: t('input.readingLocal') });
    try {
      const d = parseDiagramFile(await file.text());
      const project = await createDiagramProject(d);
      navigate({ page: 'editor', project: project.ref, kind: d.kind, theme: d.theme });
    } catch (e) {
      setError(t(e instanceof Error && e.message === 'version' ? 'input.err.jsonVersion' : 'input.err.json'));
    } finally {
      setBusy(null);
    }
  };
  const isDiagram = (f: File | undefined, count: number) => !!f && count === 1 && /\.json$/i.test(f.name);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const items = e.dataTransfer.items;
    const first = e.dataTransfer.files[0];
    if (isDiagram(first, e.dataTransfer.files.length)) return void openDiagram(first!);
    const name = items.length === 1 && first ? first.name.replace(/\.zip$/i, '') : t('input.defaultName');
    const source: ProjectSource = first?.name.toLowerCase().endsWith('.zip') ? 'zip' : 'folder';
    void accept(name, source, () => fromDataTransfer(items));
  };

  const pick = (files: FileList | null, folder: boolean) => {
    if (!files?.length) return;
    const f = files[0]! as File & { webkitRelativePath?: string };
    if (!folder && isDiagram(f, files.length)) return void openDiagram(f);
    const zip = !folder && files.length === 1 && f.name.toLowerCase().endsWith('.zip');
    const name = folder
      ? f.webkitRelativePath?.split('/')[0] || t('input.defaultName')
      : files.length === 1
        ? f.name.replace(/\.zip$/i, '')
        : t('input.defaultName');
    void accept(name, folder ? 'folder' : zip ? 'zip' : 'files', () => fromFileList(files));
  };

  return (
    <div className="screen input">
      <header className="screen-head">
        <h1>{t('input.title')}</h1>
        <p className="lede">{t('input.sub')}</p>
      </header>

      {recent.value && recent.value.length > 0 && (
        <Recent list={recent.value} onForget={(id) => void forgetProject(id).then(() => setRecentKey((k) => k + 1))} />
      )}

      <section className="block" aria-labelledby="ex-h">
        <div className="block-head">
          <h2 id="ex-h">{t('input.examples')}</h2>
          <p>{t('input.examples.sub')}</p>
        </div>
        <div className="examples">
          {LANGS.map((lang) => (
            <div key={lang} className="ex-col">
              <h3 className={`lang-tag lang-${lang}`}>{t(`lang.${lang}` as Key)}</h3>
              <ul>
                {EXAMPLES.filter((e) => e.lang === lang).map((e) => (
                  <li key={e.name}>
                    <a className="ex" href={`#/exemplo/${e.lang}/${e.name}`}>
                      <span className="ex-name">{e.name}</span>
                      <span className="ex-desc">{t(`example.${e.lang}.${e.name}` as Key)}</span>
                      <ArrowRight size={16} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="block bring" aria-label={t('input.drop.title')}>
        <div
          className={`drop${over ? ' over' : ''}${busy ? ' busy' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            setOver(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
          }}
          onDrop={onDrop}
        >
          <Upload size={28} />
          <p className="drop-title">{over ? t('input.drop.active') : t('input.drop.title')}</p>
          <p className="drop-sub">{t('input.drop.sub')}</p>
          <div className="drop-actions">
            <label className="btn">
              <Folder size={18} />
              {t('input.pickFolder')}
              <input
                type="file"
                className="visually-hidden"
                webkitdirectory=""
                multiple
                onChange={(e) => pick(e.currentTarget.files, true)}
                disabled={!!busy}
              />
            </label>
            <label className="btn">
              <FileIcon size={18} />
              {t('input.pickFiles')}
              <input
                type="file"
                className="visually-hidden"
                multiple
                onChange={(e) => pick(e.currentTarget.files, false)}
                disabled={!!busy}
              />
            </label>
          </div>
          {busy && (
            <p className="drop-busy" role="status">
              {busy.text}
            </p>
          )}
        </div>

        <div className="side-forms">
          <PasteForm
            disabled={!!busy}
            onSubmit={(text, lang) =>
              void accept(fromPaste(text, lang).files[0]!.path, 'paste', async () => fromPaste(text, lang))
            }
          />
          <GitHubForm
            disabled={!!busy}
            onSubmit={(url) => {
              const target = parseGitHubUrl(url);
              if (!target) return setError(t('input.err.badUrl'));
              abort.current?.abort();
              abort.current = new AbortController();
              const signal = abort.current.signal;
              void accept(`${target.owner}/${target.repo}`, 'github', () =>
                fromGitHub(
                  target,
                  (done, total) => setBusy({ text: translate(locale, 'input.reading', { done, total }) }),
                  signal,
                ),
              );
            }}
          />
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

function Recent({ list, onForget }: { list: RecentProject[]; onForget(id: string): void }) {
  const t = useT();
  return (
    <section className="block" aria-labelledby="recent-h">
      <div className="block-head">
        <h2 id="recent-h">{t('input.recent')}</h2>
      </div>
      <ul className="recent">
        {list.map((r) => (
          <li key={r.id}>
            <a href={`#/projeto/${r.id}`}>
              <span className="ex-name">{r.name}</span>
              <span className="ex-desc">
                {r.source === 'json' ? t('input.recent.diagram') : t('input.recent.files', { n: r.files })}
              </span>
            </a>
            <button
              type="button"
              className="icon sm"
              aria-label={`${t('panel.delete')}: ${r.name}`}
              onClick={() => onForget(r.id)}
            >
              <Close size={16} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PasteForm({ disabled, onSubmit }: { disabled: boolean; onSubmit(text: string, lang: Lang): void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [lang, setLang] = useState<Lang>('java');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) onSubmit(text, lang);
  };
  return (
    <form className="mini-form" onSubmit={submit}>
      <h2 className="mini-title">
        <Clipboard size={18} />
        <label htmlFor="paste">{t('input.paste')}</label>
      </h2>
      <textarea
        id="paste"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t('input.paste.placeholder')}
        spellCheck={false}
        rows={6}
      />
      <div className="row">
        <label className="select">
          <span className="visually-hidden">{t('input.paste.lang')}</span>
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {t(`lang.${l}` as Key)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn primary" disabled={disabled || !text.trim()}>
          {t('input.paste.go')}
        </button>
      </div>
    </form>
  );
}

function GitHubForm({ disabled, onSubmit }: { disabled: boolean; onSubmit(url: string): void }) {
  const t = useT();
  const [url, setUrl] = useState('');
  return (
    <form
      className="mini-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim()) onSubmit(url);
      }}
    >
      <h2 className="mini-title">
        <GitHub size={18} />
        <label htmlFor="gh">{t('input.github')}</label>
      </h2>
      <div className="row">
        <input
          id="gh"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={t('input.github.placeholder')}
          aria-describedby="gh-note"
        />
        <button type="submit" className="btn" disabled={disabled || !url.trim()}>
          {t('input.github.go')}
        </button>
      </div>
      <p id="gh-note" className="note">
        {t('input.github.note', { files: GITHUB_LIMITS.files, mb: GITHUB_LIMITS.totalBytes / 1024 / 1024 })}
      </p>
    </form>
  );
}
