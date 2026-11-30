// UML notes the visitor adds in the editor: a box with a folded corner and a
// dashed line to each linked element. They become ordinary scene nodes and
// edges, so the canvas, the hover and the SVG export need nothing special.
import { borderPoint, center } from '../layout/geometry';
import type { Point, Rect } from '../layout/types';
import type { Prim, Scene, SceneEdge, SceneNode } from './scene';
import { textWidth } from './text';
import type { Theme } from './themes';

export interface NoteSpec {
  id: string;
  text: string;
  x: number;
  y: number;
  links: string[];
}

const FOLD = 10;
const PAD = 10;
const MAX_CHARS = 32;

export const noteNodeId = (id: string) => `note:${id}`;

function wrap(text: string): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length > MAX_CHARS) {
        out.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out.length ? out : [''];
}

export function noteSize(text: string, theme: Theme): { width: number; height: number; lines: string[] } {
  const size = theme.size.member;
  const family = theme.fontClass === 'hand' ? 'hand' : 'sans';
  const lines = wrap(text);
  const w = Math.max(...lines.map((l) => textWidth(l, { size, family })));
  return {
    width: Math.ceil(Math.max(80, w + PAD * 2 + FOLD / 2)),
    height: Math.ceil(lines.length * size * 1.35 + PAD * 2),
    lines,
  };
}

/** The scene with the notes drawn on top, grown if a note sits past its edge. */
export function withNotes(scene: Scene, notes: readonly NoteSpec[], theme: Theme): Scene {
  if (!notes.length) return scene;
  const boxes = new Map(scene.nodes.map((n) => [n.id, n.box]));
  const nodes: SceneNode[] = [];
  const edges: SceneEdge[] = [];
  let width = scene.width;
  let height = scene.height;
  const fill = theme.id === 'drawio-dark' ? '#3a3a2a' : '#fffbe6';
  for (const note of notes) {
    const { width: w, height: h, lines } = noteSize(note.text, theme);
    const box: Rect = { x: note.x, y: note.y, width: w, height: h };
    const { x, y } = box;
    const outline: Prim = {
      t: 'poly',
      pts: [
        { x, y },
        { x: x + w - FOLD, y },
        { x: x + w, y: y + FOLD },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
      closed: true,
      fill,
      stroke: theme.stroke,
      sw: theme.strokeWidth,
    };
    const fold: Prim = {
      t: 'poly',
      pts: [
        { x: x + w - FOLD, y },
        { x: x + w - FOLD, y: y + FOLD },
        { x: x + w, y: y + FOLD },
      ],
      fill: 'none',
      stroke: theme.stroke,
      sw: theme.strokeWidth,
    };
    const size = theme.size.member;
    const text: Prim[] = lines.map((l, i) => ({
      t: 'text',
      x: x + PAD,
      y: y + PAD + size * (i + 1) * 1.35 - size * 0.3,
      text: l,
      size,
      anchor: 'start',
      fill: theme.text,
      family: 'sans',
    }));
    const id = noteNodeId(note.id);
    nodes.push({ id, box, body: [outline, fold], text, aria: `Nota: ${note.text}`, rank: 0 });
    for (const target of note.links) {
      const t = boxes.get(target);
      if (!t) continue;
      const a: Point = borderPoint(box, center(t));
      const b: Point = borderPoint(t, center(box));
      edges.push({
        id: `${id}->${target}`,
        lines: [{ t: 'poly', pts: [a, b], fill: 'none', stroke: theme.stroke, sw: theme.strokeWidth, dash: '4 3' }],
        heads: [],
        labels: [],
        ends: [id, target],
        length: Math.hypot(b.x - a.x, b.y - a.y),
        sentence: `Nota ligada a ${target.replace(/^[a-z-]+:/, '')}`,
      });
    }
    width = Math.max(width, Math.ceil(x + w + 24));
    height = Math.max(height, Math.ceil(y + h + 24));
  }
  return { ...scene, width, height, nodes: [...scene.nodes, ...nodes], edges: [...scene.edges, ...edges] };
}
