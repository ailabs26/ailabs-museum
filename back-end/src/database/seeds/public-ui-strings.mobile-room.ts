import type { PublicUiString } from './public-ui-strings';

/**
 * Chuỗi giao diện phòng 3D, AR và các màn báo lỗi của app mobile. `vi` trùng chữ dự phòng trong `t()` của
 * `mobile/`; bản dịch là bản nháp, Admin sửa tiếp ở /admin/translations.
 */
export const MOBILE_ROOM_UI_STRINGS: PublicUiString[] = [
  {
    namespace: "ui.mobile.hud.turn-left",
    context: "Nút quay camera trong phòng 3D",
    values: {
      vi: "Quay camera sang trái",
      en: "Turn camera left",
      fr: "Tourner la caméra à gauche",
      zh: "镜头向左转",
      ko: "카메라 왼쪽으로 회전",
      ja: "カメラを左に向ける",
    },
  },
  {
    namespace: "ui.mobile.hud.forward",
    context: "Nút di chuyển trong phòng 3D",
    values: {
      vi: "Bước tiến về phía trước",
      en: "Step forward",
      fr: "Avancer",
      zh: "向前走",
      ko: "앞으로 이동",
      ja: "前に進む",
    },
  },
  {
    namespace: "ui.mobile.hud.back",
    context: "Nút di chuyển trong phòng 3D",
    values: {
      vi: "Bước lùi về phía sau",
      en: "Step back",
      fr: "Reculer",
      zh: "向后退",
      ko: "뒤로 이동",
      ja: "後ろに下がる",
    },
  },
  {
    namespace: "ui.mobile.hud.turn-right",
    context: "Nút quay camera trong phòng 3D",
    values: {
      vi: "Quay camera sang phải",
      en: "Turn camera right",
      fr: "Tourner la caméra à droite",
      zh: "镜头向右转",
      ko: "카메라 오른쪽으로 회전",
      ja: "カメラを右に向ける",
    },
  },
  {
    namespace: "ui.mobile.hud.reset",
    context: "Nút về góc nhìn ban đầu trong phòng 3D",
    values: {
      vi: "Đặt lại góc nhìn ban đầu",
      en: "Reset to the starting view",
      fr: "Revenir à la vue initiale",
      zh: "恢复初始视角",
      ko: "처음 시점으로 되돌리기",
      ja: "最初の視点に戻す",
    },
  },
];
