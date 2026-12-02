import { formatDuration } from './format-duration';

describe('formatDuration', () => {
  it.each([
    [null, '0:00'],
    [-5, '0:00'],
    [0, '0:00'],
    [5_000, '0:05'],
    [65_000, '1:05'],
    [600_000, '10:00'],
    [3_661_000, '1:01:01'],
  ])('formatDuration(%p) = %p', (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});
