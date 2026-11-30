import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface AsyncState<T> {
  /** The latest value; while a new key loads, the previous key's value (so screens do not flash). */
  value?: T;
  error?: Error;
  loading: boolean;
  /** The key `value` belongs to. */
  doneKey?: string;
}

/** Runs `run` whenever `key` changes (null: wait, keeping the last value). Results of stale keys are dropped. */
export function useAsync<T>(key: string | null, run: () => Promise<T>): AsyncState<T> {
  const [done, setDone] = useState<{ key: string; value?: T; error?: Error }>();
  // `run` is a fresh closure every render; the key says when it must run again.
  const latest = useRef(run);
  useLayoutEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    if (key === null) return;
    let live = true;
    latest.current().then(
      (value) => live && setDone({ key, value }),
      (e: unknown) => live && setDone({ key, error: e instanceof Error ? e : new Error(String(e)) }),
    );
    return () => {
      live = false;
    };
  }, [key]);
  if (key === null) return { loading: false, value: done?.value, doneKey: done?.key };
  if (done?.key !== key) return { loading: true, value: done?.value, doneKey: done?.key };
  return { loading: false, value: done.value, error: done.error, doneKey: key };
}
