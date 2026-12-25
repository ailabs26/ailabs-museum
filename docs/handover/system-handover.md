# Bàn giao hệ thống — Aura Museum (WebXR 3D-WEB-03)

Tài liệu bàn giao kỹ thuật – vận hành cho đội tiếp nhận: kiến trúc, cấu hình môi
trường, cách cài đặt – chạy – triển khai, migration/seed, và runbook vận hành.

- **Repository:** `ailabs26/ailabs-museum` (monorepo: `back-end/`, `front-end/`, `mobile/`, `docs/`).
- **Nhánh tích hợp:** `dev` (PR vào `dev` rồi merge; không merge thẳng `main`).
- **Ngày bàn giao:** 2026-11-11. **Cập nhật:** 2026-12-25. **Phiên bản:** `v1.0.0-rc.1`, xem [CHANGELOG](../../CHANGELOG.md).
- **Quyền sở hữu:** nhóm ailabs26, dùng cho học tập, nghiên cứu và phát triển phi thương mại ([LICENSE](../../LICENSE)).
- **Dựng production từ đầu:** [khởi tạo production lần đầu](../deployment/first-time-setup.md).

---

## 1. Kiến trúc tổng quan

```
Visitor (trình duyệt)                 Admin/Moderator/Editor (trình duyệt)
        │  giao diện 2D/3D (public)            │  Admin Portal /admin
        ▼                                      ▼
┌───────────────────────────── Front-end (React 18 + Vite) ─────────────────────────────┐
│  core/api (axios) · services (theo domain) · TanStack Query · Mantine 7 · R.Router 6   │
└───────────────────────────────────────┬────────────────────────────────────────────────┘
                                         │ REST /api  (JWT access + refresh cookie)
                                         ▼
┌───────────────────────────── Back-end (NestJS 10 + TypeScript) ───────────────────────┐
│  Controller → Service → Repository (TypeORM)  ·  RBAC guard toàn cục  ·  Audit         │
│  Swagger /api/docs  ·  Rate limit (throttler)  ·  Helmet  ·  ResponseInterceptor       │
└──────────────┬──────────────────────────────────────────────┬──────────────────────────┘
               │ TypeORM                                       │ media
               ▼                                               ▼
        PostgreSQL (migrations)                     Lưu trữ media: local | Supabase Storage
```

**Dịch vụ ngoài (tùy chọn).** Thiếu thì chỉ tính năng tương ứng tắt, phần còn lại vẫn chạy:

| Dịch vụ | Dùng cho | Cấu hình |
| --- | --- | --- |
| SMTP | Xác nhận đăng ký và bản tin email | `SMTP_*`, `MAIL_FROM` |
| Google Gemini Embedding | Lập chỉ mục và tìm nội dung cho trợ lý AI | `AI_EMBEDDING_API_KEY` |
| LLM kiểu OpenAI | Viết câu trả lời của trợ lý AI | Nhập trong CMS → Trợ lý AI |

- **Back-end:** NestJS 10, TypeScript, PostgreSQL + TypeORM 0.3 (`synchronize` luôn tắt,
  dùng migration). Auth JWT access + refresh (bcryptjs), RBAC theo `resource:action`,
  audit log bất biến. Swagger tại `/api/docs`.
- **Front-end:** React 18 + TypeScript + Vite, Mantine 7, React Router 6, TanStack Query 5, axios.
- **Mobile (`mobile/`):** ứng dụng khách tham quan bằng React Native + Expo SDK 52, project npm độc lập, dùng
  cùng API công khai. Xem [`mobile/README.md`](../../mobile/README.md).
- **Yêu cầu runtime:** **Node.js 24** (phiên bản CI và Docker dùng), npm; PostgreSQL 14+.

Chi tiết kiến trúc: [`docs/architecture/`](../architecture/) (`01`–`09`, `README`, thư mục `be/` và `fe/`).

---

## 2. Cấu trúc mã nguồn (tóm tắt)

- `back-end/src/`: `common/` (hạ tầng global), `config/` (app/database/jwt, env validation,
  data-source, **swagger.config.ts**), `database/` (migrations, seeds), `modules/<domain>/`
  (auth, users, roles, rooms, exhibits, media, moderation, content-reports, audit,
  translations, partner-api-keys, notifications, health, stats, **posts**, **newsletter**,
  **ai-assistant**).
- `back-end/scripts/`: công cụ ngoài runtime (vd `export-openapi.ts`).
- `front-end/src/`: `core/` (api, auth, config), `services/`, `shared/components/`,
  `app/` (router, theme), `pages/` (admin, client), `layouts/`.
