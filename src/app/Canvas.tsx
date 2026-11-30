// The diagram canvas: the same scene primitives as the SVG export (primAttrs),
// as React elements, plus what the screen needs and the file does not: the
// entrance and FLIP motion, hover, selection and keyboard focus, and a wide
// invisible hit line per edge so thin lines are easy to point at.
import {
  createElement,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import type { Rect } from '../layout/types';
import type { Prim, Scene } from '../render/scene';
import { primAttrs, type Attrs } from '../render/svg';
import { playEntrance, playFlip, prefersReducedMotion } from './motion';

export type Focus = { type: 'node' | 'edge'; id: string } | null;

/**
 * How the scene arrives. Motion plays only when `token` changes: the first
 * time (or with mode "enter") the diagram draws itself, after that the nodes
 * slide from where they were. Scenes that change with the same token (a node
 * being dragged) are shown as they are.
 */
export type Arrival = { mode: 'enter' | 'flip'; token: string };

const camel = (k: string) => (k.startsWith('data-') ? k : k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()));

function props(attrs: Attrs): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) out[camel(k)] = v;
  return out;
}

function draw(p: Prim, scene: Scene, key: number, override?: Attrs): ReactNode {
  const { tag, attrs, text } = primAttrs(p, scene);
  const a = props({ ...attrs, ...override });
  // Filled heads (arrow, diamond) follow the highlight colour with their line.
  if (!override && p.t !== 'text' && p.fill !== 'none' && p.fill === p.stroke) a['data-solid'] = '';
  return createElement(tag, { key, ...a }, text);
}

const safeId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '');

interface Props {
  scene: Scene;
  /** Without it the canvas never animates (the caller choreographs it). */
  arrival?: Arrival;
  /** Hovered or keyboard-focused element: it and its neighbours stay lit. */
  focus: Focus;
  /** Selected element: drawn with a halo. */
  selected?: Focus;
  title: string;
  /** Visible part of the drawing; the svg then fills its container. */
  viewBox?: string;
  svgRef?: (el: SVGSVGElement | null) => void;
  children?: ReactNode;
  onFocus(f: Focus): void;
  onPick(f: Focus): void;
  onNodePointerDown?(id: string, ev: PointerEvent<SVGGElement>): void;
  onNodeKeyDown?(id: string, ev: KeyboardEvent<SVGGElement>): void;
}

