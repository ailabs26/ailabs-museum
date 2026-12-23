# Task: Tìm kiếm hiện vật công khai dùng GIN trigram

Người phụ trách: Nguyễn Văn Thắng. Nhánh `perf/be-public-search-trigram`.

## Bối cảnh

`GET /api/rooms/search?q=` lọc bằng ~20 mệnh đề `ILIKE '%q%'` OR với nhau trên tên phòng, bản dịch tên phòng và tên/mô tả
JSONB của revision đang xuất bản. Postgres phải join hết hiện vật rồi giải JSONB + so khớp từng dòng, không dùng được
index nào; `getManyAndCount` còn chạy truy vấn này 2 lần (đếm + trang).

## Thay đổi

- Migration `AddExhibitPublicSearchText1794400000000`:
  - cột generated STORED `exhibit_revisions.public_search_text` = chữ thường của tên + mô tả mọi ngôn ngữ (cả nhánh
    chuỗi thuần), nối bằng U+001F, chỉ revision `approved` (còn lại `NULL`);
  - GIN trigram partial index `IDX_exhibit_revisions_public_search_trgm` (`WHERE state = 'approved'`);
  - ghi biểu thức vào `typeorm_metadata` như TypeORM làm, để `migration:generate` không đòi tạo lại cột.
- Entity `ExhibitRevision`: khai báo cột (`select/insert/update: false`) với `PUBLIC_SEARCH_TEXT_EXPRESSION`.
- `ExhibitsRepository.buildPublicSearchIdQuery`: điều kiện `q` thành hai `IN (subquery)` trên bảng `exhibits`
  (revision qua cột mới — dùng index; phòng quét thẳng vì bảng nhỏ). Bỏ U+001F khỏi `q`.
- Test `public-search-sql.spec.ts`: SQL mới, bỏ U+001F, biểu thức migration ≡ entity và phủ mọi `SUPPORTED_LOCALES`.

## Vì sao cột generated thay vì index biểu thức

Đã thử index biểu thức trước: từ khóa hiếm nhanh, nhưng từ khóa khớp nhiều chậm hẳn (180 → ~1 670 ms) vì planner không có
thống kê cho biểu thức trong partial index nên ước lượng ~10 dòng, chọn index rồi phải recheck (tính lại chuỗi ghép
+ `ILIKE`) ~28 000 dòng. `CREATE STATISTICS` trên biểu thức không cải thiện. Cột thật có thống kê nên planner ước lượng
đúng, recheck chỉ còn `LIKE` trên chuỗi có sẵn.

## Kết quả đo

Postgres 16 tạm, dữ liệu giả: 30 phòng, 30 000 hiện vật, 90 000 revision (mô tả ~400 ký tự × 2 ngôn ngữ).
`searchPublicExhibits` trang 1 × 20, trung vị 7 lần (gồm cả truy vấn đếm và nạp quan hệ):

| `q` | Kết quả | Trước | Sau |
|---|---|---|---|
| `champa` (hiếm) | 18 | 302 ms | 19 ms |
| `Tháp Champa` | 18 | 316 ms | 19 ms |
| `khongcoxyz` (không khớp) | 0 | 283 ms | 8 ms |
| `rồng` (khớp ~75%) | 22 946 | 179 ms | 137 ms |
| `lacquer` (khớp ~75%) | 22 799 | 389 ms | 137 ms |
| `gố` (2 ký tự, không có trigram) | 22 796 | 198 ms | 185 ms |

Dung lượng: bảng `exhibit_revisions` 109 → 142 MB trên dữ liệu giả (cột ~23 MB + index ~10 MB); dữ liệu thật thường chỉ có
`vi`/`en` nên nhỏ hơn. Thêm cột generated STORED ghi lại bảng `exhibit_revisions` lúc chạy migration (khóa ghi ngắn).

## Kiểm chứng ngày 10/12/2026

- Cùng tập id kết quả giữa code cũ và mới cho 18 từ khóa (hoa/thường, có dấu, `đ`, `%`, `_`, `\`, tên phòng, bản dịch).
- `migration:run` / `migration:revert` / `migration:run` trên DB sạch; `migration:generate --dryrun` không báo lệch ở
  `exhibit_revisions` (chỉ 2 lệch default JSONB có sẵn ở `translations`, `partner_api_keys`).
- Back-end: typecheck, lint đạt; `npm test` 2679/2679 (skipped 0, cancelled 0) với Postgres tạm.
