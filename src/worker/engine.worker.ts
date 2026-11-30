// The engine worker: parsing (tree-sitter WASM), analysis and layout (ELK)
// run here, so the interface never freezes on a large project. Files are sent
// once per project ("load") and analysed many times.
import '../analyzers/shared/tree-sitter-browser';
import { analyzerFor, groupByLang } from '../analyzers';
import { layoutCandidates } from '../layout/candidates';
import { startElk } from '../layout/elk';
import type { Lang, SourceFile } from '../model/types';
import { prepareLayout } from '../render';
import type { Envelope, Loaded, Reply, Request } from './protocol';

const projects = new Map<string, Map<Lang, SourceFile[]>>();

async function handle(req: Request): Promise<unknown> {
  switch (req.type) {
    case 'load': {
      // Each analyzer only sees the files of its language (a mixed repository
      // has Java next to SQL and shell scripts).
      const groups = groupByLang(req.files);
      projects.set(req.project, groups);
      const claimed = new Set([...groups.values()].flat());
      const loaded: Loaded = {
        files: req.files.length,
        langs: Object.fromEntries([...groups].map(([l, fs]) => [l, fs.length])),
        unclaimed: req.files.filter((f) => !claimed.has(f)).map((f) => f.path),
      };
      return loaded;
    }
    case 'analyze': {
      const groups = projects.get(req.project);
      if (!groups) throw new Error(`project ${req.project} was not loaded`);
      return analyzerFor(req.lang).analyze(groups.get(req.lang) ?? [], req.kind, req.opts);
    }
    case 'layout': {
      const prepared = prepareLayout(req.model, req.theme, req.locale);
      return req.model.nodes.length ? layoutCandidates(prepared.input) : [];
    }
  }
}

// The DOM lib types `self` as a Window; in a worker it is a DedicatedWorkerGlobalScope.
const scope = self as unknown as {
  onmessage: ((ev: MessageEvent<Envelope>) => void) | null;
  postMessage(message: Reply): void;
};

// Before our handler: creating the engine replaces self.onmessage (see startElk).
startElk();

scope.onmessage = async (ev) => {
  const { id, req } = ev.data;
  let reply: Reply;
  try {
    reply = { id, ok: true, value: await handle(req) };
  } catch (e) {
    reply = { id, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  scope.postMessage(reply);
};
