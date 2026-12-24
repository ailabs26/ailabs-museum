import { contrast } from './contrast';
import { buildTheme, museumColors, night, type SurfaceTone } from './tokens';

const tones: SurfaceTone[] = ['light', 'dark', 'vitrine'];

describe('buildTheme', () => {
  it('mặc định light, và vùng tủ kính luôn là scheme tối', () => {
    expect(buildTheme(null).tone).toBe('light');
    expect(buildTheme(undefined).scheme).toBe('light');
    expect(buildTheme('dark').colors.background).toBe('#0E0D0B');
    expect(buildTheme('vitrine')).toMatchObject({ scheme: 'dark', tone: 'vitrine' });
    expect(buildTheme('vitrine').colors.primary).toBe(night.gold);
  });

  it('giữ chung thang spacing và góc gần vuông giữa các tông', () => {
    expect(buildTheme('light').spacing).toEqual(buildTheme('dark').spacing);
    expect(buildTheme('light').radius).toMatchObject({ md: 4, lg: 4, pill: 999 });
  });
});

describe.each(tones)('tương phản bảng màu %s', (tone) => {
  const colors = museumColors[tone];
  const surfaces = [colors.background, colors.paper, colors.surfaceElevated, colors.sand];

  it.each(['ink', 'muted', 'accent', 'bronzeText', 'error'] as const)('%s đọc được trên mọi nền (≥ 4.5:1)', (role) => {
    for (const surface of surfaces) expect(contrast(colors[role], surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('chữ trên nút chính ≥ 4.5:1; viền ô nhập và focus ≥ 3:1', () => {
    expect(contrast(colors.onAction, colors.action)).toBeGreaterThanOrEqual(4.5);
    for (const surface of surfaces) {
      expect(contrast(colors.controlBorder, surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(colors.focus, surface)).toBeGreaterThanOrEqual(3);
    }
  });
});
