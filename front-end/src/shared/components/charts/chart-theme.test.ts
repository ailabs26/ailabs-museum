import { describe, expect, it } from 'vitest';
import { chartInk, clipLabel, niceTicks } from './chart-theme';

describe('niceTicks', () => {
  it('rounds the axis up to a 1/2/5 step that covers the maximum', () => {
    expect(niceTicks(5)).toEqual([0, 2, 4, 6]);
    expect(niceTicks(37)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(1200)).toEqual([0, 500, 1000, 1500]);
  });

  it('keeps integer steps for small counts', () => {
    expect(niceTicks(1)).toEqual([0, 1]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
  });

  it('falls back to a unit axis for empty or zero data', () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(-Infinity)).toEqual([0, 1]);
  });
});

describe('clipLabel', () => {
  it('leaves short labels untouched and ellipsizes long ones', () => {
    expect(clipLabel('Gốm Việt', 12)).toBe('Gốm Việt');
    expect(clipLabel('Không gian của hình khối', 10)).toBe('Không gia…');
  });
});

describe('chartInk', () => {
  it('returns distinct ink and grid colors per scheme', () => {
    expect(chartInk('light')).not.toEqual(chartInk('dark'));
  });
});
