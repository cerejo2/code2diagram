// Interface strings in Portuguese and English. The locale comes from the
// visitor's choice, else the browser, and also drives the generated diagram
// labels (flowchart questions, "sim"/"não", hover sentences).
import { createStore, useStore } from '../app/state/store';
import { en } from './en';
import { pt, type Dict } from './pt';

export type Locale = 'pt' | 'en';
const dicts: Record<Locale, Dict> = { pt, en };

function initial(): Locale {
  try {
    const saved = localStorage.getItem('code2diagram.locale');
    if (saved === 'pt' || saved === 'en') return saved;
  } catch {
    /* storage blocked */
  }
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export const localeStore = createStore<Locale>(initial());

export function setLocale(l: Locale): void {
  localeStore.set(l);
  document.documentElement.lang = l === 'pt' ? 'pt-PT' : 'en';
  try {
    localStorage.setItem('code2diagram.locale', l);
  } catch {
    /* storage blocked */
  }
}

export type Key = keyof Dict;

/** `{name}` placeholders are replaced from `vars`; "one|many" picks a form by `vars.n`. */
export function translate(locale: Locale, key: Key, vars?: Record<string, string | number>): string {
  let s: string = dicts[locale][key] ?? pt[key];
  if (s.includes('|') && vars && 'n' in vars) s = s.split('|')[vars.n === 1 ? 0 : 1]!;
  return vars ? s.replace(/\{(\w+)\}/g, (m: string, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

export function useLocale(): Locale {
  return useStore(localeStore, (l) => l);
}

export function useT(): (key: Key, vars?: Record<string, string | number>) => string {
  const locale = useLocale();
  return (key, vars) => translate(locale, key, vars);
}

const percentFormats = new Map<Locale, Intl.NumberFormat>();

/** 0.923 → "92,3%" in Portuguese, "92.3%" in English; null or NaN → "—". */
export function formatPercent(v: number | null | undefined, locale: Locale): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  let f = percentFormats.get(locale);
  if (!f) {
    f = new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    percentFormats.set(locale, f);
  }
  return f.format(v);
}
