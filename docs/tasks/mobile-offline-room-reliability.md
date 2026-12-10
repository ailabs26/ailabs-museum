# Mobile: bản địa hóa và độ tin cậy khi tải phòng offline

Issue: #275 · WBS: MOB-E12-01/02, MC-11 · Nhánh: `fix/mob-offline-room-i18n` · Baseline: `dev@69faa95`

## Phạm vi

Phạm vi tải offline vẫn như cũ: **nội dung phòng (react-query, đã persist) + mô hình GLB**. Ảnh và audio không
được tải trước, và UI giờ nói rõ điều này (nhãn "Đã tải phòng và mô hình 3D…", gợi ý trợ năng của nút tải).
Không đổi query keys, feature flag `offlinePrefetch` hay cache policy của `glbCache`.

## Thay đổi

| Phần | Trước | Sau |
|------|-------|-----|
| `room-prefetch.ts` | Ném/trả chuỗi tiếng Việt thô (kể cả `error.message` của loader) | Trả mã lỗi: `PrefetchResult.reason` (`network`/`storage`/`server`/`invalid`/`unknown`) và `OfflinePrefetchError('too-large', requiredBytes, maxBytes)` |
| `OfflineRoomButton.tsx` | Hardcode VI; hiện `cause.message` thô | 16 khóa `ui.mobile.offline.*` dạng literal; lỗi lưu dạng dữ liệu, dịch lúc render (đổi locale thì chữ đổi theo); lỗi không rõ nguồn → câu thân thiện |
| Bấm đúp | Chạm thứ hai rơi vào nút Hủy (cùng vị trí) → tự hủy lần tải vừa bắt đầu | Chặn `start` khi đang chạy, bỏ qua Hủy trong `CANCEL_GUARD_MS` (400ms) đầu |
| Callback cũ | `setError` của kết quả "thiếu model" không kiểm owner | Mọi cập nhật state đi qua `owns()`: chỉ lần tải hiện tại, chưa bị hủy/unmount |
| `OfflineBanner.tsx` | Hardcode VI | `t('ui.mobile.offline.banner', …)`; bản dịch đã persist nên dùng được khi mất mạng |
| Seed | — | 16 khóa × 6 locale trong `public-ui-strings.ts`; hai file được thêm vào guard `MOBILE_VISITOR_FILES` |

## Kiểm thử

| Kiểm tra | Kết quả |
|----------|---------|
| `mobile`: `npm run typecheck`, `eslint` (các file đã sửa) | PASS |
| `mobile`: `npx jest` (toàn bộ) | PASS: 618 passed, 2 skipped (có sẵn) |
| `back-end`: `npm run test:seed` (guard seed ↔ chữ dự phòng, đủ 6 locale, khớp tham số) | PASS 17/17 |
| Ca mới: double-tap, hủy rồi tải lại khi lần cũ lỗi muộn, unmount giữa chừng, thiếu model có lý do đã dịch, vượt hạn mức có dung lượng, không lộ lỗi kỹ thuật, banner theo locale | PASS (Jest) |
| Room offline sau restart, LRU eviction, mất mạng thật giữa lúc tải, đọc thử bằng VoiceOver/TalkBack | **PENDING_DEVICE**: cần build native (#268) |
| Bản dịch fr/zh/ko/ja | Bản nháp, cần người duyệt ở `/admin/translations` |

## Còn lại

- QA native theo các mục PENDING_DEVICE ở trên khi #268 có build.
- Copy/theme cần TV3 xác nhận; hợp đồng GLB theo #279 (không đổi trong task này).
- Môi trường dùng chung cần chạy `npm run seed` (hoặc `db:deploy`) để nạp các khóa mới.
