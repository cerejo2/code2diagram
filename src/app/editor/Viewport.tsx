// The editor's drawing area: pan (drag the paper, wheel, arrow keys), zoom
// (ctrl+wheel or pinch on a trackpad, + and −, buttons), fit, a minimap on
// large diagrams, and node dragging with snapping. Works with a mouse, a pen,
// a touch screen and the keyboard.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useT } from '../../i18n';
import type { Rect } from '../../layout/types';
import type { Scene } from '../../render/scene';
import { Canvas, type Arrival, type Focus } from '../Canvas';
import { Fit, Minus, Plus } from '../ui/icons';
import { GRID, snapBox, type Guide } from './guides';

interface Camera {
  x: number;
  y: number;
  k: number;
}

const MIN_K = 0.15;
const MAX_K = 4;
const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k));

function fitCamera(scene: Scene, w: number, h: number): Camera {
  const k = clampK(Math.min((w - 48) / scene.width, (h - 48) / scene.height, 1.25));
  return { k, x: scene.width / 2 - w / (2 * k), y: scene.height / 2 - h / (2 * k) };
}

interface Props {
  scene: Scene;
  arrival: Arrival;
  focus: Focus;
  selected: Focus;
  title: string;
  /** Changing it fits the drawing to the screen again (new diagram, reset). */
  fitToken: string;
  onFocus(f: Focus): void;
  onPick(f: Focus): void;
  onDrag(id: string, x: number, y: number): void;
  onDrop(id: string, x: number, y: number): void;
  onNudge(id: string, dx: number, dy: number): void;
  /** Delete or Backspace on a focused element (hides it; deletes a note). */
  onRemove(id: string): void;
}

