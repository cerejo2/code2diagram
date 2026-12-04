// Turns what the visitor gives us (a dropped folder, a picked folder, a zip,
// pasted code, a GitHub URL) into source files. Everything stays in the
// browser. Folders and files nobody wants in a diagram are skipped, with the
// reason kept for the diagnostics panel.
import type { Unzipped } from 'fflate';
import type { Lang, SourceFile } from '../model/types';
import { decodeText } from './decode';

export type SkipReason = 'ignored' | 'binary' | 'too-large' | 'limit' | 'unreadable';
export interface Skipped {
  path: string;
  reason: SkipReason;
}
export interface Collected {
  files: SourceFile[];
  skipped: Skipped[];
}

export const LIMITS = { files: 2000, fileBytes: 2 * 1024 * 1024, totalBytes: 20 * 1024 * 1024 };
/** GitHub without a token: one or two API calls, then raw files; kept small on purpose. */
export const GITHUB_LIMITS = { files: 500, totalBytes: 5 * 1024 * 1024 };

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'build',
  'dist',
  'target',
  'out',
  '.idea',
  '.vscode',
  '__MACOSX',
]);
const BINARY_EXT =
  /\.(png|jpe?g|gif|bmp|ico|webp|svg|pdf|zip|gz|tar|7z|rar|jar|class|o|obj|a|so|dll|exe|bin|mp3|mp4|mov|wav|woff2?|ttf|otf|docx?|xlsx?|pptx?|db|sqlite)$/i;

export function ignoredPath(path: string): boolean {
  return path.split('/').some((part) => IGNORED_DIRS.has(part));
}

/** Files that could hold Java, C, Bash or SQL: by extension, or no extension at all (scripts like `vp`). */
export function maybeSource(path: string): boolean {
  const name = path.split('/').pop() ?? path;
  return /\.(java|c|h|sh|bash|sql)$/i.test(name) || !name.includes('.');
}

class Collector {
  files: SourceFile[] = [];
  skipped: Skipped[] = [];
  total = 0;
  limits: { files: number; totalBytes: number };
  constructor(limits: { files: number; totalBytes: number } = LIMITS) {
    this.limits = limits;
  }
  add(path: string, bytes: Uint8Array): void {
    if (ignoredPath(path)) return void this.skipped.push({ path, reason: 'ignored' });
    if (BINARY_EXT.test(path)) return void this.skipped.push({ path, reason: 'binary' });
    if (bytes.length > LIMITS.fileBytes) return void this.skipped.push({ path, reason: 'too-large' });
    if (this.files.length >= this.limits.files || this.total + bytes.length > this.limits.totalBytes) {
      return void this.skipped.push({ path, reason: 'limit' });
    }
    const content = decodeText(bytes);
    if (content === undefined) return void this.skipped.push({ path, reason: 'binary' });
    this.total += bytes.length;
    this.files.push({ path, content });
  }
  merge(other: Collected): void {
    this.files.push(...other.files);
    this.skipped.push(...other.skipped);
  }
  done(): Collected {
    this.files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { files: this.files, skipped: this.skipped };
  }
}

const bytesOf = async (f: Blob) => new Uint8Array(await f.arrayBuffer());

/** Drops the common top folder so paths read `src/Main.java`, not `project/src/Main.java`. */
function stripCommonRoot(paths: readonly string[]): (p: string) => string {
  const first = paths[0]?.split('/')[0];
  if (!first || paths.length < 2 || !paths.every((p) => p.startsWith(`${first}/`))) return (p) => p;
  return (p) => p.slice(first.length + 1);
}

/** `<input type="file" webkitdirectory>` or a multi-file pick. */
export async function fromFileList(list: ArrayLike<File>): Promise<Collected> {
  const files = Array.from(list);
  const paths = files.map((f) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
  const strip = stripCommonRoot(paths);
  const c = new Collector();
  for (const [i, f] of files.entries()) {
    const path = strip(paths[i]!);
    if (ignoredPath(path)) c.skipped.push({ path, reason: 'ignored' });
    else if (f.name.toLowerCase().endsWith('.zip')) c.merge(await fromZip(f));
    else c.add(path, await bytesOf(f));
  }
  return c.done();
}

async function walk(entry: FileSystemEntry, out: { path: string; file: File }[], skipped: Skipped[]): Promise<void> {
  const path = entry.fullPath.replace(/^\//, '');
  if (entry.isFile) {
    try {
      out.push({ path, file: await new Promise<File>((ok, err) => (entry as FileSystemFileEntry).file(ok, err)) });
    } catch {
      skipped.push({ path, reason: 'unreadable' });
    }
    return;
  }
  if (!entry.isDirectory) return;
  if (ignoredPath(path)) return void skipped.push({ path, reason: 'ignored' });
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  // readEntries returns at most 100 entries per call: keep reading until it returns none.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((ok, err) => reader.readEntries(ok, err)).catch(
      () => [] as FileSystemEntry[],
    );
    if (!batch.length) break;
    for (const e of batch) await walk(e, out, skipped);
  }
}

