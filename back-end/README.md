# Aura Museum API

Backend cho bảo tàng WebXR (3D-WEB-03): **NestJS + TypeScript + PostgreSQL + TypeORM**.
Gồm hai phần: **nội dung công khai** (chỉ đọc, phục vụ client) và **phân hệ quản trị hệ thống**
(xác thực, RBAC, quản lý người dùng/vai trò/quyền, nhật ký, nội dung, bài viết, bản tin, trợ lý AI).

Quy ước đặt tên và tổ chức code: [../docs/architecture/be/coding-conventions.md](../docs/architecture/be/coding-conventions.md).
Kiến trúc & chi tiết 17 module: [../docs/architecture/be/README.md](../docs/architecture/be/README.md), [../docs/architecture/](../docs/architecture/), [../docs/plans/admin-subsystem-plan.md](../docs/plans/admin-subsystem-plan.md).
**Thành viên và AI agent đọc coding-conventions trước khi thêm code.**

## 1. Yêu cầu & biến môi trường

- Node.js 24 (phiên bản CI và Docker dùng), PostgreSQL 14+ (bật được extension `uuid-ossp`, `citext` — migration tự tạo).
- Sao chép `.env.example` → `.env` và điền:

| Biến | Mô tả |
|---|---|
| `PORT` | Cổng API (mặc định 3001) |
| `FRONTEND_ORIGIN` | Origin của FE cho CORS (mặc định `http://localhost:5173`) |
| `MOBILE_WEB_ORIGIN` | Origin tùy chọn cho Expo web (CORS, đầy đủ protocol, không kèm path hay `/` cuối) |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL |
| `NODE_ENV` | `development` / `test` / `production` |
| `JWT_ACCESS_SECRET` | Khóa ký access token (≥16 ký tự; khi `production` **bắt buộc tự đặt**, ≥32 ký tự, khác khóa mẫu) |
| `MEDIA_URL_SIGNING_SECRET` | Khóa HMAC ký URL media xem trước (≥32 ký tự; khi `production` **bắt buộc tự đặt**, khác khóa mẫu) |
| `TRUST_PROXY` | Số reverse proxy trước API để lấy đúng IP client (`false` mặc định, vd `1`); xem `docs/architecture/05-security-rbac.md` §5.5 |
| `JWT_ACCESS_TTL` | Hạn access token (vd `15m`) |
| `JWT_REFRESH_TTL_DAYS` | Hạn refresh token (ngày, vd `7`) |
| `REFRESH_COOKIE_NAME` | Tên httpOnly cookie refresh (vd `aura_rt`) |
| `REFRESH_RATE_LIMIT_PER_SESSION` / `REFRESH_RATE_LIMIT_PER_IP` / `REFRESH_RATE_LIMIT_INVALID_PER_IP` | Số `/auth/refresh` tối đa mỗi phút theo phiên (30) / theo IP (300) / theo IP khi không có hoặc sai cookie (20); xem `docs/architecture/05-security-rbac.md` §5.1.2 |
| `BCRYPT_ROUNDS` | Cost factor hash mật khẩu (10–15) |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Tài khoản admin đầu tiên (chỉ dùng khi `npm run seed`) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | Gửi email bản tin (tùy chọn). Thiếu `SMTP_HOST` thì đăng ký bản tin trả 503 |
| `MAIL_LOG_PREVIEW` | `true` để in email ra log thay vì gửi, chỉ có tác dụng ngoài production |
| `AI_EMBEDDING_API_KEY` / `AI_EMBEDDING_MODEL` | Khóa Google AI Studio cho trợ lý AI (tùy chọn). Thiếu khóa thì trợ lý tắt |
| `AI_SECRET_KEY` | Khóa mã hóa API key của LLM (≥32 ký tự); trống thì dùng `TOTP_ENCRYPTION_KEY` |
| `PUBLIC_NEWSLETTER_RATE_LIMIT` / `PUBLIC_AI_RATE_LIMIT` | Giới hạn mỗi phút theo IP (mặc định 5 / 10) |

Danh sách đầy đủ kèm chú thích: [.env.example](.env.example).

## 2. Chạy local

```sh
cd back-end
cp .env.example .env     # rồi điền DATABASE_URL, JWT_ACCESS_SECRET, SEED_ADMIN_*
npm install
npm run migration:run    # tạo extension + toàn bộ lược đồ (23 migrations)
npm run seed             # tạo quyền + 3 vai trò + admin đầu tiên (idempotent)
npm run dev              # chạy watch mode (tương đương npm run start)
```

