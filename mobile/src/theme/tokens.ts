/**
 * Design tokens cho mobile — Luxury Museum Editorial 2.0 (Warm Limestone / Obsidian Night,
 * emerald #0A4D3C + champagne bronze #B88E56), đồng bộ ngôn ngữ thiết kế Aura Museum Web.
 * `buildTheme` là pure function để unit test và tránh phụ thuộc React.
 */
export type ColorScheme = 'light' | 'dark';

export const palette = {
  teal900: '#134E4A',
  teal800: '#115E59',
  teal700: '#0F766E',
  teal600: '#0D9488',
  teal100: '#CCFBF1',
  white: '#FFFFFF',
  black: '#0B0B0B',
  gray50: '#F9FAFB',
  gray100: '#F3F4F6',
  gray200: '#E5E7EB',
  gray500: '#6B7280',
  gray700: '#374151',
  gray900: '#111827',
  red600: '#DC2626',
  limestone: '#F6F1E9',
  ivory: '#FFFCF7',
  emerald: '#0A4D3C',
  emeraldLight: '#8ED0B5',
  ink: '#182320',
  obsidian: '#0F1715',
  obsidianSurface: '#16221E',
  parchment: '#F4EDE2',
  bronze: '#B88E56',
  stone: '#5B6059',
  stoneLight: '#B8AFA0',
  errorLight: '#A82F37',
  errorDark: '#FFB4B4',
} as const;

/** Thang spacing 4px — dùng chung toàn app. */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { sm: 6, md: 12, lg: 16, xl: 20, pill: 999 } as const;

/** Shadow mềm editorial (card nổi trên nền đá vôi). */
export const shadows = {
  card: { shadowColor: '#111B18', shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  floating: { shadowColor: '#111B18', shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
} as const;

export const fontSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32 } as const;

export const fontWeight = { regular: '400', medium: '500', semibold: '600', bold: '700' } as const;

export interface ThemeColors {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  border: string;
  danger: string;
  accent: string;
}

export interface Theme {
  scheme: ColorScheme;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  shadows: typeof shadows;
  fontSize: typeof fontSize;
  fontWeight: typeof fontWeight;
}

const lightColors: ThemeColors = {
  background: palette.limestone,
  surface: palette.ivory,
  text: palette.ink,
  textMuted: palette.stone,
  primary: palette.emerald,
  primaryText: palette.ivory,
  border: '#D9CDBB',
  danger: palette.errorLight,
  accent: palette.bronze,
};

const darkColors: ThemeColors = {
  background: palette.obsidian,
  surface: palette.obsidianSurface,
  text: palette.parchment,
  textMuted: palette.stoneLight,
  primary: palette.emeraldLight,
  primaryText: '#0E1A16',
  border: '#46554C',
  danger: palette.errorDark,
  accent: '#D4AF7A',
};

/** Trả theme theo color scheme; mặc định light khi scheme null/không xác định. */
export function buildTheme(scheme: ColorScheme | null | undefined): Theme {
  const resolved: ColorScheme = scheme === 'dark' ? 'dark' : 'light';
  return {
    scheme: resolved,
    colors: resolved === 'dark' ? darkColors : lightColors,
    spacing,
    radius,
    shadows,
    fontSize,
    fontWeight,
  };
}
