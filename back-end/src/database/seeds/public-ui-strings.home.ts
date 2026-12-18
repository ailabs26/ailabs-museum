/** Chuỗi giao diện dải trưng bày trang chủ (lọc theo phòng). Bản dịch là bản nháp, Admin sửa ở /admin/translations. */
import type { PublicUiString } from './public-ui-strings';

export const HOME_GALLERY_UI_STRINGS: PublicUiString[] = [
  {
    namespace: "ui.home.gallery.categories",
    context: "Trang chủ — nhãn hàng nút lọc dải ảnh theo phòng",
    values: {
      vi: "Khám phá theo phòng",
      en: "Explore by gallery",
      fr: "Explorer par salle",
      zh: "按展厅浏览",
      ko: "전시실별로 보기",
      ja: "展示室ごとに見る",
    },
  },
  {
    namespace: "ui.home.gallery.all",
    context: "Trang chủ — nút xem ảnh của mọi phòng",
    values: {
      vi: "Tất cả",
      en: "All",
      fr: "Tout",
      zh: "全部",
      ko: "전체",
      ja: "すべて",
    },
  },
];
