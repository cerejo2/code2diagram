// The hero's choreography (spec: design-system landing-spec §6). The set
// square sweeps the code; each element name lifts off its line and flies to
// its box in the real diagram, the box is stamped when the name lands, and
// the lines ink themselves in once both ends are on the paper.
import type { Scene } from '../../render/scene';
import { inkEdges, stampNodes } from '../motion';

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const FLIGHT = 720;

export interface HeroParts {
  /** Positioned ancestor of the flight layer. */
  root: HTMLElement;
  /** The code pane's scrolling body (contains [data-line] rows). */
  code: HTMLElement;
  square: HTMLElement;
  layer: HTMLElement;
  svg: SVGSVGElement;
}

interface Options {
  /** ms per code line for the sweep. */
  perLine: number;
  /** Names fly to their boxes (first draw); without, nodes and edges are left to the caller. */
  flights: boolean;
  delay: number;
}

function nameTarget(svg: SVGSVGElement, node: string, name: string): Element | null {
  const g = svg.querySelector(`[data-node="${CSS.escape(node)}"]`);
  if (!g) return null;
  const texts = [...g.querySelectorAll('.text text')];
  return texts.find((t) => t.textContent === name) ?? texts.find((t) => t.textContent?.includes(name)) ?? texts[0] ?? g;
}

/** Sweeps the square over the code; returns the animations and when each node's name lands. */
export function sweep(p: HeroParts, scene: Scene, o: Options): { anims: Animation[]; lands: Map<string, number> } {
  const anims: Animation[] = [];
  const lands = new Map<string, number>();
  const rows = [...p.code.querySelectorAll<HTMLElement>('[data-line]')];
  if (!rows.length) return { anims, lands };
  const top = rows[0]!.offsetTop;
  const bottom = rows[rows.length - 1]!.offsetTop + rows[rows.length - 1]!.offsetHeight;
  const duration = Math.min(2600, Math.max(1400, rows.length * o.perLine));
  const start = o.delay + 260;
  const at = (y: number) => start + ((y - top) / Math.max(1, bottom - top)) * duration;

  anims.push(
    p.square.animate(
      [
        { opacity: 0, transform: `translateY(${top - 40}px)` },
        { opacity: 1, transform: `translateY(${top}px)`, offset: 0.12 },
        { opacity: 0.45, transform: `translateY(${bottom}px)` },
      ],
      { duration: duration + 260, delay: o.delay, easing: 'linear', fill: 'both' },
    ),
  );

  const rootBox = p.root.getBoundingClientRect();
  const names = new Map(scene.nodes.map((n) => [n.id, n]));
  for (const row of rows) {
    const t = at(row.offsetTop + row.offsetHeight / 2);
    for (const tok of row.querySelectorAll<HTMLElement>('[data-tok]')) {
      anims.push(
        tok.animate([{ backgroundSize: '0% 2px' }, { backgroundSize: '100% 2px' }], {
          duration: 220,
          delay: t,
          easing: EASE,
          fill: 'backwards',
        }),
      );
      const node = tok.dataset.node;
      if (!o.flights || tok.dataset.tok !== 'main' || !node || lands.has(node)) continue;
      const target = nameTarget(p.svg, node, tok.dataset.name ?? '');
      if (!target) continue;
      const from = tok.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      const fly = document.createElement('span');
      fly.className = 'flight';
      fly.setAttribute('aria-hidden', 'true'); // a moving copy of a token that stays in the code
      fly.textContent = tok.dataset.name ?? tok.textContent;
      fly.style.left = `${from.left - rootBox.left}px`;
      fly.style.top = `${from.top - rootBox.top}px`;
      p.layer.append(fly);
      const s = Math.max(0.4, Math.min(1.6, to.height / Math.max(1, from.height)));
      const dx = to.left - from.left;
      const dy = to.top - from.top;
      const a = fly.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 0 },
          { transform: 'translate(0, -6px) scale(1.04)', opacity: 1, offset: 0.12 },
          {
            transform: `translate(${dx * 0.46}px, ${dy * 0.46 - 36}px) scale(${(1 + s) / 2})`,
            opacity: 1,
            offset: 0.5,
          },
          { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 1, offset: 0.82 },
          { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0 },
        ],
        { duration: FLIGHT, delay: t, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'both' },
      );
      const drop = () => fly.remove();
      a.addEventListener('finish', drop);
      a.addEventListener('cancel', drop);
      anims.push(a);
      lands.set(node, t + FLIGHT * 0.78);
    }
  }
  // Elements whose name is not in the excerpt appear when the sweep ends.
  let k = 0;
  for (const id of names.keys()) if (!lands.has(id)) lands.set(id, start + duration + 80 * k++);
  return { anims, lands };
}

/** First draw: sweep, flights, stamps, ink. */
export function playHero(p: HeroParts, scene: Scene, delay: number): Animation[] {
  const { anims, lands } = sweep(p, scene, { perLine: 95, flights: true, delay });
  return [...anims, ...stampNodes(p.svg, lands), ...inkEdges(p.svg, scene, lands)];
}

/**
 * Chip change: each new node grows out of the old node with the same reading
 * order (screen rects captured before the switch); the rest fade in; the
 * lines ink again and the square re-reads the new code.
 */
export function playMorph(p: HeroParts, scene: Scene, before: readonly DOMRect[]): Animation[] {
  const anims: Animation[] = [];
  const order = [...scene.nodes].sort((a, b) => a.rank - b.rank || a.box.x - b.box.x);
  const k = p.svg.getScreenCTM()?.a ?? 1;
  const delays = new Map<string, number>();
  order.forEach((n, i) => {
    const g = p.svg.querySelector<SVGGElement>(`[data-node="${CSS.escape(n.id)}"]`);
    if (!g) return;
    const old = before[i];
    delays.set(n.id, 0);
    if (!old) {
      anims.push(g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 160, fill: 'backwards' }));
      return;
    }
    const now = g.getBoundingClientRect();
    const dx = (old.left + old.width / 2 - (now.left + now.width / 2)) / k;
    const dy = (old.top + old.height / 2 - (now.top + now.height / 2)) / k;
    const sx = Math.max(0.2, old.width / Math.max(1, now.width));
    const sy = Math.max(0.2, old.height / Math.max(1, now.height));
    anims.push(
      g.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.6 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 420, easing: EASE, fill: 'backwards' },
      ),
    );
    const text = g.querySelector('.text');
    if (text)
      anims.push(text.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 260, fill: 'backwards' }));
  });
  const settled = new Map([...delays.keys()].map((id) => [id, 120]));
  anims.push(...inkEdges(p.svg, scene, settled));
  anims.push(...sweep(p, scene, { perLine: 45, flights: false, delay: 0 }).anims);
  return anims;
}

/** Screen rects of the current nodes, in reading order, for the next morph. */
export function captureBoxes(svg: SVGSVGElement | null, scene: Scene | undefined): DOMRect[] {
  if (!svg || !scene) return [];
  const order = [...scene.nodes].sort((a, b) => a.rank - b.rank || a.box.x - b.box.x);
  return order
    .map((n) => svg.querySelector(`[data-node="${CSS.escape(n.id)}"]`)?.getBoundingClientRect())
    .filter((r): r is DOMRect => !!r);
}