export function Canvas({
  scene,
  arrival,
  focus,
  selected,
  title,
  viewBox,
  svgRef,
  children,
  onFocus,
  onPick,
  onNodePointerDown,
  onNodeKeyDown,
}: Props) {
  const svg = useRef<SVGSVGElement | null>(null);
  const last = useRef<Map<string, Rect>>(new Map());
  const played = useRef<string | null>(null);
  const running = useRef<Animation[]>([]);
  const uid = `d${safeId(useId())}`;

  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    if (arrival && played.current !== arrival.token) {
      for (const a of running.current) a.cancel();
      running.current = [];
      if (!prefersReducedMotion()) {
        if (played.current === null || arrival.mode === 'enter') running.current = playEntrance(el, scene);
        else running.current = playFlip(el, last.current, scene);
      }
      played.current = arrival.token;
    }
    last.current = new Map(scene.nodes.map((n) => [n.id, n.box]));
  }, [scene, arrival]);

  const related = useMemo(() => {
    const edges = new Set<string>();
    const nodes = new Set<string>();
    if (!focus) return { edges, nodes };
    if (focus.type === 'edge') {
      const e = scene.edges.find((x) => x.id === focus.id);
      if (e) {
        edges.add(e.id);
        e.ends.forEach((n) => nodes.add(n));
      }
    } else {
      nodes.add(focus.id);
      for (const e of scene.edges)
        if (e.ends.includes(focus.id)) {
          edges.add(e.id);
          e.ends.forEach((n) => nodes.add(n));
        }
    }
    return { edges, nodes };
  }, [focus, scene]);

  const paper = scene.paper;
  const fill = viewBox !== undefined;
  const setRef = (el: SVGSVGElement | null) => {
    svg.current = el;
    svgRef?.(el);
  };
  return (
    <svg
      ref={setRef}
      className={`dg${focus ? ' has-focus' : ''}${fill ? ' fill' : ''}`}
      viewBox={viewBox ?? `0 0 ${scene.width} ${scene.height}`}
      width={fill ? '100%' : scene.width}
      height={fill ? '100%' : scene.height}
      role="group"
      aria-label={title}
      style={
        fill
          ? undefined
          : { maxWidth: scene.width * 1.25, minWidth: Math.min(scene.width, Math.max(320, scene.width * 0.6)) }
      }
      onPointerLeave={() => onFocus(null)}
    >
      {paper && (
        <defs>
          <pattern id={`${uid}-paper`} width={paper.pitch} height={paper.pitch} patternUnits="userSpaceOnUse">
            <path d={`M${paper.pitch} 0H0V${paper.pitch}`} fill="none" stroke={paper.line} strokeWidth={1} />
          </pattern>
        </defs>
      )}
      <rect className="sheet" width={scene.width} height={scene.height} fill={scene.background} />
      {paper && <rect width={scene.width} height={scene.height} fill={`url(#${uid}-paper)`} />}

      <g className="edges">
        {scene.edges.map((e, i) => {
          const on = related.edges.has(e.id);
          const picked = selected?.type === 'edge' && selected.id === e.id;
          const mask = `${uid}-m${i}`;
          return (
            <g
              key={e.id}
              data-edge={e.id}
              className={`edge${on ? ' on' : ''}${picked ? ' picked' : ''}`}
              onPointerEnter={() => onFocus({ type: 'edge', id: e.id })}
              onClick={(ev) => {
                ev.stopPropagation();
                onPick({ type: 'edge', id: e.id });
              }}
            >
              <mask
                id={mask}
                maskUnits="userSpaceOnUse"
                x={-scene.width}
                y={-scene.height}
                width={scene.width * 3}
                height={scene.height * 3}
              >
                <g className="reveal">
                  {e.lines.map((p, k) =>
                    draw(p, scene, k, {
                      stroke: '#fff',
                      fill: 'none',
                      'stroke-width': 10,
                      'stroke-dasharray': undefined,
                    }),
                  )}
                </g>
              </mask>
              <g className="ink" mask={`url(#${mask})`}>
                {e.lines.map((p, k) => draw(p, scene, k))}
              </g>
              <g className="heads">{e.heads.map((p, k) => draw(p, scene, k))}</g>
              <g className="labels">{e.labels.map((p, k) => draw(p, scene, k))}</g>
              <g className="hit" aria-hidden="true">
                {e.lines.map((p, k) =>
                  draw(p, scene, k, {
                    stroke: 'transparent',
                    fill: 'none',
                    'stroke-width': 14,
                    'stroke-dasharray': undefined,
                  }),
                )}
              </g>
            </g>
          );
        })}
      </g>

      <g className="pens" aria-hidden="true" />

      <g className="nodes">
        {scene.nodes.map((n) => {
          const on = related.nodes.has(n.id);
          const picked = selected?.type === 'node' && selected.id === n.id;
          const pad = 5;
          return (
            <g
              key={n.id}
              data-node={n.id}
              className={`node${on ? ' on' : ''}${picked ? ' picked' : ''}`}
              tabIndex={0}
              role="img"
              aria-label={n.aria}
              onPointerEnter={() => onFocus({ type: 'node', id: n.id })}
              onFocus={() => onFocus({ type: 'node', id: n.id })}
              onPointerDown={onNodePointerDown && ((ev) => onNodePointerDown(n.id, ev))}
              onClick={(ev) => {
                ev.stopPropagation();
                if (!onNodePointerDown) onPick({ type: 'node', id: n.id });
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  onPick({ type: 'node', id: n.id });
                } else if (ev.key === 'Escape') {
                  onPick(null);
                  (ev.currentTarget as SVGGElement).blur();
                } else onNodeKeyDown?.(n.id, ev);
              }}
            >
              <rect
                className="halo"
                x={n.box.x - pad}
                y={n.box.y - pad}
                width={n.box.width + pad * 2}
                height={n.box.height + pad * 2}
                rx={6}
              />
              <g className="body">{n.body.map((p, k) => draw(p, scene, k))}</g>
              <g className="text">{n.text.map((p, k) => draw(p, scene, k))}</g>
            </g>
          );
        })}
      </g>
      {children}
    </svg>
  );
}
