# Đánh giá triển khai Aura Museum

> Báo cáo tại thời điểm 13/12/2026, giữ nguyên để tra cứu. Các thay đổi sau đó: [CHANGELOG](../../CHANGELOG.md) và [bảo mật](security-guide.md).

Ngày 13/12/2026, nhánh `feat/production-docker-cicd` dựa trên `origin/dev` tại `a8952b5a`. Không push, không tạo PR, không merge và không triển khai lên máy chủ. Phê duyệt DB chỉ áp dụng cho migration có sẵn trên container dùng một lần. Không có file migration nào bị sửa.

**Kết luận hiện tại là chưa đủ điều kiện phát hành production.** Hai image, API, CMS, media, WebGL, backup/restore và rollback đã chạy trên máy kiểm thử. Ba cổng bảo mật còn báo lỗi. GitHub Actions, Supabase thật, DNS, chứng thư công khai và VPS cần kiểm tra trên staging sau khi có quyền.

## Trước và sau

Trước đây hệ thống có CI Node 24 cho ba app, test PostgreSQL tạm, Playwright, script backup và kế hoạch VPS ban đầu chọn MinIO. Kế hoạch Supabase và mã hiện hành đã chuyển sang bucket private, API có liveness/readiness, shutdown hooks và kiểm quyền media. Lần này giữ các hành vi đó và bổ sung đường phát hành bằng hai image.

```mermaid
flowchart LR
  Client[Trình duyệt và Expo] -->|HTTPS| Edge[Caddy trên VPS]
  Edge -->|Loopback| Web[Nginx và Vite dist]
  Web -->|/api và /media| API[NestJS Node 24]
  API -->|TLS| DB[(Supabase PostgreSQL)]
  API -->|HTTPS| Objects[Storage private]
  DB --> Dump[Kho sao lưu ngoài VPS]
  Objects --> Dump
```

```mermaid
flowchart TD
  Source[PR, push, Run workflow] --> CI[CI ba app và Playwright]
  Source --> Secure[Gitleaks, audit, Docker smoke, Trivy]
  CI --> Gate{Tất cả đạt và ref tin cậy?}
  Secure --> Gate
  Gate -->|Có| Build[Buildx, smoke và scan lại]
  Build --> Registry[GHCR theo SHA và digest]
  Registry --> Env{Đã bật, đúng nhánh và được duyệt?}
  Env -->|dev hoặc main| SSH[SSH xác minh host, khóa VPS]
  SSH --> Check[Kiểm tra revision, DB và bucket]
  Check -->|Có migration được duyệt| Backup[Backup và migration JS]
  Check -->|Schema đủ| Update[Compose up]
  Backup --> Update
  Update --> Probe{Health và smoke đạt?}
  Probe -->|Có| Mark[Ghi phiên bản thành công]
  Probe -->|Lỗi| Undo[Lùi image, giữ DB]
```

## Quyết định chính

- Node 24 cho CI, local và cả hai build. Backend dùng distroless glibc phù hợp sharp, UID 65532, bỏ ts-node và TypeScript. Frontend dùng Nginx không đặc quyền, đồng origin. Nginx giữ quyền quyết định public/preview cho NestJS. Caddy trên host xử lý Let's Encrypt. Không có dịch vụ mobile, PostgreSQL hay MinIO thường trực trong Compose.
- Dùng một CI và một workflow gọi lại để truyền digest trực tiếp, không dùng artifact chứa credential hay suy đoán tag mới nhất. Triển khai thủ công gọi lại CI hoặc vận hành bằng digest đã duyệt. VPS cần được cấp sẵn các script và Compose khớp phiên bản.
- Lưu current/previous ở thư mục riêng và kiểm tra HTTP nội bộ lẫn công khai. Có khoảng gián đoạn ngắn khi recreate. Rollback phục hồi image, không hoàn tác schema, cấu hình, khóa hay object. Chỉ chấp nhận migration tương thích ngược. Cơ sở dữ liệu mới cần DBA khởi tạo trước.
- Giới hạn pool, xác minh TLS production, ẩn Swagger, không trả chi tiết exception 500. Container read-only, bỏ capability, log rotation. [Phát hiện và biện pháp](security-guide.md) còn 15 High trong dependency runtime API, Critical trong cây phát triển và 8 cảnh báo mẫu cần phân loại.

## Bằng chứng

Xem [bảng lệnh, kỳ vọng, kết quả, log và giới hạn](test-report.md). Backend 2.626 test, 17 test seed, coverage vượt 80% ở ba cột. Frontend 462 unit test, mobile 954 test. Đã thử Chrome thật qua Docker và kiểm tra API khi thay nhầm image. Chưa có kết quả của trọn sáu shard hoặc headset thật.

