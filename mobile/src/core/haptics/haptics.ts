import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { getPreferences } from '@/core/preferences/preferencesStore';

export interface SelectionFeedbackOptions {
  /** Người dùng bật "Giảm chuyển động" trong OS — bỏ qua rung để tôn trọng lựa chọn đó. */
  reducedMotion: boolean;
  /** Cho phép vô hiệu hóa rung theo ngữ cảnh mà không cần rẽ nhánh ở nơi gọi (mặc định `true`). */
  enabled?: boolean;
}

function isNativeHapticsPlatform(os: string): boolean {
  return os === 'ios' || os === 'android';
}

/**
 * Rung nhẹ khi chọn hotspot/hiện vật (MOB-E7-05). Không bao giờ ném lỗi: thiết bị không hỗ trợ
 * haptic, web/desktop hoặc native module lỗi đồng bộ/bất đồng bộ đều bị bỏ qua im lặng để không
 * chặn thao tác chọn. Trả `true` nếu đã gửi yêu cầu rung tới native bridge.
 */
export function triggerSelectionFeedback({
  reducedMotion,
  enabled = true,
}: SelectionFeedbackOptions): boolean {
  // Khách tắt "Phản hồi rung" trong Cài đặt thì không rung ở bất kỳ đâu (Phase 7).
  if (!enabled || reducedMotion || !getPreferences().haptics || !isNativeHapticsPlatform(Platform.OS)) return false;
  if (typeof Haptics.selectionAsync !== 'function') return false;

  try {
    const pending = Haptics.selectionAsync();
    if (pending && typeof pending.catch === 'function') {
      void pending.catch(() => undefined);
    }
    return true;
  } catch {
    return false;
  }
}