/** Drag and drop of folders, files and zips (recursive). */
export async function fromDataTransfer(items: DataTransferItemList): Promise<Collected> {
  const entries = Array.from(items)
    .map((it) => it.webkitGetAsEntry())
    .filter((e): e is FileSystemEntry => !!e);
  const found: { path: string; file: File }[] = [];
  const skipped: Skipped[] = [];
  for (const e of entries) await walk(e, found, skipped);
  const strip = stripCommonRoot(found.map((f) => f.path));
  const c = new Collector();
  c.skipped.push(...skipped);
  for (const f of found) {
    if (f.file.name.toLowerCase().endsWith('.zip')) c.merge(await fromZip(f.file));
    else c.add(strip(f.path), await bytesOf(f.file));
  }
  return c.done();
}

export async function fromZip(zip: Blob | Uint8Array): Promise<Collected> {
  const data = zip instanceof Uint8Array ? zip : await bytesOf(zip);
  // fflate is only needed for zips, so it stays out of the initial bundle.
  const { unzip } = await import('fflate');
  const entries = await new Promise<Unzipped>((ok, err) =>
    unzip(data, { filter: (f) => !f.name.endsWith('/') && !ignoredPath(f.name) }, (e, out) => (e ? err(e) : ok(out))),
  );
  const paths = Object.keys(entries);
  const strip = stripCommonRoot(paths);
  const c = new Collector();
  for (const p of paths) c.add(strip(p), entries[p]!);
  return c.done();
}

const PASTE_NAMES: Record<Lang, string> = { java: 'Main.java', c: 'main.c', bash: 'script.sh', sql: 'schema.sql' };

/** Pasted code; a Java paste is named after its first type so the diagram reads well. */
export function fromPaste(text: string, lang: Lang): Collected {
  let name = PASTE_NAMES[lang];
  if (lang === 'java') {
    const m = /\b(?:class|interface|enum|record)\s+(\w+)/.exec(text);
    if (m) name = `${m[1]}.java`;
  }
  return { files: [{ path: name, content: text }], skipped: [] };
}

export interface GitHubTarget {
  owner: string;
  repo: string;
  ref?: string;
  dir?: string;
}

const GITHUB_URL =
  /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([^/]+)(?:\/(.+?))?)?\/?$/;

/** https://github.com/owner/repo[/tree/ref[/dir...]] */
export function parseGitHubUrl(url: string): GitHubTarget | undefined {
  const m = GITHUB_URL.exec(url.trim());
  if (!m) return undefined;
  return { owner: m[1]!, repo: m[2]!, ref: m[3], dir: m[4]?.replace(/\/$/, '') };
}

export type GitHubErrorCode = 'not-found' | 'rate-limit' | 'network' | 'too-big';

export class GitHubError extends Error {
  readonly code: GitHubErrorCode;
  constructor(code: GitHubErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/**
 * Lists the tree with one API call (git/trees?recursive=1) and reads the files
 * from raw.githubusercontent.com, which is not counted against the API limit.
 * Without a token the API allows 60 calls an hour per address, so the default
 * branch is asked for only when the URL has none.
 */
export async function fromGitHub(
  t: GitHubTarget,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Collected & { ref: string }> {
  const api = `https://api.github.com/repos/${t.owner}/${t.repo}`;
  const json = async (url: string) => {
    let res: Response;
    try {
      res = await fetch(url, { signal, headers: { Accept: 'application/vnd.github+json' } });
    } catch {
      throw new GitHubError('network', url);
    }
    if (res.status === 404) throw new GitHubError('not-found', url);
    if (res.status === 403 || res.status === 429) throw new GitHubError('rate-limit', url);
    if (!res.ok) throw new GitHubError('network', `${res.status} ${url}`);
    return (await res.json()) as Record<string, unknown>;
  };
  const ref = t.ref ?? String((await json(api)).default_branch ?? 'main');
  const tree = (await json(`${api}/git/trees/${encodeURIComponent(ref)}?recursive=1`)) as {
    tree?: { path: string; type: string; size?: number }[];
  };
  const prefix = t.dir ? `${t.dir}/` : '';
  const blobs = (tree.tree ?? []).filter(
    (b) =>
      b.type === 'blob' &&
      b.path.startsWith(prefix) &&
      !ignoredPath(b.path) &&
      maybeSource(b.path) &&
      (b.size ?? 0) <= LIMITS.fileBytes,
  );
  const c = new Collector(GITHUB_LIMITS);
  let total = 0;
  const wanted = blobs.filter((b, i) => {
    total += b.size ?? 0;
    const ok = i < GITHUB_LIMITS.files && total <= GITHUB_LIMITS.totalBytes;
    if (!ok) c.skipped.push({ path: b.path, reason: 'limit' });
    return ok;
  });
  if (!wanted.length && blobs.length) throw new GitHubError('too-big', `${blobs.length} files`);
  let done = 0;
  const queue = [...wanted];
  const fetchOne = async () => {
    for (let b = queue.shift(); b; b = queue.shift()) {
      const path = b.path.split('/').map(encodeURIComponent).join('/');
      const raw = `https://raw.githubusercontent.com/${t.owner}/${t.repo}/${encodeURIComponent(ref)}/${path}`;
      try {
        const res = await fetch(raw, { signal });
        if (res.ok) c.add(b.path.slice(prefix.length), new Uint8Array(await res.arrayBuffer()));
        else c.skipped.push({ path: b.path, reason: 'unreadable' });
      } catch {
        if (signal?.aborted) throw new GitHubError('network', 'aborted');
        c.skipped.push({ path: b.path, reason: 'unreadable' });
      }
      onProgress?.(++done, wanted.length);
    }
  };
  await Promise.all(Array.from({ length: 8 }, fetchOne));
  return { ...c.done(), ref };
}
