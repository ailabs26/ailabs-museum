# Bằng chứng kiểm thử ngày 13/12/2026

Máy Linux amd64, 16 CPU logic, RAM 13 GiB, Docker Engine 29.7.2, Compose 5.5.0, PostgreSQL Docker 16.16. Node 24.24.0 dùng cho kiểm tra ứng dụng và runtime cuối. Lượt Playwright khảo sát đầu dùng Node 26 có sẵn. Dùng Chrome headless, SwiftShader và API giả trừ smoke Docker. Không dùng DB chia sẻ. Chỉ chạy các migration hiện có trên DB Docker tạm theo phê duyệt.

Lệnh trong thư mục ứng dụng tương ứng. BE là back-end, FE là front-end. Các biến URL test của BE trỏ duy nhất tới container tạm qua loopback, ba khóa và mật khẩu được sinh lúc chạy. Không cộng chồng lượt chạy lại.

| Kiểm thử | Lệnh | Kỳ vọng | Thực tế | Trạng thái |
|---|---|---|---|---|
| Cấu hình | `make validate` | Dev/prod hợp lệ, shell và Node parse được | Hai config -q và kiểm tra cú pháp exit 0 | PASS |
| Workflow | `actionlint .github/workflows/*.yml` | Không có lỗi | 1.7.9 exit 0 | PASS |
| Dockerfile | `hadolint - < back-end/Dockerfile`, lặp cho FE | Không có lỗi | 2.12.0 exit 0 cả hai | PASS |
| Shell | `shellcheck -S warning start.sh deploy/scripts/*.sh deploy/tests/*.sh back-end/tools/db/backup*.sh` | Không có cảnh báo hoặc lỗi | 0.11.0 exit 0. Cấp info có khuyến nghị trên script DB sẵn có | PASS |
| Caddy | `AURA_DOMAIN=museum.example.com caddy validate --adapter caddyfile --config deploy/Caddyfile` | Cấu hình hợp lệ | Valid configuration, có nhắc định dạng | PASS |
| BE build | `npm run typecheck && npm run lint && npm run build` | Exit 0 | Qua cả ba bước | PASS |
| BE unit và tích hợp | `npm test` | Kiểm tra cả DB thật cô lập | 2.626 qua, 0 lỗi, 0 bỏ qua | PASS |
| BE seed | `npm run test:seed` | Không phá RBAC, seed đúng | 17 qua | PASS |
| BE coverage lõi | `npm run test:coverage` | Tối thiểu 80% mỗi cột | Dòng 92,99%, nhánh 95,86%, hàm 97,82% | PASS |
| FE build | `npm run typecheck && npm run lint && npm run build` | Exit 0 | Qua, có chunk GLB trên 500 kB | PASS |
| FE unit | `npm run test:unit` | Không lỗi | 462 qua trong 72 file | PASS |
| E2E khảo sát | `PLAYWRIGHT_CHANNEL=chrome npx playwright test audio- guided-tour-2d tour-2d-fallback museum-xr` | Không lỗi | Lượt đầu 65 qua, 2 live bỏ qua, 4 timeout XR | FAIL |
| E2E chạy lại XR | `PLAYWRIGHT_CHANNEL=chrome PLAYWRIGHT_PREVIEW=1 npx playwright test museum-xr-disconnect.spec.ts:186 museum-xr-disconnect.spec.ts:206 museum-xr.spec.ts:30 museum-xr.spec.ts:68` | Kiểm tra lại cả bốn ca lỗi | 6 qua, gồm 2 biến thể bổ sung | PASS |
| CMS và audio với API giả | `PLAYWRIGHT_PREVIEW=1 PLAYWRIGHT_CHANNEL=chrome npx playwright test cms- admin- exhibit-deletion-policy exhibit-translations room-translations public-ui-translations exhibit-qr-codes modal-responsive-focus moderation-queue readonly-drawer-focus public-audio public-image-audio --workers=3` | Không lỗi | 140 qua, 1 live bỏ qua, 3,9 phút | PASS |
| Hai spec nhập /src | `CI=1 npx playwright test exhibit-edit-persistence exhibit-hide-policy` | Không lỗi | 22 qua trên dev server | PASS |
| Camera tour 3D và GLB | `PLAYWRIGHT_PREVIEW=1 PLAYWRIGHT_CHANNEL=chrome npx playwright test guided-tour-camera.spec.ts:27 guided-tour-camera.spec.ts:133 museum-glb.spec.ts:13` | Chuyển điểm, tạm dừng khi mất context, xử lý GLB lỗi | Cả 3 ca qua trong lượt preview gồm 5 ca, 2 ca fixture lỗi ghi bên dưới | PASS |
| Fixture âm thanh và guided tour | `PLAYWRIGHT_CHANNEL=chrome npx playwright test audio-player guided-tour-core` | Mở được HTML kiểm thử và giữ trạng thái tour | 22 qua trong 47,1 giây trên Vite dev | PASS |
| Trọn sáu shard 3D | `npx playwright test museum- '/tour-' public-tour- 'guided-(?!tour-core)' --shard=N/6` với N từ 1 đến 6 | Đủ các shard CI | Chỉ chạy nhóm mục tiêu gồm guided 2D, fallback, XR, camera và GLB | NOT RUN |
| Dữ liệu live, kính XR | `MUSEUM_LIVE_TEST=1 npx playwright test public-image-audio-live tour-2d-fallback-live`, thử kính | Thiết bị và nội dung thật | Thiếu môi trường dữ liệu phù hợp và thiết bị | BLOCKED |
| Mobile | `npm run typecheck && npm run lint && npm test -- --ci --maxWorkers=2` | Không lỗi | Bản cài sạch qua 954 test, 168 suite | PASS |
| Hermes | `EXPO_PUBLIC_API_URL=http://localhost:3001/api npm run perf:bundle` | Mỗi nền tảng ≤ 4 MB | Android 3,76 MB, iOS 3,76 MB | PASS |
| Maestro native | `bash maestro/run-ci.sh android` và iOS | Emulator và simulator hoạt động | Chưa có môi trường native tương ứng | BLOCKED |
| Image | `docker build -t aura-check-back-end:local back-end` và tương tự với front-end | Tạo cả hai image | Build cuối có cache 9 giây và 15 giây | PASS |
| Native module | `docker run --rm aura-check-back-end:local node -p "require('sharp').versions.sharp"` | Nạp được libvips | sharp 0.34.5, UID 65532 | PASS |
| Stack Docker | `BROWSER_SMOKE=1 bash deploy/tests/smoke.sh` | Khởi động, điều hướng, CMS và API | 12 giây sau bước seed, Chrome refresh /, /admin/login, /collection, /tour và mở canvas WebGL | PASS |
| Migration JS và quyền | Cùng lệnh smoke | TypeORM JS không cần ts-node, bảo vệ CMS | Login, cookie flags, 401 trước login, 404 Swagger, tạo phòng, 5 hiện vật, hai UID khác 0 | PASS |
| Media | Cùng lệnh smoke | Không công khai draft, đúng byte và header | GLB/MP3/VTT/PNG từ chối URL thiếu chữ ký, 206 bytes=0-15, no-store, tải đủ khớp từng byte | PASS |
| Vòng đời | Cùng lệnh smoke | Readiness theo DB, giữ dữ liệu | Restart, force-recreate, tải lại 4 file, pause PG trả live 200 và ready 503, unpause phục hồi | PASS |
| Log và filesystem | Cùng lệnh smoke | Không có mẫu bí mật đã kiểm tra | Không thấy ba khóa, Bearer, URI DB hay sig trong log, không có .env hoặc src ở thư mục app | PASS |
| Mô phỏng phát hành | `bash deploy/tests/release.sh` | Chặn cấu hình sai, sai digest, pull/migration lỗi, unhealthy, smoke lỗi | Exit 0, backup trước migration, lùi bản tự động và thủ công | PASS |
| Rollback Docker | `bash deploy/tests/rollback.sh` | Lỗi API khôi phục đúng image | 502 khi đổi nhầm image, khôi phục API và HTTP thành công. Mô phỏng GHCR, label, preflight và TLS | PASS |
| Sao lưu DB | `bash back-end/tools/db/backup.sh` và `sha256sum -c -- *.sha256` trong thư mục bản sao | Đọc được danh mục bản sao và xác minh checksum | Bản sao 60 KiB, 134 mục, checksum khớp. Dùng công cụ PostgreSQL trong Docker với DB tạm | PASS |
| Phục hồi DB | `SCALE=2 bash back-end/tools/db/backup-restore-drill.sh` | Đúng checksum, schema, marker | 11.755 dòng, 20 bảng, 19 migration, 28 test sau restore qua | PASS |
| Supabase thật | Preflight, upload và phục hồi object trên staging | Bucket private và DB xác thực TLS | Thiếu staging được phép sử dụng | BLOCKED |
| npm audit | `npm audit --audit-level=high` trong mỗi app | Không có high/critical | BE 12/0, FE 4/2, mobile 14/1 theo thứ tự high/critical | FAIL |
| Trivy | `bash deploy/scripts/scan-images.sh` | Không có high/critical | Backend 15 High, 0 Critical, frontend 0/0 | FAIL |
| Gitleaks | `gitleaks dir /repo --redact --no-banner` trên cây nguồn sạch | Không có phát hiện | 8 cảnh báo trong tài liệu và fixture, chờ phân loại | FAIL |
| GitHub/GHCR, SSH, HTTPS | Run workflow CI | Đẩy digest và kích hoạt trên VPS | Chưa có duyệt push hoặc deployment. Đọc package trả 404 | BLOCKED |

