# Chế độ dịch của web khách — phương án và sửa lỗi

Người phụ trách: Thắng. Phạm vi: web khách (trang chủ, Bộ sưu tập, chi tiết hiện vật, tham quan 2D/3D, Bài viết). Mobile, CMS và audio nhiều ngôn ngữ để các đợt sau.

## 1. Hiện trạng

Web có 6 ngôn ngữ (vi là nguồn; en, fr, zh, ko, ja). Chữ trên trang đến từ hai nơi:

| Loại chữ | Lấy từ đâu | Thiếu bản dịch thì |
|---|---|---|
| Giao diện (nút, nhãn, thông báo) | `t('ui.key', 'câu tiếng Việt')` → bảng `translations` (CMS, loại `ui`) qua `GET /public/translations?locale=` | Hiện câu tiếng Việt viết trong code |
| Nội dung hiện vật, phòng | Revision đã duyệt, trường `{ vi, en, fr, … }` | Hiện tiếng Việt kèm ghi chú "chưa có bản dịch" (đúng thiết kế) |

Seed (`back-end/src/database/seeds/public-ui-strings*.ts`) là nguồn gốc của mọi chuỗi giao diện. `npm run test:seed` (CI) kiểm mọi `t()` có key trong seed, đủ 6 ngôn ngữ, câu tiếng Việt khớp.

## 2. Lỗi tìm thấy

| # | Lỗi | Khách thấy gì | Mức | Trạng thái |
|---|---|---|---|---|
| 1 | `t()` rơi về câu **tiếng Việt** khi chuỗi CMS đang tải, API lỗi, hoặc DB chưa chạy seed chuỗi mới | Khách Anh/Hàn/Nhật thấy tiếng Việt (nháy lúc mở trang, hoặc cả khu vực mới thêm) | Cao | Sửa ở PR này |
| 2 | 56 chuỗi giao diện **không có trong seed/CMS**: tour có hướng dẫn, tour 2D, câu chuyện hotspot, nút cuộn dock, ô tìm trong phòng 3D, nhãn trang chủ | Admin không sửa/dịch được ở `/admin/translations` | Cao | Sửa ở PR này |
| 3 | Để chữa lỗi 1, nhiều component tự giữ **bảng dịch cứng** trong code (`guidedTourMessages.ts`, `guidedTour2dMessages.ts`, `HotspotStory`, `ArtifactDock`) | Bản dịch nằm hai nơi, Admin sửa CMS không ăn | Trung bình | Sửa ở PR này |
| 4 | Ô tìm trong phòng 3D chỉ có câu Việt/Anh (`locale === 'vi' ? vi : en`) | Khách Pháp/Trung/Hàn/Nhật thấy tiếng Anh | Trung bình | Sửa ở PR này |
| 5 | Key ghép động `` t(`ui.room-search.${key}`) ``, `` t(`ui.guided2d.status.${status}`) `` | Lọt khỏi kiểm tra seed (nguyên nhân của lỗi 2) | Trung bình | Sửa ở PR này + CI chặn |
| 6 | Trang chủ so sánh chữ đã dịch với câu "Xem Danh mục Bộ sưu tập" rồi thay bằng câu Việt khác | Chỉ đúng khi CMS còn đúng câu cũ | Thấp | Sửa ở PR này (key mới `ui.home.cta.view-collection`) |
| 7 | Nút chọn bản thu audio viết cứng `'Tiếng Việt' : 'English'` | Không theo danh sách ngôn ngữ chung | Thấp | Sửa ở PR này (dùng `LOCALES`) |
| 8 | Lỗi 3D/VR được tạo bằng câu tiếng Việt rồi dò ngược ra key (`xrSession`, `roomModelAssets` → `MuseumScene`, `ModelLoadingStatus`) | Đổi câu là mất dịch | Thấp | Đợt 2 |
| 9 | Lần mở trang đầu tiên, khách ngôn ngữ khác vẫn thấy tiếng Việt vài trăm ms trong lúc tải từ điển | Nháy chữ | Thấp | Đợt 2 |
| 10 | Audio/phụ đề chỉ có cột `vi`/`en` trong DB | Không có bản thu fr/zh/ko/ja | — | Ngoài phạm vi (cần migration) |

## 3. Nguyên tắc: tránh fix cứng

