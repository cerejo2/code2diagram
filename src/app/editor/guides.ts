// Snapping while a node is dragged: to another node's edge or centre when one
// is within a few pixels (with a guide line to show it), otherwise to the 8px grid.
import type { Rect } from '../../layout/types';

export interface Guide {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const GRID = 8;
const TOLERANCE = 6;

type Axis = 'x' | 'y';

function snapAxis(box: Rect, others: readonly Rect[], axis: Axis): { value: number; guide?: Guide } {
  const size = axis === 'x' ? box.width : box.height;
  const pos = box[axis];
  const anchors = [0, size / 2, size];
  let best: { d: number; value: number; line: number; other: Rect } | undefined;
  for (const o of others) {
    const os = axis === 'x' ? o.width : o.height;
    for (const oa of [o[axis], o[axis] + os / 2, o[axis] + os])
      for (const a of anchors) {
        const d = Math.abs(pos + a - oa);
        if (d <= TOLERANCE && (!best || d < best.d)) best = { d, value: oa - a, line: oa, other: o };
      }
  }
  if (!best) return { value: Math.round(pos / GRID) * GRID };
  const o = best.other;
  const guide: Guide =
    axis === 'x'
      ? {
          x1: best.line,
          x2: best.line,
          y1: Math.min(box.y, o.y) - 12,
          y2: Math.max(box.y + box.height, o.y + o.height) + 12,
        }
      : {
          y1: best.line,
          y2: best.line,
          x1: Math.min(box.x, o.x) - 12,
          x2: Math.max(box.x + box.width, o.x + o.width) + 12,
        };
  return { value: best.value, guide };
}

/** Where a dragged box lands, never above or left of the sheet's margin. */
export function snapBox(box: Rect, others: readonly Rect[], margin = GRID): { x: number; y: number; guides: Guide[] } {
  const sx = snapAxis(box, others, 'x');
  const sy = snapAxis(box, others, 'y');
  return {
    x: Math.max(margin, sx.value),
    y: Math.max(margin, sy.value),
    guides: [sx.guide, sy.guide].filter((g): g is Guide => !!g),
  };
}
