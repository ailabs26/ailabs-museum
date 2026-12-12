import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { CatalogueFontsProvider, getCatalogueTheme, LUXURY_FONTS, useCatalogueTheme } from './catalogueTheme';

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
  expect(theme.background).toBe(scheme === 'light' ? '#F6F1E9' : '#0F1715');
  for (const background of [theme.background, theme.paper, theme.sand, theme.surfaceElevated]) {
    expect(contrast(theme.ink, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.muted, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.bronzeText, background)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast(theme.action, theme.paper)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.action, theme.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.onAction, theme.action)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.onCharcoal, theme.charcoal)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.onChampagne, theme.champagne)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.bronze, theme.charcoal)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.error, theme.paper)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.focus, theme.paper)).toBeGreaterThanOrEqual(3);
});

it('falls back to system fonts until the editorial fonts are loaded', () => {
  const fallback = getCatalogueTheme('light');
  expect(fallback.type.body.fontFamily).toBeUndefined();
  expect(fallback.type.label.fontWeight).toBe('600');
  expect(fallback.type.heading.fontFamily).not.toBe(LUXURY_FONTS.heading);

  const loaded = getCatalogueTheme('light', true);
  expect(loaded.type.heading).toEqual({ fontFamily: 'Newsreader_500Medium' });
  expect(loaded.type.label).toEqual({ fontFamily: 'PlusJakartaSans_600SemiBold' });
  expect(loaded.headingFont).toBe('Newsreader_500Medium');
  expect(loaded.radius).toEqual({ sm: 12, md: 16, lg: 20, pill: 999 });
  expect(loaded.cardShadow).toMatchObject({ shadowRadius: 16, elevation: 3 });
});

it('reads the font readiness from the provider', () => {
  const wrapper = ({ children }: { children: ReactNode }) =>
    <CatalogueFontsProvider loaded>{children}</CatalogueFontsProvider>;
  expect(renderHook(() => useCatalogueTheme(), { wrapper }).result.current.fontsLoaded).toBe(true);
  expect(renderHook(() => useCatalogueTheme()).result.current.fontsLoaded).toBe(false);
});