- `docs/`: nguồn tài liệu duy nhất (architecture, plans, tasks, requirements, **api**,
  **guides**, **handover**).

---

## 3. Cấu hình môi trường

Mỗi app có `.env` (không commit) sao từ `.env.example` (commit). `.env` giữ **đúng các
dòng** như `.env.example`, chỉ khác giá trị.

### 3.1. Back-end (`back-end/.env`)

Các biến quan trọng (xem `back-end/.env.example` để biết đầy đủ + chú thích):

| Nhóm | Biến | Ghi chú |
| --- | --- | --- |
| Máy chủ | `NODE_ENV`, `PORT`, `FRONTEND_ORIGIN`, `TRUST_PROXY` | `production` bật kiểm tra khóa bí mật chặt hơn; `TRUST_PROXY` khi đứng sau reverse proxy |
| Database | `DATABASE_URL`, `DATABASE_SSL`, `DATABASE_SSL_CA` | Supabase: Session pooler cổng 5432, `DATABASE_SSL=true` |
| Xác thực | `JWT_ACCESS_SECRET`, `TOTP_ENCRYPTION_KEY`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS`, `REFRESH_COOKIE_NAME`, `BCRYPT_ROUNDS` | **Production bắt buộc tự đặt** secret ≥ 32 ký tự (`openssl rand -hex 32`); không dùng khóa mẫu |
| Rate limit | `REFRESH_RATE_LIMIT_*`, `PUBLIC_API_RATE_LIMIT`, `PUBLIC_MEDIA_RATE_LIMIT`, `PUBLIC_REPORT_RATE_LIMIT` | Khách chung Wi-Fi bảo tàng dùng chung IP → đặt rộng |
| Media | `MEDIA_STORAGE_DRIVER` (`local`\|`supabase`), `MEDIA_PUBLIC_BASE_URL`, `MEDIA_URL_SIGNING_SECRET`, `MEDIA_SIGNED_URL_TTL_SECONDS`, `MEDIA_ORPHAN_CLEANUP`, `MEDIA_TRASH_RETENTION_DAYS`, `MEDIA_UPLOAD_JOB_*` | Driver `supabase` cần `SUPABASE_URL` + `SUPABASE_SECRET_KEY` + `SUPABASE_STORAGE_BUCKET` |
| Email (tùy chọn) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_LOG_PREVIEW`, `PUBLIC_NEWSLETTER_RATE_LIMIT` | Thiếu `SMTP_HOST` thì đăng ký bản tin trả 503; `MAIL_LOG_PREVIEW` chỉ dùng khi phát triển |
| Trợ lý AI (tùy chọn) | `AI_EMBEDDING_API_KEY`, `AI_EMBEDDING_MODEL`, `AI_SECRET_KEY`, `AI_QUESTION_RETENTION_DAYS`, `PUBLIC_AI_RATE_LIMIT` | `AI_SECRET_KEY` mã hóa API key của LLM; trống thì dùng `TOTP_ENCRYPTION_KEY` |
| Seed | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_RESET_RBAC` | Chỉ dùng khi chạy `npm run seed` |

> **Bảo mật khi bàn giao:** không commit `.env`; cấp secret thật qua kênh an toàn; xoay
> (rotate) mọi khóa mẫu trước khi lên production. Đổi `TOTP_ENCRYPTION_KEY` = mọi người
> phải thiết lập lại 2FA, và phải nhập lại API key của LLM nếu không đặt `AI_SECRET_KEY` riêng.

### 3.2. Front-end (`front-end/.env`)

| Biến | Ghi chú |
| --- | --- |
| `VITE_API_BASE_URL` | Gốc API, vd `http://localhost:3001/api` |
| `VITE_MEDIA_BASE_URL` | Gốc media, vd `http://localhost:3001/media` |
| `VITE_PUBLIC_SITE_URL` | Địa chỉ trang khách in trên QR hiện vật; trống thì dùng origin đang mở CMS |
| `VITE_HOME_GALLERY_INTERVAL_SECONDS` | Số giây mỗi ảnh hiển thị trước khi slide trang chủ tự trượt (2–60, mặc định 4); đổi xong cần build lại |

---

## 4. Cài đặt & chạy local

```bash
# 0. Yêu cầu: Node 24, PostgreSQL đang chạy, đã tạo database trống.

# 1. Back-end
cd back-end
cp .env.example .env            # rồi điền DATABASE_URL, secret...
npm install
npm run migration:run           # tạo schema (synchronize luôn tắt)
npm run seed                    # tạo RBAC + tài khoản admin đầu tiên (SEED_ADMIN_*)
npm run seed:translations       # (tùy chọn) chuỗi dịch UI công khai
npm run seed:demo               # (tùy chọn) nội dung demo
npm run dev                     # API watch tại http://localhost:3001 (Swagger: /api/docs)

# 2. Front-end (terminal khác)
cd front-end
cp .env.example .env
npm install
npm run dev                     # http://localhost:5173
```