- Bản production: `npm run build` rồi `npm run start:prod` với `NODE_ENV=production` (sinh khóa: `openssl rand -hex 32`).
- Mỗi lần deploy, chạy `npm run db:deploy` (= `migration:run` rồi `seed:translations`) trước khi khởi động: chuỗi
  giao diện mới thêm ở FE chỉ hiện đúng ngôn ngữ khi đã có trong bảng `translations`, thiếu thì khách thấy tiếng Việt.
  Kiểm tra không ghi: `npm run check:translations` (thoát mã 1 nếu DB thiếu chuỗi so với seed).
- Health check: `GET /api/health` (liveness, không chạm DB), `GET /api/health/ready` (readiness: 200 khi DB trả lời, 503 khi không).
- Lùi migration cuối: `npm run migration:revert`.

### Seed nội dung demo vào phòng hiện có

```sh
npm run test:seed
npm run seed:demo
```

`seed:demo` ghi vào PostgreSQL được chỉ định bởi `DATABASE_URL` (kể cả Supabase),
thêm 5 hiện vật `[Mẫu]` cùng revision approved/public vào phòng có slug
`phong-lich-su-quan-su-viet-nam`. Phòng phải active/chưa xóa; tài khoản
`SEED_ADMIN_EMAIL` phải tồn tại, active/chưa xóa và có role admin. Không cần
`SEED_ADMIN_PASSWORD`, không tự tạo phòng/admin hoặc chạy migration.

Seed chạy trong transaction, khóa phòng và dùng ID cố định. Chạy lại bỏ qua bộ
exhibit/revision đã có, giữ cả nội dung đã sửa và trạng thái ẩn/xóa mềm; ID thuộc
phòng khác hoặc bộ đôi không nhất quán gây lỗi và rollback. Không sửa quyền,
metadata phòng hoặc dữ liệu ngoài bộ demo. Lệnh không tự xóa demo.

Kiểm tra `GET /api/rooms/phong-lich-su-quan-su-viet-nam` sau seed. Ảnh/model/audio
vẫn null, hotspot rỗng; hình khối là placeholder. Đây là dữ liệu phát triển,
không thay thế hồ sơ và asset nghiệm thu đã được thẩm định. Không chạy lại seed
quản trị chỉ để thêm nội dung. Task/design/plan tại `../docs/tasks/demo-content-seed.md`.

## 3. API

- **Tiền tố toàn cục `/api`.** Swagger UI: `http://localhost:3001/api/docs` (có ô nhập Bearer token).
- Media tĩnh phục vụ ngoài prefix: `GET /media/<file>`.

### Công khai (không cần token)
- `GET /api/health`
- `GET /api/rooms`, `GET /api/rooms/:slug` — nội dung đã xuất bản.
- `GET /api/rooms/:slug/exhibits/:id/model?version=<sha256>` — binary GLB của hiện vật đã xuất bản. Response `model/gltf-binary` không bọc JSON; lỗi vẫn dùng envelope chuẩn. Mỗi request kiểm tra lại phòng active, hiện vật visible/chưa xóa, revision approved và media ready/chưa xóa.

- `GET /api/public/posts`, `GET /api/public/posts/:slug` — bài viết đã đăng; `POST .../like`, `.../view`, `.../comments` cho khách.
- `POST /api/public/newsletter/subscribe|confirm|unsubscribe` — đăng ký, xác nhận, hủy bản tin.
- `GET /api/public/ai/status`, `POST /api/public/ai/ask` — trợ lý AI.

Danh mục đủ 132 path: [../docs/api/README.md](../docs/api/README.md).

### Storage private và bộ trưng bày GLB

Trong `.env` **chỉ phía backend**, thêm `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (hoặc legacy `SUPABASE_SERVICE_ROLE_KEY`) và `SUPABASE_STORAGE_BUCKET=museum-assets`. Không đưa secret vào `VITE_*`, source hoặc commit. Publishable key không thay thế secret của server; các biến JWKS không thay thế JWT/RBAC hiện có của NestJS.

Backend ký URL private có hạn 120 giây rồi stream GLB qua API với backpressure, timeout và giới hạn kích thước. Frontend chỉ gọi API NestJS, không nhận key hoặc signed URL. Retry tạo URL ký mới; không public hóa bucket. Bucket public cũng có thể dùng luồng server này mà không thay đổi frontend.

```sh
npm run test:models
npm run seed:models
```

`seed:models` tải và kiểm tra SHA-256 của đủ năm object trước khi ghi; tạo riêng phòng `bo-suu-tap-glb`, năm media và năm cặp hiện vật/revision. Không chạy migration, không sửa schema/policy và không sửa năm hiện vật mẫu cũ. Transaction yêu cầu admin active có sẵn từ `SEED_ADMIN_EMAIL`, khóa seed đồng thời, từ chối collision và không ghi đè các bản ghi đã chỉnh sửa/ẩn/xóa khi chạy lại. Tên lấy theo file; hồ sơ lịch sử, kích thước thật và giấy phép chưa được thẩm định. Duyệt nội dung trước khi dùng production.

Mở `http://localhost:5173/tour.html?room=bo-suu-tap-glb` sau khi chạy cả backend và frontend. Báo cáo nghiệm thu: `../docs/museum-tour-progress.md`.

