import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

const SIZES = {
  hero: { fontSize: 44, lineHeight: 50, letterSpacing: -1.2 },
  page: { fontSize: 36, lineHeight: 42, letterSpacing: -0.8 },
  section: { fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
} as const;

/**
 * Tiêu đề lớn Newsreader. `accent` là phần nhấn in nghiêng màu vàng đồng, đặt sau `children`
 * (xuống dòng riêng khi `breakBeforeAccent`). Trình đọc màn hình vẫn đọc thành một tiêu đề liền.
 */
export function DisplayText({ children, accent, breakBeforeAccent = false, size = 'page', style, ...rest }: Omit<TextProps, 'children' | 'style'> & {
  children: string;
  accent?: string;
  breakBeforeAccent?: boolean;
  size?: keyof typeof SIZES;
  style?: StyleProp<TextStyle>;
}) {
  const theme = useCatalogueTheme();
  return (
    <Text
      accessibilityRole="header"
      textBreakStrategy="balanced"
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[theme.type.display, SIZES[size], { color: theme.ink }, style]}
    >
      {children}
      {accent ? (
        <Text style={[theme.type.italic, { color: theme.bronzeText }]}>
          {`${breakBeforeAccent ? '\n' : ' '}${accent}`}
        </Text>
      ) : null}
    </Text>
  );
}

