// Hash routes, so every screen has a link that survives a reload on GitHub
// Pages (no server rewrites there).
//
//   #/                                   landing
//   #/app                                bring code
//   #/exemplo/java/festival              choose a diagram of an example
//   #/exemplo/java/festival/class[/vp]   editor (short kind, optional theme)
//   #/projeto/<id>                       choose, for code the visitor brought
//   #/projeto/<id>/java.class[/vp]       editor
//   #/precisao, #/sobre
//
// The Phase 2 links (#/java/festival/class/caderno) still open the example.
import { useSyncExternalStore } from 'react';
import { DIAGRAM_KINDS, LANGS } from '../model/kinds';
import type { DiagramKind, Lang } from '../model/types';
import type { ThemeId } from '../render/themes';
import type { ProjectRef } from './state/project';

export type Route =
  | { page: 'landing' }
  | { page: 'input' }
  | { page: 'accuracy' }
  | { page: 'about' }
  | { page: 'choose'; project: ProjectRef }
  | { page: 'editor'; project: ProjectRef; kind: DiagramKind; theme?: ThemeId };

const THEMES: readonly ThemeId[] = ['vp', 'ssms', 'drawio-dark', 'caderno'];

function kindOf(segment: string | undefined, lang?: Lang): DiagramKind | undefined {
  if (!segment) return undefined;
  const full = segment.includes('.') ? segment : lang ? `${lang}.${segment}` : segment;
  return DIAGRAM_KINDS.find((k) => k === full);
}

const themeOf = (s: string | undefined) => THEMES.find((t) => t === s);

export function parseRoute(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((p) => decodeURIComponent(p));
  const [head, ...rest] = parts;
  switch (head) {
    case undefined:
      return { page: 'landing' };
    case 'app':
      return { page: 'input' };
    case 'precisao':
    case 'accuracy':
      return { page: 'accuracy' };
    case 'sobre':
    case 'about':
      return { page: 'about' };
    case 'exemplo':
    case 'example': {
      const [lang, name, k, t] = rest;
      if (!LANGS.includes(lang as Lang) || !name) return { page: 'input' };
      const project: ProjectRef = { type: 'example', lang: lang as Lang, name };
      const kind = kindOf(k, lang as Lang);
      return kind ? { page: 'editor', project, kind, theme: themeOf(t) } : { page: 'choose', project };
    }
    case 'projeto':
    case 'project': {
      const [id, k, t] = rest;
      if (!id) return { page: 'input' };
      const project: ProjectRef = { type: 'local', id };
      const kind = kindOf(k);
      return kind ? { page: 'editor', project, kind, theme: themeOf(t) } : { page: 'choose', project };
    }
    default: {
      // Phase 2 deep links: #/<lang>/<name>/<kind>/<theme>
      if (LANGS.includes(head as Lang) && rest[0]) {
        const [name, k, t] = rest;
        const project: ProjectRef = { type: 'example', lang: head as Lang, name: name! };
        const kind = kindOf(k, head as Lang);
        return kind ? { page: 'editor', project, kind, theme: themeOf(t) } : { page: 'choose', project };
      }
      return { page: 'landing' };
    }
  }
}

function projectPath(p: ProjectRef): string {
  return p.type === 'example' ? `exemplo/${p.lang}/${p.name}` : `projeto/${encodeURIComponent(p.id)}`;
}

export function formatRoute(r: Route): string {
  switch (r.page) {
    case 'landing':
      return '#/';
    case 'input':
      return '#/app';
    case 'accuracy':
      return '#/precisao';
    case 'about':
      return '#/sobre';
    case 'choose':
      return `#/${projectPath(r.project)}`;
    case 'editor': {
      const k = r.project.type === 'example' ? r.kind.slice(r.kind.indexOf('.') + 1) : r.kind;
      return `#/${projectPath(r.project)}/${k}${r.theme ? `/${r.theme}` : ''}`;
    }
  }
}

const subscribe = (fn: () => void) => {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
};

export function useHash(): string {
  return useSyncExternalStore(
    subscribe,
    () => location.hash,
    () => '',
  );
}

export function navigate(r: Route, replace = false): void {
  const hash = formatRoute(r);
  if (location.hash === hash) return;
  if (replace) {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = hash;
}
