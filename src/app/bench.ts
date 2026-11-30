// The benchmark numbers published with the site (public/bench.json, made by `npm run bench`).
import type { Lang } from '../model/types';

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
export type LangBench = { cases: number; publicCases: number; privateCases: number } & Record<
  string,
  Metric | Hits | number
>;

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
