# Task: Giảm CSS chặn render và tự host font cho trang khách

Người phụ trách: Nguyễn Văn Thắng. Nhánh `perf/fe-css-fonts`.

## Bối cảnh

- `main.tsx` import cả `@mantine/core/styles.css`: trang khách phải tải CSS của mọi component Mantine (Table, Stepper,
  Tooltip… chỉ admin dùng) trước khi vẽ: 254 kB (40,4 kB gzip), chặn render.
- `index.html` nạp stylesheet Google Fonts (2 họ, 8 độ đậm) đồng bộ: thêm request chặn render tới domain ngoài và 2 lần
  kết nối mới trước khi vẽ chữ.

## Thay đổi

- CSS Mantine tách theo nơi dùng, dùng bản `.layer.css` (`@layer mantine`):
  - `src/app/mantine-styles-public.ts`: nền + component trang khách/layout chung dùng, import trong `main.tsx`.
  - `src/app/mantine-styles-admin.ts`: component chỉ admin dùng, import trong `AdminLayout` và `LoginPage` (2 entry lazy
    của admin), đi theo chunk admin.
  - Có layer nên CSS app (không layer) luôn thắng Mantine bất kể chunk nào tải trước/sau. Thứ tự file giữ như
    `styles.css` gốc; Popover/Flex/FloatingIndicator thuộc phần nền nên luôn ở nhóm công khai (dropdown Combobox mang cả
    class Popover, cần Popover đứng trước).
  - `@mantine/dates/styles.css` (AuditPage) và `@mantine/notifications` chuyển sang bản `.layer.css` cho cùng layer.
  - `npm run check:mantine-css`: build có manifest vào thư mục tạm, đối chiếu class `m_xxxxxxxx` mà các chunk tham chiếu
    với 2 danh sách; thiếu file thì thoát mã 1. Chạy lại khi dùng component Mantine mới.
- Font tự host bằng `@fontsource-variable/inter` và `@fontsource-variable/plus-jakarta-sans` (OFL), khai báo trong
  `src/styles/fonts.css`:
  - Giữ tên họ `Inter` / `Plus Jakarta Sans` nên font stack hiện có không đổi.
  - Variable font, chỉ subset latin, latin-ext, vietnamese; `font-display: swap`.
  - vietnamese khai báo sau latin-ext để ă/đ/ơ/ư lấy từ file vietnamese (~10 kB) thay vì kéo latin-ext (Inter 85 kB).
  - Bỏ `preconnect` + stylesheet Google Fonts khỏi `index.html`. `tour.html` trước đây không nạp font ngoài, nay dùng chung
    font tự host qua `main.tsx`.

## Kết quả đo (build local)

| | Trước | Sau |
|---|---|---|
| CSS chặn render (`main-*.css`) | 254 kB / 40,4 kB gzip | 166 kB / 25,9 kB gzip |
| Request chặn render tới domain ngoài | 1 (+2 preconnect) | 0 |
| Font trang tiếng Việt (ước tính, 2 họ × latin + vietnamese) | Google Fonts, 8 độ đậm tĩnh | ~94 kB woff2 |

CSS admin (~58 kB) nằm trong chunk lazy, chỉ tải khi vào `/admin`. Chưa đo LCP/FCP trên thiết bị thật.

## Kiểm chứng ngày 10/12/2026

- Front-end: typecheck, lint đạt; vitest 444/444; `npm run check:mantine-css` đạt (38 file công khai, 27 file admin);
  thử bỏ Tooltip khỏi danh sách admin → script báo thiếu đúng file.
- Playwright (fixture API, toàn bộ 645 test): 600 đạt, 17 lỗi, 18 bỏ qua, 10 không chạy. Không lỗi nào do thay đổi này:
  - 14 lỗi tái hiện y hệt trên `dev` gốc (worktree tách riêng, cùng spec): `exhibit-preview` reflow (bộ lọc `/media/`
    khớp file nguồn trên dev server), `museum-hotspots` chạm, `museum-switching`, `museum-tour` HTML entry,
    `public-language`, `room-mapping`, `tour-exhibit-deep-link`, `visitor-regression` reflow, `museum-navigation` Shift,
    và 5 test `setViewportSize` bị từ chối do cửa sổ trình duyệt đang phóng to (`museum-audit`, `museum-hotspot-storytelling`,
    `museum-navigation` ×2, `museum-tour` resize).
  - 2 lỗi chập chờn: `audio-player` retry (`dev` lỗi 1/6, nhánh đạt 6/6 khi chạy riêng), `moderation-keyboard` (chạy riêng
    đạt 3/3).
  - 1 lỗi môi trường: `asset-pipeline` wasm thiếu gói `@gltf-transform/core` trong `tools/asset-pipeline`.
- Chưa so ảnh chụp giao diện trước/sau; độ tin cậy về hiển thị dựa trên bộ Playwright trên.