### Phân hệ quản trị (cần access token, trừ login/refresh)
- **Auth:** `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`.
- **Users:** `GET/POST /api/users`, `GET/PATCH/DELETE /api/users/:id`, `POST/PUT /api/users/:id/roles`, `DELETE /api/users/:id/roles/:roleId`.
- **Roles & Permissions:** `GET/POST /api/roles`, `PATCH/DELETE /api/roles/:id`, `GET|PUT /api/roles/:id/permissions`, `GET /api/permissions`.
- **Audit:** `GET /api/audit`, `GET /api/audit/:id`.
- **Bài viết & bình luận:** `/api/posts`, `/api/post-comments` — xem [be/15](../docs/architecture/be/15-posts-and-comments.md).
- **Bản tin:** `GET /api/newsletter/stats`, `POST /api/newsletter/digest/send` — xem [be/16](../docs/architecture/be/16-newsletter.md).
- **Trợ lý AI:** nhà cung cấp, cài đặt, chỉ mục, lịch sử — xem [be/17](../docs/architecture/be/17-ai-assistant.md).

Mọi response theo envelope `ApiResponse<T>` (`{ success, data, message, meta? }`); endpoint list kèm `meta` phân trang.

Quản lý tài khoản:

- `POST /users` cần `user:create`; nếu gán `roleIds` khác rỗng, cần thêm `role:assign`.
- `PATCH /users/:id` cần `user:update`; có `roleIds` (kể cả `[]`) thì cần thêm `role:assign`.
  Thông tin và toàn bộ vai trò được lưu trong cùng transaction; bỏ trường `roleIds` để giữ nguyên.
- `PUT /users/:id/roles` chỉ cần `role:assign`, thay toàn bộ vai trò; `[]` bỏ mọi vai trò.
  `POST` gán thêm và `DELETE .../:roleId` bỏ một vai trò vẫn được hỗ trợ.
- Không cho khóa/xóa mềm/bỏ role `admin` của Admin active, chưa xóa cuối cùng. Các thao tác
  tài khoản/Role dùng chung advisory transaction lock để hai request không cùng loại bỏ Admin cuối.
- Khóa tạm thời bằng `PATCH status=disabled`, mở khóa bằng `active`; `DELETE` là xóa mềm.
  Email của tài khoản đã xóa vẫn được giữ theo unique hiện có; tạo trùng trả 409.
- JWT vẫn dùng quyền tại lúc cấp: khóa/xóa/bỏ quyền không vô hiệu access token cũ ngay.
  Login/refresh kiểm tra tài khoản và cấp quyền mới; menu frontend cập nhật khi tải lại/đăng nhập lại.
  Đã bổ sung `ActiveSessionGuard` (thu hồi tức thì access token khi khóa/xóa/đổi mật khẩu/đăng xuất phiên) và khôi phục hàng loạt (`POST /api/users/bulk-restore`). Xem chi tiết tại [../docs/architecture/be/04-auth-and-sessions.md](../docs/architecture/be/04-auth-and-sessions.md) và [../docs/architecture/be/05-users-and-roles-rbac.md](../docs/architecture/be/05-users-and-roles-rbac.md).

## 4. Xác thực & RBAC

- **Access token** JWT (~15 phút) mang `roles` + `permissions`; gửi qua `Authorization: Bearer`.
- **Refresh token** (~7 ngày) chỉ lưu **hash** trong bảng `refresh_sessions`, trao đổi qua **httpOnly cookie**; **xoay vòng** mỗi lần refresh và **thu hồi cả family** nếu phát hiện token cũ bị dùng lại.
- `JwtAuthGuard` + `PermissionsGuard` đăng ký **toàn cục**. Route công khai đánh `@Public()`; route quản trị đánh `@Permissions('resource:action')`.
- Mật khẩu hash bằng bcrypt; không trả `passwordHash`/token ra API.
- Ghi vết tự động: route ghi/sửa đánh `@Audit('resource.action','resource')`; `AuditInterceptor` tạo `AuditLog` append-only sau khi thành công.
- Thiếu quyền RBAC ở guard hoặc kiểm tra `role:assign` trong service trả `403` và ghi
  `access.denied` qua `PermissionDeniedFilter`, kể cả route đọc không có `@Audit`.
  `resourceType=access`, `resourceId` là UUID của sự kiện (không phải ID tài nguyên bị thao tác).
  `reason` lưu JSON: status, method, route pattern, quyền yêu cầu và quyền thiếu; `actorId`
  lấy từ JWT đã xác thực, `requestId` khớp header `X-Request-Id`.
  Không lưu token, cookie, body hoặc query string. Nếu lưu audit thất bại, vẫn trả `403`
  và ghi cảnh báo theo request ID. `401` và lỗi Origin của refresh/logout không thuộc sự kiện RBAC này.

