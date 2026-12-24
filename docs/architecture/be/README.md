# Kiến trúc Backend & Các Module — Aura Museum API

> Phạm vi: toàn bộ ứng dụng `back-end/` (**NestJS 10 + TypeScript + TypeORM + PostgreSQL**).
> Tài liệu phản ánh **mã nguồn đang chạy trên `dev`** gồm tầng hạ tầng (`common/`, `config/`, `database/`) và **17 module nghiệp vụ** trong `back-end/src/modules/`.

Tài liệu này bổ sung chi tiết triển khai cho bản thiết kế tổng thể tại [02-backend-architecture.md](../02-backend-architecture.md) và quy ước mã nguồn tại [coding-conventions.md](coding-conventions.md).

## Tổng quan 17 module trong `back-end/src/modules/`

| Nhóm | Module | Trách nhiệm chính | Entity sở hữu |
|---|---|---|---|
| Xác thực & phân quyền | `auth` | Đăng nhập, JWT access, refresh token xoay vòng, phiên thiết bị, 2FA TOTP | `RefreshSession`, `UserRecoveryCode` |
| Xác thực & phân quyền | `users` | CRUD tài khoản quản trị, xóa mềm/khôi phục, gán vai trò | `User`, `UserRole` |
| Xác thực & phân quyền | `roles` | Vai trò, danh mục 39 quyền `resource:action`, ma trận phân quyền | `Role`, `Permission`, `RolePermission` |
| Nhật ký & thông báo | `audit` | Nhật ký append-only, `@Audit()` interceptor, `PermissionDeniedFilter`, xuất CSV | `AuditLog` |
| Nhật ký & thông báo | `notifications` | Chuông thông báo trong CMS theo người dùng, bộ đếm chưa đọc | `Notification` |
| Nội dung bảo tàng | `rooms` | CRUD phòng trưng bày, API public chỉ đọc, bản dịch JSONB | `Room` |
| Nội dung bảo tàng | `exhibits` | Hiện vật, phiên bản (`ExhibitRevision`), hotspot, 5 bục Gallery V1, tìm kiếm, import/export, sitemap | `Exhibit`, `ExhibitRevision`, `Hotspot` |
| Nội dung bảo tàng | `media` | Upload & kiểm tra byte thực tế, sinh ảnh thu nhỏ WebP (`sharp`, `?w=`), lưu trữ Local/Supabase, URL ký HMAC, Range/304, hàng đợi upload bất đồng bộ | `Media`, `MediaUploadJob` |
| Kiểm duyệt & báo cáo | `moderation` | Hàng chờ duyệt `in_review`, diff song ngữ, publish/reject, ẩn/hiện hiện vật | *(dùng `Exhibit`, `ExhibitRevision`)* |
| Kiểm duyệt & báo cáo | `content-reports` | Khách gửi báo cáo vi phạm (throttle), phân công/xử lý/bỏ qua phía admin | `ContentReport` |
| Bài viết & tương tác khách | `posts` | Bài viết TipTap có quy trình duyệt, lượt xem/thích, bình luận kiểm duyệt trước | `Post`, `PostMedia`, `PostLike`, `PostComment` |
| Bài viết & tương tác khách | `newsletter` | Đăng ký bản tin xác nhận hai bước, gửi email hiện vật mới theo cron hoặc bấm tay | `NewsletterSubscriber`, `NewsletterAnnouncedExhibit` |
| Bài viết & tương tác khách | `ai-assistant` | Trợ lý hỏi đáp RAG trên nội dung công khai, quản lý nhà cung cấp LLM, thống kê câu hỏi | `AiProvider`, `AiSettings`, `AiContentChunk`, `AiQuestion` |
| Đa ngôn ngữ & tích hợp | `translations` | Bản dịch chuỗi giao diện CMS/Public cho 6 ngôn ngữ (`vi, en, fr, zh, ko, ja`), phân trang keyset & tiến độ dịch `/stats` | `Translation` |
| Đa ngôn ngữ & tích hợp | `partner-api-keys` | Cổng đối tác `/api/partner/v1/*`, API key băm SHA-256, scope và rate limit theo key | `PartnerApiKey` |
| Quan sát & vận hành | `stats` | Tổng hợp số liệu Dashboard admin (overview, biểu đồ 14 ngày, dung lượng media) | *(chỉ đọc tổng hợp)* |
| Quan sát & vận hành | `health` | Probe liveness `/api/health` và readiness `/api/health/ready` (`SELECT 1`) | *(không có entity)* |

## Sơ đồ phụ thuộc tổng thể