Tiện lợi: script `./start.sh` ở gốc repo tự kiểm tra Node, copy `.env`, cài đặt và chạy
cả hai app.

---

## 5. Lệnh thường dùng

| Việc | Back-end (trong `back-end/`) | Front-end (trong `front-end/`) |
| --- | --- | --- |
| Chạy dev | `npm run dev` | `npm run dev` |
| Build | `npm run build` | `npm run build` |
| Typecheck | `npm run typecheck` | `npm run typecheck` |
| Lint | `npm run lint` | `npm run lint` |
| Test | `npm test`, `npm run test:coverage` | `npm run test:unit`, `npm test` (Playwright) |
| Migration | `npm run migration:generate`, `migration:run`, `migration:revert` | — |
| Seed | `npm run seed`, `seed:translations`, `seed:demo`, `seed:models` | — |
| Xuất OpenAPI | `npm run openapi:export` → `docs/api/openapi.json` | — |

---

## 6. Database: migration & seed

- Schema **chỉ** thay đổi qua migration (`back-end/src/database/migrations/`, hiện có 23
  migration). `synchronize` luôn tắt để tránh sửa schema ngoài kiểm soát.
- Khi đổi entity: `npm run migration:generate` → review file sinh ra → commit → triển khai
  bằng `npm run db:deploy` (= `migration:run` rồi `seed:translations`). Có `migration:revert` để lùi một bước.
- Migration tính năng mới tự thêm quyền bài viết, bình luận cho ba vai trò mặc định. Vai trò tự tạo phải
  được cấp tay trong **Ma trận phân quyền**.
- Seed:
  - `npm run seed` — RBAC (3 vai trò admin/moderator/editor + quyền) và tài khoản admin
    đầu tiên theo `SEED_ADMIN_EMAIL/PASSWORD`. Idempotent; đặt `SEED_RESET_RBAC=true` để
    khôi phục quyền mặc định cho vai trò đã tùy chỉnh.
  - `seed:translations`, `seed:demo`, `seed:models` — nội dung/bản dịch/model mẫu (tùy chọn).

---

## 7. Lưu trữ media

- `MEDIA_STORAGE_DRIVER=local`: lưu đĩa máy chủ (phù hợp dev). `supabase`: lưu Supabase
  Storage bucket **private**, phục vụ qua URL đã ký ngắn hạn (`MEDIA_SIGNED_URL_TTL_SECONDS`).
- Job nền: dọn **media mồ côi** 03:30 hằng đêm (`MEDIA_ORPHAN_CLEANUP`: `off`/`dry-run`/`on`;
  mặc định `dry-run` vì xóa file không lấy lại được — bật `on` sau khi xem log dry-run);
  **Thùng rác** giữ media xóa mềm `MEDIA_TRASH_RETENTION_DAYS` ngày; dọn job upload đã kết
  thúc khi API khởi động.

---

### Job nền khác

| Job | Lịch | Ghi chú |
| --- | --- | --- |
| Gửi bản tin hiện vật mới | 08:00 hằng ngày, giờ Việt Nam | Bỏ qua khi chưa có SMTP |
| Xóa câu hỏi trợ lý AI quá hạn lưu | 03:45 hằng đêm, giờ Việt Nam | Giữ `AI_QUESTION_RETENTION_DAYS` ngày, mặc định 365; xóa vĩnh viễn |
| Lập lại chỉ mục trợ lý AI | Sau khi nội dung thay đổi | Cần `AI_EMBEDDING_API_KEY` |

---

## 8. Triển khai (deploy)

> Cách chính thức trên VPS là Docker Compose: xem [hướng dẫn VPS](../deployment/vps-deployment.md) và
> [biến môi trường](../deployment/environment-variables.md). Các bước dưới đây dùng khi chạy trực tiếp bằng Node.

1. Chuẩn bị biến môi trường production (secret thật ≥ 32 ký tự, `NODE_ENV=production`,
   `DATABASE_SSL=true` nếu dùng Supabase, `TRUST_PROXY` đúng số proxy).
2. Back-end: `npm ci && npm run build && npm run db:deploy && npm run start:prod`
   (chạy `node dist/main.js`). API bật shutdown hooks: nhận SIGTERM/SIGINT để dừng cron,
   đóng DB rồi mới thoát.
