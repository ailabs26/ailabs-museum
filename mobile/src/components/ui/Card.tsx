import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Container bề mặt bo góc + viền theo theme, padding từ thang spacing — MOB-E2-02.
 * `elevated` thêm bóng nhẹ (iOS shadow + Android elevation) cho thẻ nổi.
 */
export function Card({
  children,
  padding = 'md',
  elevated = false,
  style,
  ...rest
}: {
  children?: ReactNode;
  padding?: keyof ReturnType<typeof useTheme>['spacing'];
  elevated?: boolean;
  style?: ViewStyle;
} & Omit<React.ComponentProps<typeof View>, 'style'>) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.lg,
          borderWidth: elevated ? 0 : 1,
          borderColor: theme.colors.border,
          padding: theme.spacing[padding],
        },
        elevated && styles.elevated,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = {
  elevated: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  } as ViewStyle,
};
