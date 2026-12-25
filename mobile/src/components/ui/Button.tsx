import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { Theme } from '@/theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

function palette(theme: Theme, variant: ButtonVariant) {
  switch (variant) {
    case 'secondary':
      return { bg: theme.colors.surface, fg: theme.colors.primary, border: theme.colors.primary };
    case 'ghost':
      return { bg: 'transparent', fg: theme.colors.primary, border: 'transparent' };
    case 'primary':
    default:
      return { bg: theme.colors.primary, fg: theme.colors.primaryText, border: 'transparent' };
  }
}

/**
 * Nút chạm chuẩn của app — MOB-E2-02.
 * Vùng chạm tối thiểu 48dp (WCAG 2.2 target size), có trạng thái loading/disabled
 * và luôn phát accessibilityRole="button" kèm state busy/disabled.
 */
export function Button({
  testID,
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
  accessibilityLabel,
  style,
}: {
  testID?: string;
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  const colors = palette(theme, variant);
  const inactive = disabled || loading;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: colors.bg,
          borderColor: colors.border,
          borderWidth: variant === 'secondary' ? 1 : 0,
          borderRadius: theme.radius.md,
          opacity: pressed || inactive ? 0.6 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      <View style={styles.inner}>
        {loading ? <ActivityIndicator color={colors.fg} size="small" /> : null}
        <Text
          style={{
            color: colors.fg,
            fontSize: theme.fontSize.md,
            fontWeight: theme.fontWeight.semibold,
          }}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    minWidth: 64,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
