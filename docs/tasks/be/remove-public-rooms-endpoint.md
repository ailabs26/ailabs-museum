# Task: Gỡ endpoint trùng `/api/public/rooms`

Người phụ trách: Nguyễn Văn Thắng. Nhánh `refactor/remove-public-rooms-endpoint`.

## Bối cảnh

Có hai bộ API phòng công khai làm cùng việc:
- `GET /api/rooms`, `GET /api/rooms/:slug` (`ExhibitsController`): web và mobile đang dùng, có `Cache-Control: no-cache`.
- `GET /api/public/rooms`, `GET /api/public/rooms/:slug` (`PublicRoomsController`): không có `Cache-Control`, không nơi nào
  gọi. Front-end chỉ còn 2 hàm service bỏ không, mobile chưa từng gọi (kể cả lịch sử git). Riêng route này trả
  `exhibitsCount` đếm cả hiện vật đang ẩn, tức lộ số hiện vật chưa công khai (đã ghi ở `rooms-crud.md`).

`rooms-crud.md` đã ghi "Nên gộp về một".

## Thay đổi

- Back-end: xóa `PublicRoomsController`, `RoomsService.getPublicList` / `getPublicBySlug`, `RoomsRepository.findActiveBySlug`
  cùng test của chúng.
- `findPublicRooms` (dùng cho `GET /api/rooms` và sitemap) bỏ câu đếm hiện vật theo phòng vì không nơi gọi nào đọc
  `exhibitsCount`.
- Front-end: xóa `roomsService.getPublicList` / `getPublicBySlug` (không dùng).
- k6 `public-visitor.js`: bỏ 2 hành vi `public_rooms_*`, dồn trọng số vào `rooms_list` (28) và `room_detail` (32). Kết quả k6
  cũ không so trực tiếp được.
- Tài liệu: `docs/api/openapi.json` (chỉ gỡ 2 path), `05-security-rbac`, `06-api-contract`, `08-usecase-and-diagrams`,
  `be/06-rooms-module`, `public-api-rate-limit`, `be/k6-api-load`, `be/rooms-crud`, k6 README. Báo cáo/bằng chứng lịch sử giữ nguyên.

## Kiểm chứng ngày 10/12/2026

- Back-end: lint, typecheck đạt; `npm test` với Postgres tạm (`CORE/MEDIA_TEST_DATABASE_URL`) 2616/2616, skipped 0, cancelled 0.
- Front-end: typecheck, lint đạt; vitest 444/444.
- Chạy server thật trên DB tạm: `GET /api/public/rooms` và `/api/public/rooms/:slug` → 404; `GET /api/rooms` và
  `/api/public/sitemap.xml` → 200.

## Lưu ý

- Thay đổi phá vỡ với client ngoài (nếu có) gọi `/api/public/rooms*`. Không tìm thấy client nào trong repo; đối tác dùng
  `/api/partner/v1/*`.
- `docs/api/openapi.json` vốn đã lệch so với server (vd. thiếu `/translations/stats`); lần này chỉ gỡ 2 path, chưa sinh lại cả file.
