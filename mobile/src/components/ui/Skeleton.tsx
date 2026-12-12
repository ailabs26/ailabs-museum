import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Khối skeleton pulse mượt trên nền `sand`; tắt animation khi bật Giảm chuyển động.
 * Ẩn khỏi trình đọc màn hình: vùng chứa phải tự công bố trạng thái đang tải.
 */
export function Skeleton({ width = '100%', height = 16, radius = 8, style, testID }: {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  style?: ViewStyle;
  testID?: string;
}) {
  const theme = useCatalogueTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(1);
      return undefined;
    }
    const useNativeDriver = Platform.OS !== 'web';
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.55, duration: 750, useNativeDriver }),
      Animated.timing(opacity, { toValue: 1, duration: 750, useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [opacity, reducedMotion]);

  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius, backgroundColor: theme.sand, opacity }, style]}
    />
  );
}

/** Khung card skeleton (ảnh + 2 dòng chữ) dùng chung cho danh sách phòng / hiện vật. */
export function SkeletonCard({ imageRatio = 16 / 9, testID }: { imageRatio?: number; testID?: string }) {
  const theme = useCatalogueTheme();
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
      <Skeleton height={undefined} radius={0} style={{ aspectRatio: imageRatio }} />
      <View style={styles.copy}>
        <Skeleton width="70%" height={20} />
        <Skeleton width="90%" height={12} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  copy: { padding: 16, gap: 10 },
});
