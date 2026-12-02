import { useCallback } from 'react';
import { triggerSelectionFeedback } from '@/core/haptics/haptics';
import { useReducedMotion } from './useReducedMotion';

/**
 * Callback rung nhẹ khi người dùng chọn hotspot (MOB-E7-05), tự đọc cài đặt giảm chuyển động
 * của OS để component không phải truyền cờ thủ công.
 */
export function useSelectionFeedback(): () => void {
  const reducedMotion = useReducedMotion();
  return useCallback(() => {
    triggerSelectionFeedback({ reducedMotion });
  }, [reducedMotion]);
}