1. **Một nguồn chuỗi duy nhất là seed.** Seed nạp vào CMS (`npm run seed:translations`, deploy tự chạy); Admin sửa ở CMS. Component không giữ bảng dịch riêng.
2. **Key viết thẳng**, không ghép động, để CI kiểm được từng chuỗi.
3. **Khi buộc phải đóng gói chữ trong web** (để không phụ thuộc mạng/DB), không viết tay mà **sinh tự động từ seed**: `npm run i18n:export` (back-end) ghi `front-end/src/core/i18n/ui-strings/<ngôn ngữ>.json`. CI báo lỗi nếu file lệch seed. Đây là cách "fix cứng" thuận tiện nhất: vẫn một nguồn, không ai phải sửa hai nơi.
4. Câu tiếng Việt trong `t(key, 'câu Việt')` giữ lại làm dự phòng cuối, CI kiểm khớp seed.

## 4. Thiết kế đã làm (PR này)

Thứ tự lấy chữ của `t()` (`front-end/src/core/i18n/public-locale.tsx`):

```
chuỗi CMS (Admin sửa)  →  từ điển dựng sẵn của ngôn ngữ đang chọn  →  câu tiếng Việt trong code
```

- Từ điển dựng sẵn chỉ có các ngôn ngữ đích (en, fr, zh, ko, ja; ~40–48 KB/ngôn ngữ). Mỗi ngôn ngữ một chunk, chỉ tải ngôn ngữ đang chọn.
- Thêm `public-ui-strings.tour.ts` (56 chuỗi, đủ 6 ngôn ngữ). Bản fr/zh/ko/ja của ô tìm trong phòng và nhãn trang chủ là bản nháp, cần người đọc lại.
- Xoá `guidedTourMessages.ts`, `guidedTour2dMessages.ts` và bảng dịch trong `HotspotStory`, `ArtifactDock`, `ExhibitSearchPanel`.
- `test:seed` thêm 2 kiểm tra: từ điển khớp seed; front-end không có key ghép động.

### Quy trình thêm chuỗi giao diện mới

1. Viết trong code: `t('ui.khu-vuc.ten', 'Câu tiếng Việt')` (key tĩnh).
2. Thêm vào seed đủ 6 ngôn ngữ (`back-end/src/database/seeds/public-ui-strings*.ts`).
3. `cd back-end && npm run i18n:export` rồi commit cả các file JSON.
4. `npm run test:seed` phải xanh. DB dùng chung: `npm run seed:translations` (chỉ thêm chuỗi/ngôn ngữ còn thiếu, không ghi đè bản Admin đã sửa).

## 5. Đợt sau (chưa làm)

1. **Mã lỗi thay câu tiếng Việt** cho lỗi 3D/VR (lỗi 8): service trả `code`, UI dịch theo code.
2. **Hết nháy chữ lần đầu** (lỗi 9): lưu từ điển ngôn ngữ đã chọn vào `localStorage`, hoặc preload chunk trong `index.html` theo ngôn ngữ đã lưu.
3. **Mobile** dùng cùng seed nhưng cơ chế riêng: rà lại theo cùng nguyên tắc.
4. **Audio/phụ đề theo ngôn ngữ** (lỗi 10): bảng `exhibit_audio_tracks(locale, audio, subtitle)` thay cột cố định, cần migration và sửa CMS.
5. Tên bục trưng bày (`ui.slot.*`) chỉ dùng trong CMS, key thừa: dọn khi làm CMS.

## 6. Kiểm chứng

- Back-end: `npm run test:seed`, typecheck, lint.
- Front-end: typecheck, lint, `npm run test:unit` (thêm `public-locale.test.ts`: thứ tự CMS → từ điển → câu Việt).
- E2E liên quan ngôn ngữ: `guided-tour-locale`, `guided-tour-2d`, `guided-tour-core`, `public-ui-translations`, `public-locale`, `public-language`, `homepage-*`, `public-audio`, `shared-exhibit-locale`.
- Thủ công: chọn 한국어, chặn `/api/public/translations` (DevTools → Network → Block) → nút tour, ô tìm trong phòng vẫn tiếng Hàn.

## Câu hỏi mở

- Ai đọc lại bản dịch fr/zh/ko/ja mới (18 chuỗi ô tìm trong phòng + 1 nhãn trang chủ)?
- Có cần chuyển fallback cuối từ tiếng Việt sang tiếng Anh cho khách không phải người Việt không? Hiện giữ tiếng Việt cho thống nhất với nội dung hiện vật.
