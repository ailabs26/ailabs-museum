import type { Translator } from '@/core/i18n/I18nProvider';
import type { ArTrackingHint } from './arBridge';
import type { ArUnsupportedReason } from './arCapability';

/** Lời hướng dẫn cho khách trong lúc AR nhận diện không gian. */
export function describeArHint(t: Translator, hint: ArTrackingHint): string {
  switch (hint) {
    case 'stable': return t('ui.mobile.ar.hint-stable', 'Đã nhận diện không gian. Chạm vào mặt phẳng để đặt hiện vật.');
    case 'slow-down': return t('ui.mobile.ar.hint-slow-down', 'Di chuyển máy chậm lại để nhận diện mặt phẳng.');
    case 'low-detail': return t('ui.mobile.ar.hint-low-detail', 'Bề mặt quá trơn hoặc thiếu sáng. Thử chỗ sáng hơn.');
    case 'calibrating': return t('ui.mobile.ar.hint-calibrating', 'Đang hiệu chỉnh không gian…');
    case 'no-camera': return t('ui.mobile.ar.hint-no-camera', 'Chưa nhận được hình từ camera. Kiểm tra quyền camera của ứng dụng.');
    case 'starting': return t('ui.mobile.ar.hint-starting', 'Đang mở AR…');
    case 'scanning': return t('ui.mobile.ar.hint-scanning', 'Di chuyển chậm điện thoại để quét mặt phẳng ngang.');
  }
}

/** Lý do không mở được AR, viết cho khách. Chi tiết kỹ thuật nằm ở `technicalHint`. */
export function describeArUnsupported(t: Translator, reason: ArUnsupportedReason): string {
  switch (reason) {
    case 'unsupported_platform': return t('ui.mobile.ar.unsupported-platform', 'AR chỉ dùng được trên điện thoại iPhone và Android.');
    case 'emulator_not_supported': return t('ui.mobile.ar.unsupported-simulator', 'AR cần camera của điện thoại thật.');
    case 'os_too_old': return t('ui.mobile.ar.unsupported-os', 'AR cần iOS 15 hoặc Android 8.0 trở lên.');
    case 'native_module_missing': return t('ui.mobile.ar.unsupported-app', 'Bản ứng dụng này chưa có AR. Hãy cập nhật ứng dụng.');
  }
}
