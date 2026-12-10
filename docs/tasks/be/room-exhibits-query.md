# Task: Tăng tốc API phòng kèm hiện vật (`GET /api/rooms/:slug`)

Người phụ trách: Nguyễn Văn Thắng. Nhánh `perf/be-room-exhibits-query`.

## Bối cảnh

`ExhibitsService.roomWithExhibits` → `ExhibitsRepository.findByRoom` nạp hiện vật đã xuất bản của phòng bằng một câu
LEFT JOIN: revision + 6 slot media (many-to-one) + `hotspots` (one-to-many). Hotspots nhân số dòng: mỗi dòng lặp lại
cả `content` JSONB và 6 bản ghi media. `findByRoom` còn dùng cho API đối tác và danh sách model công khai.

## Đo trước khi sửa

Postgres 16 tạm; 3 phòng 30/100/300 hiện vật, mỗi hiện vật 3 revision, 6 media, 6 hotspot/revision. Trung vị 9 lần.

- Phòng 300: SQL chỉ ~17 ms thực thi + ~5 ms lập kế hoạch nhưng `findByRoom` mất 125 ms: 1 800 dòng × ~5,6 kB
  (~10 MB) phải truyền rồi TypeORM dựng entity.
- Đã thử `relationLoadStrategy: 'query'` (TypeORM tự tách truy vấn theo quan hệ): **chậm hơn** (phòng 300: 721 ms)
  vì ghép kết quả các truy vấn ở JS tốn kém → không dùng.
- Bảng `hotspots` không có index trên FK `revision_id`.

## Thay đổi

- `findByRoom`: join revision + media như cũ (không nhân dòng); hotspots nạp bằng **một** truy vấn
  `revision_id IN (...)` rồi gắn vào từng revision (không có → `[]`). Mapper vẫn tự sắp hotspot theo `displayOrder, id`.
- Migration `AddHotspotsRevisionIndex1794500000000` + `@Index` trên entity: `IDX_hotspots_revision_order
  (revision_id, display_order)` — có ích cho cả chi tiết CMS, xóa hotspot theo revision, kiểm tra FK khi xóa revision.
- Test `exhibits-repository.spec.ts`: TC-E002 theo quan hệ mới; thêm TC-E002b (gắn đúng revision, rỗng → `[]`),
  TC-E002c (phòng trống → không truy vấn hotspots).

## Kết quả

| Phòng | Trước | Sau |
|---|---|---|
| 30 hiện vật | 17,9 ms | 10,2 ms |
| 100 hiện vật | 44,8 ms | 20,2 ms |
| 300 hiện vật | 125,1 ms | 41,4 ms |

JSON đầu ra của mapper giống hệt trước/sau (so sha1) cho cả 3 phòng.

## Không làm

- **Cache theo phòng + ngôn ngữ:** sau thay đổi, phần DB chỉ còn 10–40 ms; cache trong bộ nhớ phải xóa đúng lúc ở rất
  nhiều luồng ghi (publish/ẩn/sắp xếp/xóa hiện vật, sửa phòng, media) để giữ BR-22 (thay đổi có hiệu lực ngay), và
  không dùng chung được khi chạy nhiều instance. Chưa đáng rủi ro.
- **Kích thước JSON:** dữ liệu giả cho ~12 kB/hiện vật (3,7 MB/phòng 300). Nếu phòng thật lớn, nên xem lại payload
  (nén ở proxy, bỏ trường không dùng) — đổi hợp đồng API nên để task riêng.

## Kiểm chứng ngày 10/12/2026

- Back-end: typecheck, lint đạt; `npm test` 2679/2679 (skipped 0, cancelled 0) với Postgres tạm.
- `migration:run` / `migration:revert` / `migration:run` đạt; `migration:generate --dryrun` không báo lệch ở `hotspots`.
