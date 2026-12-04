import { describe, expect, it } from 'vitest';
import { formatPercent } from '.';

describe('formatPercent', () => {
  it('uses each language’s decimal separator', () => {
    expect(formatPercent(0.923, 'pt')).toMatch(/^92,3\s?%$/);
    expect(formatPercent(0.923, 'en')).toBe('92.3%');
    expect(formatPercent(null, 'pt')).toBe('—');
    expect(formatPercent(Number.NaN, 'en')).toBe('—');
  });
});
