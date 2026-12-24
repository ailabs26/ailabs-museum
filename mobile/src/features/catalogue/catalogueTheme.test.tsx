import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { contrast } from '@/theme/contrast';
import { museumColors } from '@/theme/tokens';
import { CatalogueFontsProvider, getCatalogueTheme, LUXURY_FONTS, useCatalogueTheme } from './catalogueTheme';

it.each(['light', 'dark', 'vitrine'] as const)('maps the %s tone from the shared tokens', (tone) => {
  const theme = getCatalogueTheme(tone);
  expect(theme).toMatchObject({ ...museumColors[tone], tone, scheme: tone === 'light' ? 'light' : 'dark' });
  expect(contrast(theme.onCharcoal, theme.charcoal)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.onCharcoalMuted, theme.charcoal)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.onChampagne, theme.champagne)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(theme.champagne, theme.charcoal)).toBeGreaterThanOrEqual(4.5);
});

it('falls back to system fonts until the editorial fonts are loaded', () => {
  const fallback = getCatalogueTheme('light');
  expect(fallback.type.body.fontFamily).toBeUndefined();
  expect(fallback.type.label.fontWeight).toBe('600');
  expect(fallback.type.heading.fontFamily).not.toBe(LUXURY_FONTS.heading);

  const loaded = getCatalogueTheme('light', true);
  expect(loaded.type.heading).toEqual({ fontFamily: 'Newsreader_500Medium' });
  expect(loaded.type.label).toEqual({ fontFamily: 'PlusJakartaSans_600SemiBold' });
  expect(loaded.type.italic).toEqual({ fontFamily: 'Newsreader_500Medium_Italic' });
  expect(fallback.type.italic.fontStyle).toBe('italic');
  expect(loaded.headingFont).toBe('Newsreader_500Medium');
  expect(loaded.radius).toEqual({ sm: 2, md: 4, lg: 4, pill: 999 });
  expect(loaded.cardShadow).toMatchObject({ shadowRadius: 12, elevation: 1 });
});

it('reads the font readiness from the provider', () => {
  const wrapper = ({ children }: { children: ReactNode }) =>
    <CatalogueFontsProvider loaded>{children}</CatalogueFontsProvider>;
  expect(renderHook(() => useCatalogueTheme(), { wrapper }).result.current.fontsLoaded).toBe(true);
  expect(renderHook(() => useCatalogueTheme()).result.current.fontsLoaded).toBe(false);
});
