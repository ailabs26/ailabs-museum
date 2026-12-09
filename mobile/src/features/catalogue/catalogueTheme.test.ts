import { getCatalogueTheme } from './catalogueTheme';

function luminance(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

function contrast(foreground: string, background: string) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

it.each(['light', 'dark'] as const)('keeps readable copy and controls in %s', (scheme) => {
  const theme = getCatalogueTheme(scheme);
  expect(theme.background).toBe(scheme === 'light' ? '#F5EFE5' : '#121C1A');
  for (const background of [theme.background, theme.paper, theme.sand]) {
    expect(contrast(theme.ink, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.muted, background)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast(theme.action, theme.paper)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.onAction, theme.action)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.onCharcoal, theme.charcoal)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.error, theme.paper)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.focus, theme.paper)).toBeGreaterThanOrEqual(3);
});
