import { Text, type TextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { Theme } from '@/theme/tokens';

/** Biến thể typography ánh xạ sang fontSize/fontWeight trong theme — MOB-E2-02. */
export type TextVariant = 'title' | 'heading' | 'body' | 'label' | 'caption';

type ColorKey = keyof Theme['colors'];

const VARIANT: Record<
  TextVariant,
  { size: keyof Theme['fontSize']; weight: keyof Theme['fontWeight']; role?: 'header' }
> = {
  title: { size: 'xxl', weight: 'bold', role: 'header' },
  heading: { size: 'lg', weight: 'semibold', role: 'header' },
  body: { size: 'md', weight: 'regular' },
  label: { size: 'sm', weight: 'medium' },
  caption: { size: 'xs', weight: 'regular' },
};

/**
 * Text thống nhất theo design tokens — thay cho việc đặt fontSize/màu rời rạc ở từng màn.
 * `title`/`heading` tự gán accessibilityRole="header" để trình đọc màn hình điều hướng theo tiêu đề.
 */
export function AppText({
  children,
  variant = 'body',
  color = 'text',
  style,
  accessibilityRole,
  ...rest
}: {
  variant?: TextVariant;
  color?: ColorKey;
} & TextProps) {
  const theme = useTheme();
  const config = VARIANT[variant];
  return (
    <Text
      accessibilityRole={accessibilityRole ?? config.role}
      style={[
        {
          color: theme.colors[color],
          fontSize: theme.fontSize[config.size],
          fontWeight: theme.fontWeight[config.weight],
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}