## Điều tra và kết quả đo

- Sau khi cập nhật cross-spawn trong lockfile, đã chạy lại trên bản cài sạch của ba ứng dụng. Cả ba qua typecheck và lint. Hai ứng dụng web qua build, mobile qua kiểm tra bundle. Số test trong bảng lấy từ lượt hồi quy cuối. Lượt lặp backend dùng `TS_NODE_TRANSPILE_ONLY=1` sau typecheck riêng. Lượt đầu và kiểm tra coverage dùng cấu hình mặc định.
- Hai ca guided-tour-core bị timeout trên preview vì HTML trong tests/fixtures chỉ có trên Vite dev. CI chạy riêng nhóm này và audio-player trên dev. Đối chiếu danh sách Playwright trước và sau khi tách cho kết quả trùng đủ 260 tên ca. Phép đối chiếu chỉ kiểm tra danh sách.
- Thiếu module Expo trong node_modules cũ, chuyển sang bản sao sạch npm ci. Jest --runInBand giữ handle sau khi báo qua 954 test, dừng riêng lượt đó và chạy lại bằng 2 worker với exit 0.
- Vite gặp ENOSPC do watcher. Dùng polling khi khảo sát, tắt watcher chỉ khi chạy Playwright CI. Trace lượt dev có request module chưa hoàn tất và timeout khi tải WebGL. Ngắt lượt CMS dev bị trùng sau 51 ca qua, 5 lỗi. Chạy lại toàn bộ nhóm trên preview trừ 2 spec cần module nguồn. Dùng thời gian đợi 30 giây cho scene và 60 giây cho test XR disconnect. Giữ nguyên assertion, không thêm skip. Hai lượt preview cục bộ dùng cổng 4174 để tránh đụng dev server, CI dùng 4173 trên runner riêng.
- Frontend build thiếu fixtures, đã cho phép đúng fixture TS. Lỗi GLB trả 404 do regex tĩnh Nginx được ưu tiên, đã đưa route API/media lên trước. Dừng hẳn PostgreSQL tmpfs làm mất DB tạm, đổi sang pause để kiểm tra gián đoạn kết nối mà vẫn giữ dữ liệu. Lần đầu diễn tập rollback nhận nhầm PG là ứng dụng có sẵn, đã giới hạn kiểm tra vào hai service ứng dụng.
- npm ci --omit=dev vẫn cài peer tùy chọn ts-node của TypeORM. Đã loại ts-node và typescript trong stage dependencies, smoke kiểm tra trước upload. Trivy ở bản Debian đầy đủ phát hiện nhiều gói hệ thống. Runtime distroless và BusyBox đã vá đưa cả hai nhóm OS về 0 High/Critical.
- Kích thước theo docker image inspect lần cuối là 274.291.185 byte cho API, 73.737.067 byte cho web. Số đo cục bộ một lượt sau upload, không phải phân vị tải production. docker stats --no-stream cho API 103,1 MiB, web 3,613 MiB, CPU hiển thị 0,00% mỗi container.
- GET /api/rooms 10,237 ms, PNG 0,636 ms. 40 GET ở mức song song 5 mất 164 ms gồm chi phí tạo curl. Upload và kiểm tra âm, Range và tải lại GLB 9.900.000 byte mất 197 ms, MP3 27 ms, VTT 21 ms, PNG 72 ms. MP3 là fixture khung mô phỏng.
- Backup nóng 744 KiB mất 0,88 giây, cửa sổ dữ liệu 3,60 giây, khôi phục và xác minh 38,95 giây. Kết quả từ DB thử 16 MB, không đại diện Supabase.

Trích log đã lọc từ smoke và rollback, không chứa URL ký hoặc token.

```text
Ready after 12 s
sample.glb 9900000 bytes, upload + checks 197 ms
40 requests at concurrency 5 in 164 ms
Signed media survived recreation
Docker browser refresh and WebGL passed
SPA, API and database ready
Application image rollback passed
```
