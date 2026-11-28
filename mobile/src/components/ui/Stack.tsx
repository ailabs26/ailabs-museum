import type { ReactNode } from 'react';
import { View, type ViewProps, type ViewStyle } from 'react-native';
import { spacing } from '@/theme/tokens';

type SpacingKey = keyof typeof spacing;

/**
 * Primitive layout xếp phần tử theo trục dọc/ngang với khoảng cách lấy từ thang spacing — MOB-E2-02.
 * Dùng chung thay cho việc lặp lại `flexDirection` + `gap` ở từng màn.
 */
export function Stack({
  children,
  direction = 'column',
  gap = 'md',
  align,
  justify,
  wrap = false,
  style,
  ...rest
}: {
  children?: ReactNode;
  direction?: 'row' | 'column';
  gap?: SpacingKey | number;
  align?: ViewStyle['alignItems'];
  justify?: ViewStyle['justifyContent'];
  wrap?: boolean;
  style?: ViewStyle;
} & Omit<ViewProps, 'style'>) {
  const gapValue = typeof gap === 'number' ? gap : spacing[gap];
  return (
    <View
      style={[
        {
          flexDirection: direction,
          gap: gapValue,
          alignItems: align,
          justifyContent: justify,
          flexWrap: wrap ? 'wrap' : 'nowrap',
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