## 5. Cấu trúc `src/` (chuẩn enterprise)

```
src/
├── main.ts, app.module.ts
├── common/        # hạ tầng dùng chung, global (CommonModule @Global)
│   ├── decorators/ guards/ filters/ interceptors/ middleware/ exceptions/
│   ├── dto/ (ApiResponse, PaginationQueryDto…) constants/ enums/ types/
│   ├── repository/ (BaseRepository)  database/ (TransactionManager)  security/ (PasswordService)
├── config/        # app.config / database.config / jwt.config (registerAs) + env.validation + data-source + index
├── database/      # migrations/ + seeds/ + database.module.ts
└── modules/       # 17 feature module theo domain (28 entities, 23 migrations — xem ../docs/architecture/be/README.md)
    ├── auth/ (refresh_session, user_recovery_code)   users/ (user, user_role)   roles/ (role, permission, role_permission)
    ├── audit/ (audit_log + interceptor/filter)   notifications/ (notification)
    ├── rooms/ (room)   exhibits/ (exhibit, exhibit_revision, hotspot)   media/ (media, media_upload_job)
    ├── moderation/   content-reports/ (content_report)   translations/ (translation)
    ├── posts/ (bài viết, tim, bình luận)   newsletter/ (người đăng ký, hiện vật đã báo)   ai-assistant/ (RAG)
    └── partner-api-keys/ (partner_api_key)   stats/   health/
```

- Entity đặt theo DDD trong `modules/<domain>/entities/`.
- Tầng dữ liệu đi theo Controller → Service → Repository; chỉ Repository chạm TypeORM.
- `public/media/` — asset minh họa phục vụ qua HTTP.

## 6. Migration

- Luôn giữ `synchronize: false`; đổi schema bằng TypeORM migration.
- Chỉ người phụ trách database chạy `migration:generate/run/revert`; AI agent không tự chạy.
- Kiểm tra file generate trước khi chạy (đặc biệt `DROP`, đổi enum/constraint).
- Không sửa/xóa migration đã chạy trên DB dùng chung; tạo migration mới cho thay đổi tiếp theo.
- TypeORM ghi lịch sử ở bảng `public.migrations`; không chỉnh thủ công.

```sh
npm run migration:generate -- src/database/migrations/TenMigration
```

## 7. Kiểm tra chất lượng

```sh
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run build       # nest build
npm test            # toàn bộ test back-end
npm run test:core   # test lõi: common, config, auth, users, roles
npm run test:newsletter  # bản tin email
npm run test:ai     # trợ lý AI
npm run test:reports  # báo cáo vi phạm và bài viết
npm run test:coverage  # coverage phạm vi lõi, fail nếu < 80% (cần CORE_TEST_DATABASE_URL)
```

Integration test trên PostgreSQL thật chỉ chạy khi `CORE_TEST_DATABASE_URL` trỏ tới DB **cục bộ**
(bản tin dùng `NEWSLETTER_TEST_DATABASE_URL`, tự lưu bản nháp dùng `AUTOSAVE_TEST_DATABASE_URL`; mỗi biến nên trỏ một database riêng như CI)
(vd container `postgres:16-alpine`). An toàn DB: `tools/db/check-db-config.sh` (kiểm cấu hình, chỉ đọc)
và `tools/db/backup-restore-drill.sh` (diễn tập backup/restore, đo RPO/RTO trên container tạm).
Kết quả: [báo cáo coverage](../docs/plans/reports/core-backend-test-coverage-report.md),
[biên bản kiểm thử DB](../docs/plans/reports/db-backup-restore-safety-report.md).

Toàn bộ 17 module backend (quản trị RBAC + 2FA, nội dung rooms/exhibits/media/ảnh thu nhỏ WebP/upload-jobs, kiểm duyệt/báo cáo, nhật ký/thông báo, i18n phân trang keyset, cổng đối tác, bài viết và bình luận, bản tin email, trợ lý AI, thống kê và health) đã triển khai kèm 121 file kiểm thử `*.spec.ts` trong `src/` và tiện ích `npm run media:variants`. Xem sổ tay đầy đủ tại [../docs/architecture/be/README.md](../docs/architecture/be/README.md).
