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
  {
    namespace: "ui.mobile.scene.error-title",
    context: "Tiêu đề khi phòng 3D không vẽ được",
    values: {
      vi: "Không thể hiển thị khung cảnh 3D",
      en: "The 3D scene can't be displayed",
      fr: "Impossible d'afficher la scène 3D",
      zh: "无法显示 3D 场景",
      ko: "3D 장면을 표시할 수 없습니다",
      ja: "3Dシーンを表示できません",
    },
  },
  {
    namespace: "ui.mobile.scene.error-body",
    context: "Mô tả khi phòng 3D không vẽ được",
    values: {
      vi: "Thiết bị gặp lỗi khi vẽ 3D. Bạn có thể thử lại hoặc xem danh sách 2D.",
      en: "Your device ran into a problem drawing 3D. Try again or use the 2D list.",
      fr: "Votre appareil a rencontré un problème d'affichage 3D. Réessayez ou utilisez la liste 2D.",
      zh: "设备绘制 3D 时出现问题。您可以重试或查看 2D 列表。",
      ko: "기기에서 3D를 그리는 중 문제가 발생했습니다. 다시 시도하거나 2D 목록을 이용하세요.",
      ja: "3Dの描画中に問題が発生しました。再試行するか、2Dリストをご覧ください。",
    },
  },
  {
    namespace: "ui.mobile.scene.retry",
    context: "Nút thử vẽ lại 3D",
    values: {
      vi: "Thử lại 3D",
      en: "Retry 3D",
      fr: "Réessayer la 3D",
      zh: "重试 3D",
      ko: "3D 다시 시도",
      ja: "3Dを再試行",
    },
  },
  {
    namespace: "ui.mobile.scene.use-2d",
    context: "Nút chuyển sang danh sách 2D khi 3D lỗi",
    values: {
      vi: "Xem chế độ 2D",
      en: "View in 2D",
      fr: "Voir en 2D",
      zh: "查看 2D 模式",
      ko: "2D로 보기",
      ja: "2Dで見る",
    },
  },
  {
    namespace: "ui.mobile.story.spoken-progress",
    context: "Tiến độ điểm khám phá, trình đọc màn hình đọc",
    values: {
      vi: "{current} trên {total} điểm khám phá",
      en: "Point of interest {current} of {total}",
      fr: "Point d'intérêt {current} sur {total}",
      zh: "第 {current} 个探索点，共 {total} 个",
      ko: "탐색 지점 {total}개 중 {current}번째",
      ja: "見どころ {total}件中{current}件目",
    },
  },
];