export function Viewport({ scene, arrival, focus, selected, title, fitToken, ...on }: Props) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // null = fitted to the screen (follows the drawing and the window until the user moves the view).
  const [camera, setCamera] = useState<{ token: string; cam: Camera } | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const cam: Camera =
    camera && camera.token === fitToken ? camera.cam : size.w ? fitCamera(scene, size.w, size.h) : { x: 0, y: 0, k: 1 };
  const latest = useRef({ cam, size, scene });
  useLayoutEffect(() => {
    latest.current = { cam, size, scene };
  });
  const setCam = (c: Camera) => setCamera({ token: fitToken, cam: c });
  const setCamRef = useRef(setCam);
  useLayoutEffect(() => {
    setCamRef.current = setCam;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    // Wheel listeners must be non-passive to keep the page from scrolling.
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const { cam: c } = latest.current;
      const r = el.getBoundingClientRect();
      if (ev.ctrlKey || ev.metaKey) {
        const k = clampK(c.k * Math.exp(-ev.deltaY * 0.0022));
        const px = ev.clientX - r.left;
        const py = ev.clientY - r.top;
        const dx = c.x + px / c.k;
        const dy = c.y + py / c.k;
        setCamRef.current({ k, x: dx - px / k, y: dy - py / k });
      } else setCamRef.current({ ...c, x: c.x + ev.deltaX / c.k, y: c.y + ev.deltaY / c.k });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  const zoomBy = (f: number) => {
    const k = clampK(cam.k * f);
    const cx = cam.x + size.w / (2 * cam.k);
    const cy = cam.y + size.h / (2 * cam.k);
    setCam({ k, x: cx - size.w / (2 * k), y: cy - size.h / (2 * k) });
  };
  const fit = () => setCamera(null);

  const toDiagram = (clientX: number, clientY: number) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  // Panning by dragging the paper. A drag that moved swallows the click that follows.
  const moved = useRef(false);
  const onPointerDown = (ev: PointerEvent<HTMLDivElement>) => {
    if (ev.button !== 0 || (ev.target as Element).closest('[data-node], .zoom, .minimap')) return;
    moved.current = false;
    const start = { x: ev.clientX, y: ev.clientY, cam };
    setCam(cam);
    const el = ev.currentTarget;
    const pointer = ev.pointerId;
    // No pointer capture until it really moves: capturing at once would send
    // the click that follows to the viewport instead of the edge under it.
    const move = (e: globalThis.PointerEvent) => {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!moved.current && Math.hypot(dx, dy) < 4) return;
      if (!moved.current) el.setPointerCapture(pointer);
      moved.current = true;
      setCam({ ...start.cam, x: start.cam.x - dx / start.cam.k, y: start.cam.y - dy / start.cam.k });
    };
    const up = (e: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (!moved.current && !(e.target as Element | null)?.closest?.('[data-edge]')) on.onPick(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const onNodePointerDown = (id: string, ev: PointerEvent<SVGGElement>) => {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    const node = scene.nodes.find((n) => n.id === id);
    if (!node) return;
    // The view stays where it is while the drawing changes under the pointer.
    setCam(cam);
    const start = toDiagram(ev.clientX, ev.clientY);
    const others: Rect[] = scene.nodes.filter((n) => n.id !== id).map((n) => n.box);
    const target = ev.currentTarget;
    target.setPointerCapture(ev.pointerId);
    let dragged = false;
    let last = { x: node.box.x, y: node.box.y };
    const move = (e: globalThis.PointerEvent) => {
      const p = toDiagram(e.clientX, e.clientY);
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      if (!dragged && Math.hypot(dx, dy) * cam.k < 4) return;
      dragged = true;
      const s = snapBox({ ...node.box, x: node.box.x + dx, y: node.box.y + dy }, others);
      last = { x: s.x, y: s.y };
      setGuides(s.guides);
      on.onDrag(id, s.x, s.y);
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      setGuides([]);
      if (dragged) on.onDrop(id, last.x, last.y);
      else on.onPick({ type: 'node', id });
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  const onNodeKeyDown = (id: string, ev: KeyboardEvent<SVGGElement>) => {
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault();
      ev.stopPropagation();
      on.onRemove(id);
      box.current?.focus();
      return;
    }
    const step = ev.shiftKey ? GRID * 4 : GRID;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
    if (!d) return;
    ev.preventDefault();
    ev.stopPropagation();
    on.onNudge(id, d[0]!, d[1]!);
  };

  const onKeyDown = (ev: KeyboardEvent<HTMLDivElement>) => {
    const pan = 48 / cam.k;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => setCam({ ...cam, x: cam.x - pan }),
      ArrowRight: () => setCam({ ...cam, x: cam.x + pan }),
      ArrowUp: () => setCam({ ...cam, y: cam.y - pan }),
      ArrowDown: () => setCam({ ...cam, y: cam.y + pan }),
      '+': () => zoomBy(1.25),
      '=': () => zoomBy(1.25),
      '-': () => zoomBy(0.8),
      '0': fit,
    };
    const run = keys[ev.key];
    if (!run || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.preventDefault();
    run();
  };

  const viewBox = `${cam.x} ${cam.y} ${size.w / cam.k || scene.width} ${size.h / cam.k || scene.height}`;
  const big = scene.nodes.length > 12 && (scene.width * cam.k > size.w * 1.1 || scene.height * cam.k > size.h * 1.1);

  return (
    <div
      ref={box}
      className="viewport"
      tabIndex={0}
      role="region"
      aria-label={t('editor.canvas', { title })}
      onPointerDown={onPointerDown}
      onClickCapture={(e) => {
        if (moved.current) {
          e.stopPropagation();
          moved.current = false;
        }
      }}
      onKeyDown={onKeyDown}
    >
      {size.w > 0 && (
        <Canvas
          scene={scene}
          arrival={arrival}
          focus={focus}
          selected={selected}
          title={title}
          viewBox={viewBox}
          svgRef={(el) => {
            svg.current = el;
          }}
          onFocus={on.onFocus}
          onPick={on.onPick}
          onNodePointerDown={onNodePointerDown}
          onNodeKeyDown={onNodeKeyDown}
        >
          <g className="guides" aria-hidden="true">
            {guides.map((g, i) => (
              <line key={i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        </Canvas>
      )}

      {big && (
        <Minimap
          scene={scene}
          view={{ x: cam.x, y: cam.y, width: size.w / cam.k, height: size.h / cam.k }}
          onCenter={(x, y) => setCam({ ...cam, x: x - size.w / (2 * cam.k), y: y - size.h / (2 * cam.k) })}
        />
      )}

      <div className="zoom" role="group" aria-label="Zoom">
        <button type="button" className="icon sm" aria-label={t('editor.zoomOut')} onClick={() => zoomBy(0.8)}>
          <Minus size={18} />
        </button>
        <span className="zoom-k" aria-live="polite">
          {Math.round(cam.k * 100)}%
        </span>
        <button type="button" className="icon sm" aria-label={t('editor.zoomIn')} onClick={() => zoomBy(1.25)}>
          <Plus size={18} />
        </button>
        <button type="button" className="icon sm" aria-label={t('editor.fit')} title={t('editor.fit')} onClick={fit}>
          <Fit size={18} />
        </button>
      </div>
    </div>
  );
}

function Minimap({ scene, view, onCenter }: { scene: Scene; view: Rect; onCenter(x: number, y: number): void }) {
  const W = 168;
  const s = W / Math.max(scene.width, scene.height * 1.4);
  const H = Math.round(scene.height * s);
  const w = Math.round(scene.width * s);
  const go = (ev: PointerEvent<SVGSVGElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    onCenter((ev.clientX - r.left) / s, (ev.clientY - r.top) / s);
  };
  return (
    <svg
      className="minimap"
      width={w}
      height={H}
      viewBox={`0 0 ${scene.width} ${scene.height}`}
      aria-hidden="true"
      onPointerDown={(ev) => {
        ev.currentTarget.setPointerCapture(ev.pointerId);
        go(ev);
      }}
      onPointerMove={(ev) => ev.buttons && go(ev)}
    >
      <rect width={scene.width} height={scene.height} className="mm-sheet" />
      {scene.nodes.map((n) => (
        <rect key={n.id} x={n.box.x} y={n.box.y} width={n.box.width} height={n.box.height} className="mm-node" />
      ))}
      <rect x={view.x} y={view.y} width={view.width} height={view.height} className="mm-view" />
    </svg>
  );
}
