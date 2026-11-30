import { describe, expect, it } from 'vitest';
import { snapBox } from './guides';

describe('snapBox', () => {
  const other = { x: 100, y: 100, width: 80, height: 40 };

  it('aligns centres within the tolerance and returns a guide', () => {
    const r = snapBox({ x: 23, y: 203, width: 40, height: 40 }, [other]);
    // no anchor of 23..63 is near 100, 140 or 180: grid
    expect(r.x).toBe(24);
    const c = snapBox({ x: 82, y: 203, width: 120, height: 40 }, [other]);
    // centre 142 vs other's centre 140 → x = 80
    expect(c.x).toBe(80);
    expect(c.guides).toHaveLength(1);
    expect(c.guides[0]!.x1).toBe(140);
  });

  it('falls back to the grid and keeps the margin', () => {
    expect(snapBox({ x: -30, y: 13, width: 10, height: 10 }, [])).toEqual({ x: 8, y: 16, guides: [] });
  });
});
