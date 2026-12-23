import { describe, expect, it } from 'vitest';
import { categorical, reportStatusColor } from './palette';

describe('reportStatusColor', () => {
  it.each(['light', 'dark'] as const)('%s: bốn trạng thái có bốn màu khác nhau, thuộc bảng màu của chế độ đó', (scheme) => {
    const colors = ['open', 'in_progress', 'resolved', 'dismissed'].map((status) => reportStatusColor(status, scheme));
    expect(new Set(colors).size).toBe(4);
    expect(colors.every((color) => categorical(scheme).includes(color))).toBe(true);
    expect(colors).not.toContain(reportStatusColor('trạng thái lạ', scheme));
  });
});
