import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export interface SelectionFeedbackOptions {
  /** Người dùng bật "Giảm chuyển động" trong OS — bỏ qua rung để tôn trọng lựa chọn đó. */
  reducedMotion: boolean;
}

/**
 * Rung nhẹ khi chọn hotspot/hiện vật (MOB-E7-05). Không bao giờ ném lỗi: thiết bị không hỗ trợ
 * haptic, web hoặc native module lỗi đều bị bỏ qua im lặng để không chặn thao tác chọn.
 * Trả `true` nếu đã gửi yêu cầu rung.
 */
export function triggerSelectionFeedback({ reducedMotion }: SelectionFeedbackOptions): boolean {
  if (reducedMotion || Platform.OS === 'web') return false;
  try {
    void Haptics.selectionAsync().catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}
