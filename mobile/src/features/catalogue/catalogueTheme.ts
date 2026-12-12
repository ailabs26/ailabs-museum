import { createContext, createElement, useContext, type ReactNode } from 'react';
import { Platform, type TextStyle, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorScheme } from '@/theme/tokens';

/**
 * Luxury Museum Editorial 2.0 — Warm Limestone (light) & Obsidian Night Gallery (dark).
 * Font Newsreader / Plus Jakarta Sans chỉ được dùng khi đã tải xong (`CatalogueFontsProvider`);
 * trước đó (và trong Jest) rơi về Georgia / system sans để không lỗi "font chưa nạp".
 */
const serifFallback = Platform.select({ ios: 'Georgia', android: 'serif', web: 'Georgia, serif' });

export const LUXURY_FONTS = {
  display: 'Newsreader_500Medium',
  heading: 'Newsreader_500Medium',
  title: 'Newsreader_600SemiBold',
  body: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  label: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

type TypeRole = keyof typeof LUXURY_FONTS;

function typeRoles(loaded: boolean): Record<TypeRole, TextStyle> {
  const serif = (family: string, weight: TextStyle['fontWeight']): TextStyle =>
    loaded ? { fontFamily: family } : { fontFamily: serifFallback, fontWeight: weight };
  const sans = (family: string, weight: TextStyle['fontWeight']): TextStyle =>
    loaded ? { fontFamily: family } : { fontWeight: weight };
  return {
    display: serif(LUXURY_FONTS.display, '500'),
    heading: serif(LUXURY_FONTS.heading, '500'),
    title: serif(LUXURY_FONTS.title, '600'),
    body: sans(LUXURY_FONTS.body, '400'),
    medium: sans(LUXURY_FONTS.medium, '500'),
    label: sans(LUXURY_FONTS.label, '600'),
    bold: sans(LUXURY_FONTS.bold, '700'),
  };
}

const shared = {
  charcoal: '#111B18',
  onCharcoal: '#F4EDE2',
  champagne: '#F6E9D6',
  onChampagne: '#182320',
  heroScrim: 'rgba(11, 18, 16, 0.78)',
  glassOnDark: 'rgba(255, 250, 242, 0.14)',
  glassOnDarkBorder: 'rgba(255, 250, 242, 0.35)',
};

const catalogueThemes = {
  light: {
    ...shared,
    background: '#F6F1E9', paper: '#FFFCF7', surfaceElevated: '#FFFFFF', ink: '#182320', muted: '#5B6059',
    action: '#0A4D3C', onAction: '#FFFCF7', sand: '#EAE0D2', bronze: '#B88E56', bronzeText: '#7A5530',
    bronzeSoft: 'rgba(184, 142, 86, 0.14)', glass: 'rgba(255, 252, 247, 0.86)',
    hairline: 'rgba(24, 35, 32, 0.10)', border: '#D9CDBB', focus: '#174E96', error: '#A82F37',
    shadowColor: '#111B18',
  },
  dark: {
    ...shared,
    background: '#0F1715', paper: '#16221E', surfaceElevated: '#1D2C27', ink: '#F4EDE2', muted: '#B8AFA0',
    action: '#8ED0B5', onAction: '#0E1A16', sand: '#22312C', bronze: '#D4AF7A', bronzeText: '#D4AF7A',
    bronzeSoft: 'rgba(212, 175, 122, 0.16)', glass: 'rgba(17, 27, 24, 0.82)',
    hairline: 'rgba(244, 237, 226, 0.12)', border: '#46554C', focus: '#8ED0B5', error: '#FFB4B4',
    shadowColor: '#000000',
  },
};

/** Bo góc editorial: 12 (chip/ảnh nhỏ) · 16 (card) · 20 (hero/sheet) · 999 (pill). */
export const editorialRadius = { sm: 12, md: 16, lg: 20, pill: 999 } as const;

type Palette = (typeof catalogueThemes)[ColorScheme];

export type CatalogueTheme = Readonly<Palette & {
  scheme: ColorScheme;
  fontsLoaded: boolean;
  /** Giữ để tương thích code cũ: font tiêu đề (Newsreader hoặc serif hệ thống). */
  headingFont: string | undefined;
  type: Record<TypeRole, TextStyle>;
  radius: typeof editorialRadius;
  /** Shadow mềm cho card nổi trên nền đá vôi. */
  cardShadow: ViewStyle;
}>;

const themeCache = new Map<string, CatalogueTheme>();

/** Pure + memo: cùng scheme/font trả cùng object để không làm đổi deps của hook/effect. */
export function getCatalogueTheme(scheme: ColorScheme, fontsLoaded = false): CatalogueTheme {
  const cacheKey = `${scheme}:${fontsLoaded}`;
  const cached = themeCache.get(cacheKey);
  if (cached) return cached;
  const theme = buildCatalogueTheme(scheme, fontsLoaded);
  themeCache.set(cacheKey, theme);
  return theme;
}

function buildCatalogueTheme(scheme: ColorScheme, fontsLoaded: boolean): CatalogueTheme {
  const palette = catalogueThemes[scheme];
  const type = typeRoles(fontsLoaded);
  return {
    ...palette,
    scheme,
    fontsLoaded,
    headingFont: type.heading.fontFamily,
    type,
    radius: editorialRadius,
    cardShadow: {
      shadowColor: palette.shadowColor,
      shadowOpacity: scheme === 'dark' ? 0.28 : 0.07,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
  };
}

const FontsContext = createContext(false);

/** Báo cho cây component biết font editorial đã sẵn sàng (đặt ở root layout). */
export function CatalogueFontsProvider({ loaded, children }: { loaded: boolean; children: ReactNode }) {
  return createElement(FontsContext.Provider, { value: loaded }, children);
}

export function useCatalogueTheme(): CatalogueTheme {
  const scheme = useTheme().scheme;
  const loaded = useContext(FontsContext);
  return getCatalogueTheme(scheme, loaded);
}
