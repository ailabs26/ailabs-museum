import { Platform } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorScheme } from '@/theme/tokens';

const shared = {
  charcoal: '#17221F', onCharcoal: '#F2E9DB', bronze: '#B28B56',
  headingFont: Platform.select({ ios: 'Georgia', android: 'serif', web: 'Georgia, serif' }),
};

const catalogueThemes = {
  light: {
    ...shared,
    background: '#F5EFE5', paper: '#FFF9F0', ink: '#1B2723', muted: '#555A53',
    action: '#064735', onAction: '#FFF9F0', sand: '#E9DDCD', bronzeText: '#73512D',
    border: '#D9CDBB', focus: '#174E96', error: '#A82F37',
  },
  dark: {
    ...shared,
    background: '#121C1A', paper: '#1B2824', ink: '#F2E9DB', muted: '#D1C5B2',
    action: '#A9D5BD', onAction: '#121C1A', sand: '#263630', bronzeText: '#D7B88D',
    border: '#46554C', focus: '#A9D5BD', error: '#FFB4B4',
  },
};

export type CatalogueTheme = Readonly<(typeof catalogueThemes)[ColorScheme]>;

export function getCatalogueTheme(scheme: ColorScheme): CatalogueTheme {
  return catalogueThemes[scheme];
}

export function useCatalogueTheme(): CatalogueTheme {
  return getCatalogueTheme(useTheme().scheme);
}
