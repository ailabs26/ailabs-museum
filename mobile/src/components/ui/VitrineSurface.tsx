import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { VitrineTone } from '@/theme/ThemeProvider';
import { night } from '@/theme/tokens';

/**
 * Vùng "tủ kính" luôn tối, dùng quanh hiện vật. Component bên trong tự nhận bảng màu nền đêm qua
 * `useCatalogueTheme()` nên không cần biết mình đang nằm trên nền nào.
 */
export function VitrineSurface({ children, style, ...rest }: Omit<ViewProps, 'style'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <VitrineTone>
      <View {...rest} style={[{ backgroundColor: night.bg }, style]}>{children}</View>
    </VitrineTone>
  );
}
