import { useCallback, useRef } from 'react';
import { triggerSelectionFeedback } from '@/core/haptics/haptics';
import { useReducedMotion } from './useReducedMotion';

/**
 * Callback rung nhẹ khi người dùng chọn hotspot (MOB-E7-05), kết nối trực tiếp với
 * `useReducedMotion()` của OS và giữ tham chiếu hàm ổn định suốt vòng đời component.
 */
export function useSelectionFeedback(): () => void {
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  return useCallback(() => {
    triggerSelectionFeedback({ reducedMotion: reducedMotionRef.current });
  }, []);
}
