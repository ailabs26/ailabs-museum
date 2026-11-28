import { ActivityIndicator, View, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Trạng thái đang tải dùng chung — MOB-E2-03.
 * Phát accessibilityLiveRegion để trình đọc màn hình thông báo đang tải.
 */
export function Loading({
  message = 'Đang tải…',
  fullscreen = false,
  style,
}: {
  message?: string;
  fullscreen?: boolean;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLiveRegion="polite"
      accessibilityLabel={message}
      style={[
        {
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.spacing.sm,
          padding: theme.spacing.lg,
        },
        fullscreen && { flex: 1 },
        style,
      ]}
    >
      <ActivityIndicator color={theme.colors.primary} size="large" />
      {message ? (
        <AppText variant="label" color="textMuted">
          {message}
        </AppText>
      ) : null}
    </View>
  );
}
