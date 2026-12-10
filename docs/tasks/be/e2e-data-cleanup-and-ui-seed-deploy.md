# Task: Dọn dữ liệu kiểm thử trên DB dùng chung và tự nạp chuỗi giao diện khi deploy

Người phụ trách: Nguyễn Văn Thắng. Nhánh `fix/e2e-data-cleanup-and-ui-seed`.

## Bối cảnh

- Trang Client hiện 6 phòng "Phòng Thử Nghiệm E2E …". Nguồn: `front-end/scripts/e2e-cms-workflow.mjs`
  (`npm run test:e2e:cms`) tạo phòng, hiện vật, media, báo cáo **thật** qua API. Back-end chạy ở localhost vẫn
  nối DB dùng chung, nên chặn theo URL API không đủ. Bước dọn chỉ ẩn hiện vật, còn phòng để nguyên.
- Các spec Playwright `tests/cms-e2e-*.spec.ts` dùng API giả lập (`page.route`), không ghi DB, nên không cần sửa.
- Sau khi merge FE thêm khóa `t()` mới, phải chạy tay `seed:translations` trên DB, nếu không khách thấy tiếng Việt.
  `public-ui-strings.spec.ts` (kiểm khóa FE ↔ seed) không chạy trong CI: khóa `ui.page.loading` (PR lazy-load trang
  công khai) đã lọt khỏi seed.

## Thay đổi

- `e2e-cms-workflow.mjs`: từ chối chạy (mã 2) nếu không có `E2E_DISPOSABLE_DB=1`. Bước TC-15 ẩn hiện vật (nếu còn
  hiện) và đặt phòng `archived` (BR-20 chặn xóa phòng/hiện vật đã xuất bản), và báo FAIL nếu dọn không xong.
- `seedPublicUiStrings(..., { dryRun })` + `npm run check:translations`: chỉ đếm, thoát mã 1 khi DB thiếu key/ngôn ngữ.
- `npm run db:deploy` = `migration:run && seed:translations`, ghi vào README back-end và
  `docs/architecture/be/03-database-migrations-and-seeds.md`.
- Seed thêm `ui.page.loading` đủ 6 ngôn ngữ; CI back-end chạy `npm run test:seed`.

## Kiểm chứng

| Kiểm tra | Kết quả |
|---|---|
| `npm run test:seed` | 17/17 pass (trước khi thêm khóa: fail "thiếu trong seed: ui.page.loading") |
| Postgres tạm (localhost): `migration:run` → `check:translations` | "403 key chưa có", exit 1 |
| `db:deploy` → `check:translations` | thêm 403; "Chuỗi giao diện đủ (403 key)", exit 0 |
| `node scripts/e2e-cms-workflow.mjs` không đặt cờ | từ chối, exit 2 |
| `npm run typecheck`, ESLint các file sửa | sạch |

## Không làm

- Không có cấu hình deploy trong repo (chỉ có CI), nên chưa gắn `db:deploy` vào pipeline thật. Người deploy chạy lệnh
  này trước `start:prod`.
- Không chạy `db:deploy` trong CI: các integration test dùng chung DB CI và tự dựng lược đồ, dễ xung đột với migration.
