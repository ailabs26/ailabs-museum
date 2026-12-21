# Task: Dịch toàn bộ trang Client

Người phụ trách: Nguyễn Văn Thắng.

## Bối cảnh

Nội dung hiện vật đã có 6 ngôn ngữ, nhưng chữ giao diện trang Client và tên phòng vẫn chỉ có tiếng Việt.

## Bản dịch phòng (`feat/room-translations`)

- Migration `AddRoomTranslations` thêm `rooms.translations` (jsonb). `name`, `description` vẫn là tiếng Việt, dữ liệu cũ không đổi.
- Form phòng ở CMS có phần "Bản dịch". Phòng không có revision nên lưu là có hiệu lực ngay, có `@Audit` như trước.
- API công khai và đối tác nhận `?lang=`, xem `docs/architecture/06-api-contract.md`.
- Front-end dịch trong `useMuseumRooms` bằng `select`, nên đổi ngôn ngữ không tải lại dữ liệu.

## Nền tảng dịch giao diện (`feat/public-ui-i18n-core`)

- `t(key, chữ dự phòng, params?)` thay `{name}` trong chuỗi. Mọi ngôn ngữ, kể cả tiếng Việt, đọc từ `/public/translations`; chưa tải xong hoặc lỗi thì dùng chữ dự phòng.
- Chuỗi nằm ở `back-end/src/database/seeds/public-ui-strings.ts`. `npm run seed:translations` chỉ đụng bảng `translations`: thêm key thiếu, điền ngôn ngữ còn thiếu, không ghi đè bản Admin đã sửa.
- `public-ui-strings.spec.ts` chặn lệch: mọi `t('ui.x', 'chữ')` phải có trong seed với `vi` trùng chữ dự phòng, đủ 6 ngôn ngữ, tham số giống nhau.
- Thêm chuỗi mới: gọi `t()` trong code, thêm dòng vào seed, chạy `seed:translations`.

## Các trang khách (`feat/public-ui-i18n-pages`)

- Dịch bộ sưu tập, chi tiết hiện vật, công cụ khách (so sánh, ghi chú, đã xem, cỡ chữ, yêu thích), báo nội dung, `AudioPlayer`, ghi công media và nút sáng tối.
- Component dùng chung với admin dùng `usePublicT()`: không cần provider, ở admin hiện chữ dự phòng.
- Lỗi từ service viết bằng tiếng Việt: `usePublicErrorText()` giữ câu chi tiết khi xem tiếng Việt, ngôn ngữ khác hiện câu chung đã dịch.
- `MediaPreview` chỉ dùng ở admin nên không dịch.

## Tour 3D (`feat/public-ui-i18n-tour`)

- Dịch `MuseumPage`, `MuseumScene` và các panel tour, gồm cả chữ vẽ trên canvas trong cảnh 3D (bảng tên hiện vật, bảng VR). react-three-fiber 8 tự truyền context vào `<Canvas>` nên `usePublicT()` dùng được bên trong.
- Thông báo VR sinh ở `xrSession` (không có React): giữ nguyên, tra bảng `key`/`label` lúc hiển thị.
- Dịch thêm khung ảnh thay thế (`ExhibitPreview`) và màn hình lỗi chung (`ErrorBoundary`).
- Không dịch: `MuseumAuditPanel` (công cụ đo cho dev), nút "Enter VR"/"Exit VR" (vốn là tiếng Anh ở mọi ngôn ngữ).
- Đổi ngôn ngữ khi đã chọn hiện vật: hiện vật đang chọn và mô hình giữ nguyên (theo id và checksum); nếu người dùng chưa di chuyển, camera có thể lấy nét lại đúng hiện vật đó. Khi tour mở toàn màn hình thì không đổi được ngôn ngữ.

## Bổ sung chỗ còn sót (`fix/public-i18n-gaps`)

- Tiêu đề tab theo trang và ngôn ngữ (`usePageTitle`), mô tả trang theo ngôn ngữ (`usePageDescription`). `index.html` vẫn giữ tiếng Việt cho lần tải đầu.
- Lỗi tải mô hình 3D từ `roomModelAssets` dịch lúc hiển thị bằng bảng `key`/`label`.
- Ảnh kỷ niệm trong tour: chữ in trên ảnh và định dạng ngày theo ngôn ngữ.
- Nhãn khung 3D cho trình đọc màn hình theo ngôn ngữ.
- Xóa `sampleDisplays.ts` (không còn dùng).
- Thêm chuỗi mới: xem quy trình ở mục dưới (đã thay cách cũ "chỉ sửa seed").

