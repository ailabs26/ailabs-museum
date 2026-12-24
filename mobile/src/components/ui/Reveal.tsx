import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion } from '@/theme/tokens';

/**
 * Hiện dần và trượt lên nhẹ một lần khi vào màn. Khi khách bật Giảm chuyển động thì hiện ngay.
 * Nội dung luôn được render, nên trình đọc màn hình và test thấy nó từ đầu.
 */
export function Reveal({ children, delay = 0, style }: {
  children: ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const enter = Animated.timing(progress, {
      toValue: 1, duration: motion.slow, delay, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
    });
    enter.start();
    return () => enter.stop();
  }, [reduced, delay, progress]);

  return (
    <Animated.View style={[style, {
      opacity: progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
    }]}>
      {children}
    </Animated.View>
  );
}
