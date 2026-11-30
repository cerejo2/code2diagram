// The app's side of the engine worker: one worker, promise per request.
import type { Envelope, Reply, Request, Result } from './protocol';

let worker: Worker | undefined;
let next = 1;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

function engine(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (ev: MessageEvent<Reply>) => {
    const p = pending.get(ev.data.id);
    if (!p) return;
    pending.delete(ev.data.id);
    if (ev.data.ok) p.resolve(ev.data.value);
    else p.reject(new Error(ev.data.error));
  };
  worker.onerror = (ev) => {
    for (const p of pending.values()) p.reject(new Error(ev.message || 'engine worker failed'));
    pending.clear();
  };
  return worker;
}

export function ask<R extends Request>(req: R): Promise<Result<R>> {
  const id = next++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    engine().postMessage({ id, req } satisfies Envelope);
  });
}
