import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Theo dõi cài đặt "Giảm chuyển động" của hệ điều hành — MOB-E11-04 & MOB-E7-05.
 * Trả `true` khi người dùng bật reduce motion; component dùng để tắt animation và xúc giác.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  const currentRef = useRef(reduced);
  currentRef.current = reduced;

  useEffect(() => {
    let mounted = true;
    let hasLiveUpdate = false;

    const applyReduced = (value: unknown) => {
      const next = Boolean(value);
      if (currentRef.current === next) return;
      currentRef.current = next;
      setReduced(next);
    };

    if (typeof AccessibilityInfo?.isReduceMotionEnabled === 'function') {
      try {
        Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
          .then((value) => {
            if (mounted && !hasLiveUpdate) applyReduced(value);
          })
          .catch(() => {
            // Không chặn UI nếu API lỗi; mặc định không giảm motion.
          });
      } catch {
        // Bỏ qua lỗi đồng bộ từ native bridge hoặc partial test mock.
      }
    }

    const subscription =
      typeof AccessibilityInfo?.addEventListener === 'function'
        ? AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
            hasLiveUpdate = true;
            if (mounted) applyReduced(value);
          })
        : null;

    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  return reduced;
}