```text
AppModule
├── ConfigModule (isGlobal: ai, app, database, jwt, mail, media, reports + validateEnvironment)
├── ScheduleModule (cron dọn phiên, media mồ côi, đăng ký bản tin; gửi bản tin; lập chỉ mục AI)
├── DatabaseModule (TypeORM DataSource: 28 entities, synchronize=false)
├── CommonModule (@Global: TransactionManager, PasswordService, PublicRateLimiter)
├── AuthModule (APP_GUARD: JwtAuthGuard -> ActiveSessionGuard -> PermissionsGuard)
│   ├── UsersModule ──► RolesModule
│   └── AuditModule (APP_INTERCEPTOR: AuditInterceptor; Filter: PermissionDeniedFilter)
├── RoomsModule ──► ExhibitsModule ──► MediaModule (Local / Supabase Storage)
├── ModerationModule ──► ExhibitsModule (RevisionPublishGate) + NotificationsModule
├── ContentReportsModule (ThrottlerModule) ──► NotificationsModule + UsersModule
├── PostsModule ──► MediaModule (ảnh trong bài)
├── NewsletterModule (SMTP + cron 08:00) ──► ExhibitsModule
├── AiAssistantModule (Gemini embedding + LLM) ──► ExhibitsModule + entity Post
├── TranslationsModule
├── PartnerApiKeysModule (PartnerApiKeyGuard) ──► ExhibitsModule + RoomsModule
├── StatsModule (chỉ đọc tổng hợp)
└── HealthModule (liveness + readiness)
```

## Mục lục tài liệu

| # | Tài liệu | Nội dung |
|---|---|---|
| — | [coding-conventions.md](coding-conventions.md) | Quy ước đặt tên, cấu trúc 3 lớp Controller → Service → Repository và chuẩn DTO |
| — | [public-exhibit-search.md](public-exhibit-search.md) | Chi tiết thiết kế API tìm kiếm hiện vật công khai (`GET /api/rooms/search`, VT-077) |
| 01 | [01-bootstrap-and-config.md](01-bootstrap-and-config.md) | Khởi động NestJS (`main.ts`, `AppModule`), pipeline HTTP, namespace cấu hình và kiểm định biến môi trường |
| 02 | [02-common-infrastructure.md](02-common-infrastructure.md) | `CommonModule`, `BaseRepository`, `countRows`, `CursorPage`, `TransactionManager`, `ApiResponse`, ngoại lệ, bảo mật và 39 quyền RBAC |
| 03 | [03-database-migrations-and-seeds.md](03-database-migrations-and-seeds.md) | `DatabaseModule`, 28 entity TypeORM, lịch sử 22 migration và các script seed/Supabase/`media:variants` |
| 04 | [04-auth-and-sessions.md](04-auth-and-sessions.md) | JWT access, `RefreshSession` xoay vòng, `ActiveSessionGuard`, rate limit và 2FA TOTP |
| 05 | [05-users-and-roles-rbac.md](05-users-and-roles-rbac.md) | Quản lý tài khoản, vai trò, 39 quyền RBAC, xóa mềm/khôi phục và thu hồi phiên |
| 06 | [06-rooms-module.md](06-rooms-module.md) | CRUD phòng quản trị, API public chỉ đọc, bản dịch JSONB đa ngôn ngữ và bảo vệ xóa mềm |
| 07 | [07-exhibits-and-revisions.md](07-exhibits-and-revisions.md) | `Exhibit`/`ExhibitRevision`/`Hotspot`, 5 bục Gallery V1, `RevisionPublishGate`, 6 slot media, import/export và sitemap |
| 08 | [08-media-and-upload-jobs.md](08-media-and-upload-jobs.md) | Kiểm định byte thực tế, ảnh thu nhỏ WebP (`sharp`, `?w=`), Local/Supabase driver, phân phối ký HMAC/Range/304, dọn mồ côi và upload jobs bất đồng bộ |
| 09 | [09-moderation-and-content-reports.md](09-moderation-and-content-reports.md) | Hàng chờ kiểm duyệt, diff đa ngôn ngữ, publish/reject/hide và quy trình báo cáo vi phạm (throttled) |
| 10 | [10-audit-and-notifications.md](10-audit-and-notifications.md) | Nhật ký `@Audit`/`PermissionDeniedFilter`, xuất CSV và hệ thống thông báo chuông CMS |
| 11 | [11-translations-and-partner-api.md](11-translations-and-partner-api.md) | Hệ thống bản dịch 6 ngôn ngữ và cổng đối tác `/api/partner/v1/*` (SHA-256 key, scope, rate limit) |
| 12 | [12-stats-and-health.md](12-stats-and-health.md) | Thống kê Dashboard admin (`overview`, `charts`, `storage`) và probe liveness/readiness |
| 13 | [13-testing-and-verification.md](13-testing-and-verification.md) | Danh mục 120 file `*.spec.ts`, cổng coverage 80%, fuzzing, k6/upload-jobs load test và diễn tập DB |
| 14 | [14-troubleshooting-and-operations.md](14-troubleshooting-and-operations.md) | Sổ tay xử lý sự cố env/CORS/refresh/rate-limit/publish-gate/media/readiness/email/AI |
| 15 | [15-posts-and-comments.md](15-posts-and-comments.md) | Bài viết, vòng đời duyệt, làm sạch nội dung TipTap, lượt xem/thích và bình luận |
| 16 | [16-newsletter.md](16-newsletter.md) | Bản tin email: xác nhận hai bước, gửi hằng ngày, SMTP |
| 17 | [17-ai-assistant.md](17-ai-assistant.md) | Trợ lý AI: chỉ mục, luồng RAG, nhà cung cấp, hạn mức, quyền riêng tư |

