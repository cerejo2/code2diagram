// The benchmark numbers published with the site (public/bench.json, made by `npm run bench`).
import type { Lang, PatternName } from '../model/types';

export interface Metric {
  tp: number;
  fp: number;
  fn: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
}
/** Roles, multiplicities, columns and counts are scored as right or wrong on the matched elements. */
export interface Hits {
  correct: number;
  total: number;
  accuracy: number | null;
}
/** Java design patterns, one entry per pattern with expected or found instances. */
export type PatternsBench = Partial<
  Record<PatternName, { score: Metric; privateInstances: number; publicInstances: number }>
>;
export type LangBench = {
  cases: number;
  publicCases: number;
  privateCases: number;
  patternsBy?: PatternsBench;
} & Record<string, Metric | Hits | number | PatternsBench | undefined>;

export interface Bench {
  generatedAt: string;
  languages: Partial<Record<Lang, LangBench>>;
}

let cached: Promise<Bench> | undefined;

export function loadBench(): Promise<Bench> {
  cached ??= fetch(`${import.meta.env.BASE_URL}bench.json`).then((res) => {
    if (!res.ok) throw new Error(String(res.status));
    return res.json() as Promise<Bench>;
  });
  cached.catch(() => (cached = undefined));
  return cached;
}
