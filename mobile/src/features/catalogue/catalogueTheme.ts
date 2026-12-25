import { createContext, createElement, useContext, type ReactNode } from 'react';
import { Platform, type TextStyle, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { museumColors, night, type ColorScheme, type MuseumColors, type SurfaceTone } from '@/theme/tokens';

/**
 * Theme cho component: màu lấy từ `theme/tokens.ts`, thêm vai trò chữ, bo góc và bóng.
 * Trong `VitrineSurface` hook trả bảng màu tủ kính (luôn tối) nên con không phải tự biết mình ở nền nào.
 * Font Newsreader / Plus Jakarta Sans chỉ được dùng khi đã tải xong (`CatalogueFontsProvider`);
 * trước đó (và trong Jest) rơi về Georgia / system sans để không lỗi "font chưa nạp".
 */
const serifFallback = Platform.select({ ios: 'Georgia', android: 'serif', web: 'Georgia, serif' });

export const LUXURY_FONTS = {
  display: 'Newsreader_500Medium',
  /** Từ nhấn nghiêng trong tiêu đề lớn. */
  italic: 'Newsreader_500Medium_Italic',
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
    italic: { ...serif(LUXURY_FONTS.italic, '500'), ...(loaded ? null : { fontStyle: 'italic' }) },
    heading: serif(LUXURY_FONTS.heading, '500'),
    title: serif(LUXURY_FONTS.title, '600'),
    body: sans(LUXURY_FONTS.body, '400'),
    medium: sans(LUXURY_FONTS.medium, '500'),
    label: sans(LUXURY_FONTS.label, '600'),
    bold: sans(LUXURY_FONTS.bold, '700'),
  };
}

/** Màu đặt trực tiếp trên ảnh hoặc nền đêm, giống nhau ở mọi tông. */
const onNight = {
  charcoal: night.bg,
  onCharcoal: night.ink,
  onCharcoalMuted: night.muted,
  champagne: night.gold,
  onChampagne: night.bg,
  heroScrim: 'rgba(11, 9, 7, 0.78)',
  scrimPill: night.glass,
  glassOnDark: night.glassSoft,
  glassOnDarkBorder: night.lineStrong,
};

/** Góc gần vuông: 2 (ảnh nhỏ) · 4 (card, hero) · 999 (nút, chip). */
export const editorialRadius = { sm: 2, md: 4, lg: 4, pill: 999 } as const;

type Palette = MuseumColors & typeof onNight;

export type CatalogueTheme = Readonly<Palette & {
  scheme: ColorScheme;
  tone: SurfaceTone;
  fontsLoaded: boolean;
  /** Giữ để tương thích code cũ: font tiêu đề (Newsreader hoặc serif hệ thống). */
  headingFont: string | undefined;
  type: Record<TypeRole, TextStyle>;
  radius: typeof editorialRadius;
  /** Shadow mềm cho card nổi. */
  cardShadow: ViewStyle;
}>;

const themeCache = new Map<string, CatalogueTheme>();

/** Pure + memo: cùng tông/font trả cùng object để không làm đổi deps của hook/effect. */
export function getCatalogueTheme(tone: SurfaceTone, fontsLoaded = false): CatalogueTheme {
  const cacheKey = `${tone}:${fontsLoaded}`;
  const cached = themeCache.get(cacheKey);
  if (cached) return cached;
  const theme = buildCatalogueTheme(tone, fontsLoaded);
  themeCache.set(cacheKey, theme);
  return theme;
}

function buildCatalogueTheme(tone: SurfaceTone, fontsLoaded: boolean): CatalogueTheme {
  const palette = museumColors[tone];
  const scheme: ColorScheme = tone === 'light' ? 'light' : 'dark';
  const type = typeRoles(fontsLoaded);
  return {
    ...palette,
    ...onNight,
    scheme,
    tone,
    fontsLoaded,
    headingFont: type.heading.fontFamily,
    type,
    radius: editorialRadius,
    cardShadow: {
      shadowColor: palette.shadowColor,
      shadowOpacity: scheme === 'dark' ? 0.24 : 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 1,
    },
  };
}

const FontsContext = createContext(false);

/** Báo cho cây component biết font editorial đã sẵn sàng (đặt ở root layout). */
export function CatalogueFontsProvider({ loaded, children }: { loaded: boolean; children: ReactNode }) {
  return createElement(FontsContext.Provider, { value: loaded }, children);
}

export function useCatalogueTheme(): CatalogueTheme {
  const { tone } = useTheme();
  const loaded = useContext(FontsContext);
  return getCatalogueTheme(tone, loaded);
}