## Chế độ dịch không rơi về tiếng Việt (`fix/fe-public-i18n`)

Phương án và danh sách lỗi: `docs/plans/261219-2109-public-translation-mode/plan.md`.

- `t()` lấy chữ theo thứ tự: chuỗi CMS → từ điển dựng sẵn của ngôn ngữ đang chọn → câu tiếng Việt trong code. Trước đây CMS
  đang tải, API lỗi hoặc DB chưa seed chuỗi mới thì khách nước ngoài thấy tiếng Việt.
- Từ điển dựng sẵn `front-end/src/core/i18n/ui-strings/<en|fr|zh|ko|ja>.json` sinh từ seed bằng `npm run i18n:export`
  (back-end), không viết tay. Mỗi ngôn ngữ một chunk, chỉ tải ngôn ngữ đang chọn.
- Seed thêm `public-ui-strings.tour.ts` (56 chuỗi tour có hướng dẫn, tour 2D, câu chuyện hotspot, nút cuộn dock, ô tìm trong
  phòng 3D, nhãn trang chủ) để Admin sửa được ở `/admin/translations`.
- Xóa bảng dịch cứng trong code: `guidedTourMessages.ts`, `guidedTour2dMessages.ts`, bảng trong `HotspotStory`,
  `ArtifactDock`, `ExhibitSearchPanel`. Ô tìm trong phòng 3D có đủ 6 ngôn ngữ (trước chỉ Việt/Anh).
- Bỏ key ghép động (`` t(`ui.room-search.${key}`) ``…); trang chủ dùng key mới `ui.home.cta.view-collection` thay vì so chữ
  đã dịch; nút chọn bản thu audio lấy tên ngôn ngữ từ `LOCALES`.
- `test:seed` thêm 2 kiểm tra: từ điển khớp seed; front-end không có key `t()` ghép động.
- Thêm chuỗi mới: `t('ui.khu-vuc.ten', 'Câu Việt')` (key tĩnh) → thêm vào seed đủ 6 ngôn ngữ → `cd back-end && npm run
  i18n:export` → commit cả JSON → `npm run test:seed` xanh.
- Chưa làm (đợt 2): mã lỗi thay câu tiếng Việt cho lỗi 3D/VR; nháy tiếng Việt lần mở trang đầu; audio/phụ đề fr/zh/ko/ja.
- Bản fr/zh/ko/ja của 18 chuỗi ô tìm trong phòng và nhãn trang chủ là bản nháp, cần người đọc lại.

### Kiểm chứng ngày 20/12/2026

- Back-end: `test:seed` 19/19, typecheck, lint đạt. Chạy lại `i18n:export` không đổi file JSON.
- Front-end: typecheck, lint đạt; `test:unit` 499/499.
- E2E (Chromium kèm Playwright, máy local): chạy 20 spec liên quan ngôn ngữ, tour, bộ sưu tập, chi tiết, audio; sau đó chạy lại
  các spec đã sửa cùng `public-foundation`, `room-translations`, `exhibit-qr-codes`, `exhibit-translations`.
  - 18 test đỏ vì test viết theo hành vi cũ: CMS giả thiếu key thì giao diện rơi về tiếng Việt, test tìm nhãn tiếng Việt
    sau khi đã chọn ngôn ngữ khác. Đã sửa test: helper `tests/fixtures/uiText.ts` lấy chữ từ chính từ điển dựng sẵn
    (`uiText`) và nhãn ô ngôn ngữ ở mọi ngôn ngữ (`LANGUAGE_LABEL`), không chép tay bản dịch. Sau khi sửa đều xanh.
  - Còn đỏ trên máy, đỏ y hệt trên code `dev` chưa sửa: `collection-redesign` :131 :179, `collection` :102 :308,
    `exhibit-detail` D02, `public-language` "trang chi tiết hiện vật…", `public-foundation` (đếm 3 link điều hướng, cuộn về
    đầu trang), `museum-hotspot-storytelling` :409 (đổi kích thước cửa sổ khi toàn màn hình, chỉ lỗi ở Chromium local).

