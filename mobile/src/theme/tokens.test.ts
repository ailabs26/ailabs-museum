import { buildTheme, palette } from './tokens';

function luminance(hex: string) {
  function channel(start: number) {
    const srgb = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

describe('buildTheme', () => {
  it('trả theme light mặc định khi scheme null/undefined', () => {
    expect(buildTheme(null).scheme).toBe('light');
    expect(buildTheme(undefined).scheme).toBe('light');
    expect(buildTheme('light').colors.primary).toBe(palette.emerald);
  });

  it('trả theme dark khi scheme = dark với nền tối và primary sáng hơn', () => {
    const dark = buildTheme('dark');
    expect(dark.scheme).toBe('dark');
    expect(dark.colors.background).toBe(palette.obsidian);
    expect(dark.colors.primary).toBe(palette.emeraldLight);
  });

  it('giữ nguyên thang spacing/radius giữa hai scheme', () => {
    expect(buildTheme('light').spacing).toEqual(buildTheme('dark').spacing);
    expect(buildTheme('light').radius.pill).toBe(999);
    expect(buildTheme('light').radius).toMatchObject({ md: 12, lg: 16, xl: 20 });
    expect(buildTheme('dark').shadows.card.shadowRadius).toBe(16);
  });

  it.each(['light', 'dark'] as const)('giữ chữ thường và chữ phụ đọc được trên nền theme %s', (scheme) => {
    const { text, textMuted, background, surface, danger } = buildTheme(scheme).colors;
    const ratio = (a: string, b: string) => {
      const levels = [luminance(a), luminance(b)];
      return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
    };
    for (const bg of [background, surface]) {
      expect(ratio(text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(textMuted, bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(danger, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['light', 'dark'] as const)('giữ độ tương phản chữ nút primary ở theme %s đạt 4.5:1', (scheme) => {
    const { primary, primaryText } = buildTheme(scheme).colors;
    const levels = [luminance(primary), luminance(primaryText)];
    expect((Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});
