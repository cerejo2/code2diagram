// The code shown in the hero: the declaration lines of the drawn elements
// (from each node's file:line) and of their fields, in reading order, with
// "⋯" where lines are skipped. Element names are marked so they can fly to
// their boxes; field names are marked so the set square can light them.
import type { DiagramModel, Lang, SourceFile } from '../../model/types';
import type { Scene } from '../../render/scene';

export interface Token {
  from: number;
  to: number;
  node: string;
  /** The element's own name (it flies); otherwise a member name (it only lights up). */
  main: boolean;
}

export type Line =
  | { kind: 'file'; text: string }
  | { kind: 'gap'; text: string }
  | { kind: 'code'; no: number; text: string; tokens: Token[] };

const COMMENT: Record<Lang, string> = { java: '//', c: '//', bash: '#', sql: '--' };

const word = (name: string) => new RegExp(`(?<![\\w$])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`);

function find(text: string, name: string): { from: number; to: number } | undefined {
  for (const n of [name, name.split(/[./]/).pop()!]) {
    const m = word(n).exec(text);
    if (m) return { from: m.index, to: m.index + n.length };
  }
  return undefined;
}

interface Wanted {
  node: string;
  name: string;
  main: boolean;
  order: number;
}

export function buildExcerpt(model: DiagramModel, scene: Scene, files: readonly SourceFile[], max = 22): Line[] {
  const order = [...scene.nodes].sort((a, b) => a.rank - b.rank || a.box.x - b.box.x).map((n) => n.id);
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const wanted = new Map<string, Map<number, Wanted[]>>(); // file → line → names
  const add = (file: string, line: number, w: Wanted) => {
    const f = wanted.get(file) ?? new Map<number, Wanted[]>();
    f.set(line, [...(f.get(line) ?? []), w]);
    wanted.set(file, f);
  };
  order.forEach((id, i) => {
    const n = byId.get(id);
    const ref = n?.ref ?? n?.evidence?.find((e) => e.ref)?.ref;
    if (!n || !ref) return;
    add(ref.file, ref.line, { node: id, name: n.name, main: true, order: i * 100 });
    n.attributes?.forEach((m, k) => {
      if (m.ref?.file === ref.file)
        add(ref.file, m.ref.line, { node: id, name: m.name, main: false, order: i * 100 + k + 1 });
    });
  });

  const fileOf = new Map(files.map((f) => [f.path, f.content.split(/\r?\n/)]));
  const render = (limit: number): Line[] => {
    const out: Line[] = [];
    for (const [file, lines] of wanted) {
      const src = fileOf.get(file) ?? [...fileOf].find(([p]) => p.endsWith(file))?.[1];
      if (!src) continue;
      const keep = [...lines].filter(([, ws]) => ws.some((w) => w.main || w.order < limit)).sort((a, b) => a[0] - b[0]);
      if (!keep.length) continue;
      const indent = Math.min(...keep.map(([no]) => /^\s*/.exec(src[no - 1] ?? '')![0].length));
      out.push({ kind: 'file', text: `${COMMENT[model.lang]} ${file}` });
      let last = 0;
      for (const [no, ws] of keep) {
        if (last && no > last + 1) out.push({ kind: 'gap', text: '⋯' });
        const text = (src[no - 1] ?? '').slice(indent).trimEnd();
        const tokens: Token[] = [];
        for (const w of ws) {
          const at = find(text, w.name);
          if (at) tokens.push({ ...at, node: w.node, main: w.main });
          else if (w.main) tokens.push({ from: 0, to: text.length, node: w.node, main: true });
        }
        out.push({ kind: 'code', no, text, tokens: tokens.sort((a, b) => a.from - b.from) });
        last = no;
      }
    }
    return out;
  };

  // As many member lines as fit, earlier elements first.
  let limit = Infinity;
  let lines = render(limit);
  const orders = [...wanted.values()].flatMap((m) =>
    [...m.values()]
      .flat()
      .filter((w) => !w.main)
      .map((w) => w.order),
  );
  orders.sort((a, b) => b - a);
  for (const o of orders) {
    if (lines.length <= max) break;
    limit = o;
    lines = render(limit);
  }
  return lines;
}