| Chỉ số cục bộ | Kết quả |
|---|---|
| API và web | 274,29 MB và 73,74 MB theo byte thập phân |
| Build có cache API và web | 9 giây và 15 giây |
| Chờ container sau seed | 12 giây |
| RAM API và web | 103,1 và 3,613 MiB |
| GET /api/rooms và PNG | 10,237 và 0,636 ms |
| 40 GET, đồng thời 5 | 164 ms |
| GLB 9,9 MB, tải lên và kiểm tra tải lại | 197 ms |
| Phục hồi DB thử gồm xác minh | 38,95 giây |

Các con số này đo tại một thời điểm, không phải SLA hoặc số liệu Supabase.

## Điều kiện còn thiếu và bàn giao

1. Xử lý phát hiện bảo mật, review thay đổi có liên quan xác thực và DB. Chạy toàn bộ CI trên PR vào dev sau khi được phép push.
2. Tạo hai package và cấp quyền ghi workflow, quyền đọc cho VPS. Cả hai lần kiểm tra package bằng CLI trả HTTP 404. Không xác nhận được package đã tồn tại hay bị giới hạn quyền. Tạo Environment, required reviewers và các secret DEPLOY_HOST, DEPLOY_USER, DEPLOY_KEY, DEPLOY_KNOWN_HOSTS. Giữ ENABLE_STAGING và ENABLE_PRODUCTION tắt tới khi đủ điều kiện. Xem [CI/CD](ci-cd-guide.md).
3. Chuẩn bị [cấu hình](environment-variables.md), DNS, CA, DB có schema, bucket private, kiểm tra RLS, dữ liệu CMS và sao lưu ngoài VPS. Làm theo [từng lệnh cài đặt, cập nhật và rollback](vps-deployment.md).
4. Thử lại staging với session pooler, URL media, unpublish, refresh cookie và headset. Xác nhận [khôi phục DB và Storage](backup-restore.md), [giám sát](troubleshooting.md) và chính sách duyệt trước khi bật production.

## Tệp thuộc nhiệm vụ

### Tạo mới

- `.env.example`
- `.github/actions/build-images/action.yml`
- `.github/dependabot.yml`
- `.github/workflows/release.yml`
- `.nvmrc`
- `Makefile`
- `back-end/.dockerignore`
- `back-end/Dockerfile`
- `compose.dev.yaml`
- `compose.prod.yaml`
- `compose.yaml`
- `deploy/Caddyfile`
- `deploy/scripts/backup.sh`
- `deploy/scripts/deploy.sh`
- `deploy/scripts/healthcheck.sh`
- `deploy/scripts/preflight.cjs`
- `deploy/scripts/rollback.sh`
- `deploy/scripts/scan-images.sh`
- `deploy/tests/browser.mjs`
- `deploy/tests/compose.yaml`
- `deploy/tests/release.sh`
- `deploy/tests/rollback.sh`
- `deploy/tests/smoke.mjs`
- `deploy/tests/smoke.sh`
- `docs/deployment/backup-restore.md`
- `docs/deployment/ci-cd-guide.md`
- `docs/deployment/docker-guide.md`
- `docs/deployment/environment-variables.md`
- `docs/deployment/final-report.md`
- `docs/deployment/implementation-plan.md`
- `docs/deployment/security-guide.md`
- `docs/deployment/test-report.md`
- `docs/deployment/troubleshooting.md`
- `docs/deployment/vps-deployment.md`
- `front-end/.dockerignore`
- `front-end/Dockerfile`
- `front-end/nginx.conf`

### Chỉnh sửa

- `.github/workflows/ci.yml`
- `.github/workflows/mobile-maestro.yml`
- `.gitignore`
- `README.md`
- `back-end/.env.example`
- `back-end/package-lock.json`
- `back-end/src/common/filters/all-exceptions.filter.ts`
- `back-end/src/common/tests/common-core.spec.ts`
- `back-end/src/config/data-source.ts`
- `back-end/src/config/env.validation.ts`
- `back-end/src/config/tests/config.spec.ts`
- `back-end/src/main.ts`
- `back-end/src/modules/health/health.controller.ts`
- `back-end/tools/db/backup-restore-drill.sh`
- `back-end/tools/db/backup.sh`
- `front-end/package-lock.json`
- `front-end/tests/global-setup.ts`
- `front-end/tests/museum-xr-disconnect.spec.ts`
- `front-end/tests/museum-xr.spec.ts`
- `mobile/package-lock.json`
- `start.sh`

Không xóa tệp đã quản lý. Giữ nguyên .env và phần chỉnh sửa có trước trong kế hoạch CMS của người dùng.
