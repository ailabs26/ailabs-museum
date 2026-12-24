/**
 * Design tokens của app khách — nguồn duy nhất về màu, đồng bộ với web Aura Museum
 * (`front-end/src/layouts/PublicLayout.module.css`): giấy ấm + mực, nhấn vàng đồng, và "tủ kính" nền đêm.
 * `buildTheme` là pure function để unit test và tránh phụ thuộc React.
 */
export type ColorScheme = 'light' | 'dark';
/** `vitrine` = vùng luôn tối (hero, tủ kính, tab bar, phòng 3D), không đổi theo sáng/tối của máy. */
export type SurfaceTone = ColorScheme | 'vitrine';

export interface MuseumColors {
  background: string;
  /** Card, ô nhập, sheet. */
  paper: string;
  surfaceElevated: string;
  /** Nền ảnh khi chưa tải, chip phụ. */
  sand: string;
  ink: string;
  muted: string;
  /** Nút chính. */
  action: string;
  onAction: string;
  /** Link, số mục, từ nhấn trong câu — luôn đủ tương phản để làm chữ. */
  accent: string;
  /** Nét trang trí, icon lớn; không dùng làm chữ trên nền sáng. */
  bronze: string;
  bronzeText: string;
  bronzeSoft: string;
  glass: string;
  hairline: string;
  /** Viền trang trí. */
  border: string;
  /** Viền ô nhập và nút viền: ≥ 3:1 với mọi nền (WCAG 1.4.11). */
  controlBorder: string;
  focus: string;
  error: string;
  shadowColor: string;
}

/** Nền đêm và vàng đồng, dùng chung cho mọi vùng tủ kính. */
export const night = {
  bg: '#0B0907',
  surface: '#1A140F',
  ink: '#F6EFE2',
  muted: '#CDBFA9',
  gold: '#E6B56F',
  highlight: '#F6D29A',
  line: 'rgba(246, 239, 226, 0.16)',
  lineStrong: 'rgba(246, 239, 226, 0.35)',
  glass: 'rgba(11, 9, 7, 0.72)',
  glassSoft: 'rgba(246, 239, 226, 0.12)',
} as const;

export const museumColors: Record<SurfaceTone, MuseumColors> = {
  light: {
    background: '#F2EDE4', paper: '#FBF8F2', surfaceElevated: '#FFFFFF', sand: '#E7DECE',
    ink: '#16130F', muted: '#4A433A', action: '#16130F', onAction: '#FBF8F2', accent: '#862C14',
    bronze: '#C08A4C', bronzeText: '#7D4F26', bronzeSoft: 'rgba(192, 138, 76, 0.16)',
    glass: 'rgba(251, 248, 242, 0.90)', hairline: 'rgba(22, 19, 15, 0.12)',
    border: '#D3C7B4', controlBorder: '#847661', focus: '#174E96', error: '#A82F37', shadowColor: '#16130F',
  },
  dark: {
    background: '#0E0D0B', paper: '#171511', surfaceElevated: '#1E1B16', sand: '#221E18',
    ink: '#F3EAD9', muted: '#C4B59F', action: '#E6B56F', onAction: '#120F0B', accent: '#E6B56F',
    bronze: '#D8A45F', bronzeText: '#E6B56F', bronzeSoft: 'rgba(216, 164, 95, 0.16)',
    glass: 'rgba(23, 21, 17, 0.88)', hairline: 'rgba(243, 234, 217, 0.12)',
    border: '#2F2920', controlBorder: '#857660', focus: '#93C5FD', error: '#FCA5A5', shadowColor: '#000000',
  },
  vitrine: {
    background: night.bg, paper: night.surface, surfaceElevated: '#241C15', sand: '#241C15',
    ink: night.ink, muted: night.muted, action: night.gold, onAction: night.bg, accent: night.gold,
    bronze: night.gold, bronzeText: night.gold, bronzeSoft: 'rgba(230, 181, 111, 0.16)',
    glass: night.glass, hairline: night.line,
    border: '#3A3026', controlBorder: '#857660', focus: '#93C5FD', error: '#FCA5A5', shadowColor: '#000000',
  },
};

/** Thang spacing 4px — dùng chung toàn app. */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

/** Góc gần vuông như khung tranh; `pill` cho nút và chip. */
export const radius = { sm: 2, md: 4, lg: 4, xl: 6, pill: 999 } as const;

/** Shadow rất nhẹ: chiều sâu đến từ nền và đường kẻ, không từ bóng đổ. */
export const shadows = {
  card: { shadowColor: '#16130F', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  floating: { shadowColor: '#000000', shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
} as const;

/** Thời lượng chuyển động (ms); mọi nơi dùng phải tắt khi hệ thống bật Giảm chuyển động. */
export const motion = { fast: 160, base: 280, slow: 520 } as const;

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
  tone: SurfaceTone;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  shadows: typeof shadows;
  fontSize: typeof fontSize;
  fontWeight: typeof fontWeight;
}

function themeColors(tone: SurfaceTone): ThemeColors {
  const colors = museumColors[tone];
  return {
    background: colors.background,
    surface: colors.paper,
    text: colors.ink,
    textMuted: colors.muted,
    primary: colors.action,
    primaryText: colors.onAction,
    border: colors.controlBorder,
    danger: colors.error,
    accent: colors.accent,
  };
}

/** Trả theme theo tông nền; mặc định light khi null/không xác định. */
export function buildTheme(tone: SurfaceTone | null | undefined): Theme {
  const resolved: SurfaceTone = tone === 'dark' || tone === 'vitrine' ? tone : 'light';
  return {
    scheme: resolved === 'light' ? 'light' : 'dark',
    tone: resolved,
    colors: themeColors(resolved),
    spacing,
    radius,
    shadows,
    fontSize,
    fontWeight,
  };
}
