// What survives a reload, kept only in this browser (IndexedDB): the files of
// projects the visitor opened, a short list of recent ones, and the edits made
// to each diagram. Examples are not stored: they ship with the app.
import { createStore as idbStore, del, get, set, type UseStore } from 'idb-keyval';
import type { Skipped } from '../../io/collect';
import type { DiagramKind, DiagramModel, SourceFile } from '../../model/types';
import type { Edits } from './edits';

export type ProjectSource = 'example' | 'folder' | 'zip' | 'files' | 'paste' | 'github' | 'json';

export interface RecentProject {
  id: string;
  name: string;
  source: ProjectSource;
  files: number;
  openedAt: number;
}

export interface StoredProject {
  id: string;
  name: string;
  source: ProjectSource;
  files: SourceFile[];
  skipped: Skipped[];
  /** A diagram reopened from an Code2Diagram JSON file: its model, without the code. */
  models?: Partial<Record<DiagramKind, DiagramModel>>;
}

let stores: { projects: UseStore; meta: UseStore } | null | undefined;

/** Null where IndexedDB is unavailable (private windows in some browsers): the app still works, without memory. */
function db() {
  if (stores !== undefined) return stores;
  try {
    stores =
      typeof indexedDB === 'undefined'
        ? null
        : { projects: idbStore('code2diagram-projects', 'projects'), meta: idbStore('code2diagram-meta', 'meta') };
  } catch {
    stores = null;
  }
  return stores;
}

async function safe<T>(fallback: T, run: (s: NonNullable<typeof stores>) => Promise<T>): Promise<T> {
  const s = db();
  if (!s) return fallback;
  try {
    return await run(s);
  } catch {
    return fallback;
  }
}

const RECENT = 'recent';
const MAX_RECENT = 6;

export const loadRecent = () =>
  safe<RecentProject[]>([], async (s) => (await get<RecentProject[]>(RECENT, s.meta)) ?? []);

export async function saveProject(p: StoredProject): Promise<void> {
  await safe(undefined, async (s) => {
    await set(p.id, p, s.projects);
    const recent = ((await get<RecentProject[]>(RECENT, s.meta)) ?? []).filter((r) => r.id !== p.id);
    const entry: RecentProject = {
      id: p.id,
      name: p.name,
      source: p.source,
      files: p.files.length,
      openedAt: Date.now(),
    };
    const kept = [entry, ...recent];
    // Files of projects that fall off the list are deleted with them.
    for (const old of kept.slice(MAX_RECENT)) await del(old.id, s.projects);
    await set(RECENT, kept.slice(0, MAX_RECENT), s.meta);
  });
}

export const loadProject = (id: string) =>
  safe<StoredProject | undefined>(undefined, (s) => get<StoredProject>(id, s.projects));

export async function forgetProject(id: string): Promise<void> {
  await safe(undefined, async (s) => {
    await del(id, s.projects);
    const recent = ((await get<RecentProject[]>(RECENT, s.meta)) ?? []).filter((r) => r.id !== id);
    await set(RECENT, recent, s.meta);
  });
}

const editsKey = (project: string, kind: DiagramKind) => `edits|${project}|${kind}`;

export const loadEdits = (project: string, kind: DiagramKind) =>
  safe<Edits | undefined>(undefined, (s) => get<Edits>(editsKey(project, kind), s.meta));

export const saveEdits = (project: string, kind: DiagramKind, edits: Edits) =>
  safe(undefined, (s) => set(editsKey(project, kind), edits, s.meta));