## Nguyên tắc kiến trúc cốt lõi

1. **Controller → Service → Repository**: chỉ tầng Repository gọi TypeORM `Repository`/`QueryBuilder`; Service nhận và trả DTO, không bao giờ lộ entity thô hay trường nhạy cảm (`passwordHash`, `totpSecretEnc`, `tokenHash`, `keyHash`).
2. **Mặc định khóa, mở tường minh**: 3 guard toàn cục chạy trên mọi route; chỉ route public mới gắn `@Public()`.
3. **Giao dịch nguyên tử qua `TransactionManager`**: mọi thao tác liên bảng (publish revision, bulk delete/restore, bật 2FA, dọn thùng rác) truyền `EntityManager` chung để đảm bảo nhất quán và khóa bản ghi (`FOR SHARE` / `FOR UPDATE`).
4. **Schema đổi qua migration**: `synchronize: false` cố định trên mọi môi trường; mọi thay đổi lược đồ đi qua `src/database/migrations/`.

## Hạn chế hiện tại & Việc cần lưu ý khi mở rộng

| # | Hạng mục | Ghi chú kỹ thuật | Tài liệu liên quan |
|---|---|---|---|
| 1 | Rate limiter lưu trong bộ nhớ tiến trình | `PublicRateLimiter`, `AuthRateLimiter`, `PartnerRateLimiter` dùng `Map` trong RAM; khi scale nhiều instance backend cần chuyển sang store dùng chung (Redis) | [02](02-common-infrastructure.md), [04](04-auth-and-sessions.md), [11](11-translations-and-partner-api.md) |
| 2 | Hàng đợi upload bất đồng bộ chạy in-process | `MediaUploadJobService` giới hạn theo tiến trình (`MEDIA_UPLOAD_JOB_CONCURRENCY`); đa instance cần broker/worker rời nếu lưu lượng upload lớn | [08](08-media-and-upload-jobs.md) |
| 3 | Job dọn media mồ côi mặc định `dry-run` | `MEDIA_ORPHAN_CLEANUP=dry-run` để tránh xóa nhầm file; cần rà log 03:30 trước khi bật `on` trên production | [08](08-media-and-upload-jobs.md), [14](14-troubleshooting-and-operations.md) |
| 4 | Integration test cần DB cục bộ riêng | Các file `*.integration.spec.ts` chỉ chạy khi đặt biến `*_TEST_DATABASE_URL` tương ứng trỏ tới PostgreSQL local | [13](13-testing-and-verification.md) |
| 5 | Chỉ mục AI và bộ hẹn lập lại nằm trong tiến trình | Vector nạp vào RAM, hẹn 60 giây bằng timer; nhiều instance sẽ lập chỉ mục trùng nhau và tốn lượt embedding | [17](17-ai-assistant.md) |
| 6 | Cron chạy ở mọi instance | Bản tin chống gửi trùng nhờ bước giành hiện vật trong DB; chỉ mục AI thì chưa có khóa chung | [16](16-newsletter.md), [17](17-ai-assistant.md) |
| 7 | API đọc bài viết chưa giới hạn tần suất | Các `GET /api/public/posts*` không gắn `PublicRateLimitGuard`; thích, xem và bình luận thì có throttle | [15](15-posts-and-comments.md) |
| 8 | Gửi bản tin chưa ghi audit | `POST /api/newsletter/digest/send` không có `@Audit` | [16](16-newsletter.md) |
