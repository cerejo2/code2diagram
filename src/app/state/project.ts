// The open project: its files (on the main thread, for the source viewer) and
// what the engine worker found in them. A project is either one of the public
// examples or something the visitor brought (kept in IndexedDB).
import type { Collected, Skipped } from '../../io/collect';
import { LANGS } from '../../model/kinds';
import type { DiagramKind, DiagramModel, Lang, SourceFile } from '../../model/types';
import type { Layout } from '../../layout/types';
import type { Locale } from '../../render/notations/nodes';
import type { ThemeId } from '../../render/themes';
import { ask } from '../../worker/client';
import type { Loaded } from '../../worker/protocol';
import { EXAMPLES, loadExample, type Example } from '../examples';
import type { DiagramFile } from '../../export/json';
import { DEFAULT_FILTERS, type Filters } from './edits';
import { loadProject, saveEdits, saveProject, type ProjectSource, type StoredProject } from './persist';

export type ProjectRef = { type: 'example'; lang: Lang; name: string } | { type: 'local'; id: string };

export interface Project {
  id: string;
  ref: ProjectRef;
  name: string;
  source: ProjectSource;
  files: SourceFile[];
  skipped: Skipped[];
  langs: Lang[];
  counts: Partial<Record<Lang, number>>;
  unclaimed: string[];
  /** Set for a diagram reopened from a JSON file: no code, the model is fixed. */
  models?: Partial<Record<DiagramKind, DiagramModel>>;
}

export const projectId = (ref: ProjectRef) => (ref.type === 'example' ? `ex:${ref.lang}/${ref.name}` : ref.id);

export const exampleOf = (ref: ProjectRef): Example | undefined =>
  ref.type === 'example' ? EXAMPLES.find((e) => e.lang === ref.lang && e.name === ref.name) : undefined;

const open = new Map<string, Promise<Project>>();

async function toWorker(
  id: string,
  ref: ProjectRef,
  name: string,
  source: ProjectSource,
  c: Collected,
): Promise<Project> {
  const loaded: Loaded = await ask({ type: 'load', project: id, files: c.files });
  const langs = LANGS.filter((l) => loaded.langs[l]);
  return {
    id,
    ref,
    name,
    source,
    files: c.files,
    skipped: c.skipped,
    langs,
    counts: loaded.langs,
    unclaimed: loaded.unclaimed,
  };
}

/** Loads a project into the worker once; later calls share the promise. Rejects if a local project is gone. */
export function openProject(ref: ProjectRef): Promise<Project> {
  const id = projectId(ref);
  let p = open.get(id);
  if (!p) {
    p = (async () => {
      const ex = exampleOf(ref);
      if (ex) return toWorker(id, ref, ex.name, 'example', { files: await loadExample(ex), skipped: [] });
      if (ref.type === 'example') throw new Error('not-found');
      const stored = await loadProject(ref.id);
      if (!stored) throw new Error('not-found');
      const project = stored.models ? fromModels(stored) : await toWorker(id, ref, stored.name, stored.source, stored);
      void saveProject(stored); // moves it to the top of the recent list
      return project;
    })();
    p.catch(() => open.delete(id));
    open.set(id, p);
  }
  return p;
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.floor(Math.random() * 2 ** 32).toString(16);

/** A project from files the visitor brought; stored for next time, then loaded into the worker. */
export async function createProject(name: string, source: ProjectSource, c: Collected): Promise<Project> {
  const id = newId();
  const ref: ProjectRef = { type: 'local', id };
  const p = toWorker(id, ref, name, source, c);
  open.set(id, p);
  const project = await p;
  if (project.langs.length) await saveProject({ id, name, source, files: c.files, skipped: c.skipped });
  return project;
}

/** A project that only holds models (reopened diagrams): nothing to analyse, so no worker round trip. */
function fromModels(stored: StoredProject): Project {
  const models = stored.models ?? {};
  const langs = LANGS.filter((l) => Object.values(models).some((m) => m?.lang === l));
  return {
    id: stored.id,
    ref: { type: 'local', id: stored.id },
    name: stored.name,
    source: stored.source,
    files: [],
    skipped: [],
    langs,
    counts: {},
    unclaimed: [],
    models,
  };
}

/** Opens an Code2Diagram JSON file as a project of its own, with its edits saved for its diagram. */
export async function createDiagramProject(file: DiagramFile): Promise<Project> {
  const stored: StoredProject = {
    id: newId(),
    name: file.name,
    source: 'json',
    files: [],
    skipped: [],
    models: { [file.kind]: file.model },
  };
  const project = fromModels(stored);
  open.set(stored.id, Promise.resolve(project));
  await saveProject(stored);
  await saveEdits(stored.id, file.kind, file.edits);
  return project;
}

/** Analyzer options for the current filters and interface language. */
export function analyzeOptions(filters: Filters, locale: Locale) {
  return {
    showAccessors: filters.accessors,
    showDependencies: filters.dependencies,
    showExternal: filters.externals,
    locale,
  };
}

const models = new Map<string, Promise<DiagramModel>>();

/** The model of one diagram of a loaded project (cached per options). */
export function analyze(
  project: Project,
  kind: DiagramKind,
  filters: Filters = DEFAULT_FILTERS,
  locale: Locale = 'pt',
): Promise<DiagramModel> {
  const fixed = project.models?.[kind];
  if (fixed) return Promise.resolve(fixed);
  const opts = analyzeOptions(filters, locale);
  const key = `${project.id}|${kind}|${JSON.stringify(opts)}`;
  let m = models.get(key);
  if (!m) {
    const lang = kind.slice(0, kind.indexOf('.')) as Lang;
    m = ask({ type: 'analyze', project: project.id, lang, kind, opts });
    m.catch(() => models.delete(key));
    models.set(key, m);
  }
  return m;
}

const layouts = new Map<string, Promise<Layout[]>>();

/** Layout candidates from the worker, cached by `key` (the caller says what the model depends on). */
export function layoutsFor(key: string, model: DiagramModel, theme: ThemeId, locale: Locale): Promise<Layout[]> {
  const k = `${key}|${theme}|${locale}`;
  let l = layouts.get(k);
  if (!l) {
    l = model.nodes.length ? ask({ type: 'layout', model, theme, locale }) : Promise.resolve([]);
    l.catch(() => layouts.delete(k));
    if (layouts.size > 60) layouts.delete(layouts.keys().next().value!);
    layouts.set(k, l);
  }
  return l;
}