3. Front-end: `npm ci && npm run build` → phục vụ thư mục `dist/` bằng web server tĩnh
   (CDN/Nginx). Đặt `VITE_*` trỏ đúng API/media production tại thời điểm build.
4. Health check: `GET /api/health` (liveness) và `GET /api/health/ready` (readiness) cho
   load balancer / orchestrator.
5. Bảo mật: Helmet đặt security headers cho mọi response; CORS theo `FRONTEND_ORIGIN`;
   refresh token là cookie `httpOnly`.

---

## 9. CI/CD

Workflow `.github/workflows/ci.yml` chạy trên PR:

- **Back-end:** `typecheck` → `lint` → `build` → `test` → `test:coverage`.
- **Front-end:** `typecheck` → `lint` → `test:unit` → `build`, và E2E Playwright chia nhiều phần chạy song song.
- **Mobile:** kiểm tra ứng dụng Expo.
- **Security:** quét secret trong mã nguồn và audit các lockfile.
- **Containers:** build và kiểm tra image Docker.

Chi tiết: [hướng dẫn CI/CD](../deployment/ci-cd-guide.md). Integration test của bản tin và tự lưu
bản nháp chạy trong CI trên hai database riêng; ở máy cá nhân cần đặt `NEWSLETTER_TEST_DATABASE_URL`, `AUTOSAVE_TEST_DATABASE_URL`.

Quy ước Git: nhánh từ `dev`, commit nhỏ & chi tiết, luôn mở PR vào `dev` rồi merge; CI
phải xanh trước khi merge.

---

## 10. Runbook vận hành (sự cố thường gặp)

| Tình huống | Hướng xử lý |
| --- | --- |
| API không khởi động, log `Invalid environment: ...` | Thiếu/sai biến env (thường `DATABASE_URL` hoặc secret production yếu). Kiểm tra `.env` theo `.env.example`. |
| Không kết nối được DB | Kiểm tra `DATABASE_URL`, `DATABASE_SSL`, mạng/pooler; Supabase dùng Session pooler cổng 5432. |
| Visitor không thấy nội dung mới | Nội dung còn ở revision chờ duyệt — cần kiểm duyệt viên xuất bản (xem CMS guide §3). |
| Ảnh/model 3D không tải | Kiểm tra driver media, `MEDIA_PUBLIC_BASE_URL`, hạn URL ký; với Supabase kiểm tra bucket/khóa. |
| Bị rate limit (429) ở trang công khai | Khách chung IP: tăng `PUBLIC_API_RATE_LIMIT`/`PUBLIC_MEDIA_RATE_LIMIT`. |
| Cần điều tra hành động quản trị | Tra **Audit log** (`/admin/audit`, cần `audit:read`): ai, làm gì, khi nào. |
| Đăng ký bản tin trả 503 | Thiếu `SMTP_HOST` hoặc SMTP từ chối đăng nhập. Xem log và thử lại thông tin SMTP. |
| Trợ lý AI không hiện ở trang khách | Kiểm tra `AI_EMBEDDING_API_KEY`, nhà cung cấp đang dùng và công tắc trong CMS → Trợ lý AI. |
| Trợ lý AI báo cần nhập lại khóa | `AI_SECRET_KEY` hoặc `TOTP_ENCRYPTION_KEY` đã đổi; nhập lại API key của nhà cung cấp. |
| Trợ lý trả lời bằng nội dung cũ | CMS → Trợ lý AI → **Lập chỉ mục ngay**. |
| Rò rỉ/nghi lộ secret | Xoay khóa (`JWT_ACCESS_SECRET`, `MEDIA_URL_SIGNING_SECRET`, `TOTP_ENCRYPTION_KEY`), buộc đăng nhập lại; lưu ý đổi TOTP key = reset 2FA toàn hệ thống. |

---

## 11. Tài liệu liên quan

- API: [`docs/api/README.md`](../api/README.md), Swagger `/api/docs`, spec [`docs/api/openapi.json`](../api/openapi.json).
- CMS: [`docs/guides/cms-user-guide.md`](../guides/cms-user-guide.md).
- Yêu cầu & nghiệm thu: [`docs/requirements.md`](../requirements.md), [`docs/handover/acceptance-report.md`](./acceptance-report.md).
- Kiến trúc: [`docs/architecture/`](../architecture/).
- Bài viết, bản tin, trợ lý AI: [be/15](../architecture/be/15-posts-and-comments.md),
  [be/16](../architecture/be/16-newsletter.md), [be/17](../architecture/be/17-ai-assistant.md).
- Triển khai: [`docs/deployment/`](../deployment/).
