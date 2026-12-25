# 03 — Cơ sở dữ liệu, Migration và Seed

> Mã nguồn: `back-end/src/database/database.module.ts`, `back-end/src/config/data-source.ts`, `back-end/src/database/migrations/*`, `back-end/src/database/seeds/*`, `back-end/src/database/scripts/*`.

## 1. Kết nối `DatabaseModule` và `data-source.ts`

`DatabaseModule` gọi `TypeOrmModule.forRoot({ ...dataSource.options, autoLoadEntities: false })`, dùng chung đúng một đối tượng `DataSource` với TypeORM CLI để đảm bảo danh sách entity và migration ở runtime luôn trùng khớp 100% với CLI.

- **`synchronize: false`**: cố định, không bao giờ tự sửa bảng khi boot app.
- **TLS / SSL (`sslOptions()`)**:
  - Khi `DATABASE_SSL !== 'true'`: không bật SSL (dùng cho PostgreSQL local/Docker).
  - Khi `DATABASE_SSL === 'true'` và có `DATABASE_SSL_CA`: đọc tệp chứng chỉ CA để xác thực chứng chỉ server (khuyến nghị cho Supabase).
  - Khi `DATABASE_SSL === 'true'` và không có `DATABASE_SSL_CA`: bật mã hóa với `rejectUnauthorized: false` (chỉ dùng tạm thời).

## 2. Danh mục 28 Entity đã đăng ký trong `dataSource`

| # | Entity | Bảng PostgreSQL | Module sở hữu |
|---|---|---|---|
| 1 | `Room` | `rooms` | `rooms` |
| 2 | `Exhibit` | `exhibits` | `exhibits` |
| 3 | `ExhibitRevision` | `exhibit_revisions` | `exhibits` |
| 4 | `Hotspot` | `hotspots` | `exhibits` |
| 5 | `Media` | `media` | `media` |
| 6 | `MediaUploadJob` | `media_upload_jobs` | `media` |
| 7 | `User` | `users` | `users` |
| 8 | `Role` | `roles` | `roles` |
| 9 | `Permission` | `permissions` | `roles` |
| 10 | `UserRole` | `user_roles` | `users` |
| 11 | `RolePermission` | `role_permissions` | `roles` |
| 12 | `RefreshSession` | `refresh_sessions` | `auth` |
| 13 | `UserRecoveryCode` | `user_recovery_codes` | `auth` |
| 14 | `ContentReport` | `content_reports` | `content-reports` |
| 15 | `AuditLog` | `audit_logs` | `audit` |
| 16 | `Translation` | `translations` | `translations` |
| 17 | `PartnerApiKey` | `partner_api_keys` | `partner-api-keys` |
| 18 | `Notification` | `notifications` | `notifications` |
| 19 | `Post` | `posts` | `posts` |
| 20 | `PostMedia` | `post_media` | `posts` |
| 21 | `PostLike` | `post_likes` | `posts` |
| 22 | `PostComment` | `post_comments` | `posts` |
| 23 | `NewsletterSubscriber` | `newsletter_subscribers` | `newsletter` |
| 24 | `NewsletterAnnouncedExhibit` | `newsletter_announced_exhibits` | `newsletter` |
| 25 | `AiProvider` | `ai_providers` | `ai-assistant` |
| 26 | `AiSettings` | `ai_settings` | `ai-assistant` |
| 27 | `AiContentChunk` | `ai_content_chunks` | `ai-assistant` |
| 28 | `AiQuestion` | `ai_questions` | `ai-assistant` |

## 3. Lịch sử 23 Migration (`src/database/migrations/`)

Toàn bộ lược đồ hiện tại được dựng tuần tự qua **23 file migration**:

| # | Timestamp & Tên migration | Thay đổi chính |
|---|---|---|
| 1 | `1791483209234-AlignMuseumMvpSchema` | Khởi tạo extension (`uuid-ossp`, `citext`) và lược đồ nền MVP (rooms, exhibits, revisions, hotspots, media, users, roles, permissions, sessions, reports, audit) |
| 2 | `1791948600000-ExtendMediaUploadPipeline` | Mở rộng bảng `media` cho pipeline kiểm tra định dạng, checksum, rights, alt text và xóa mềm |
| 3 | `1792073130413-AddRevisionLocalizedMedia` | Thêm các cột media đa ngôn ngữ (`audio_en_media_id`, `subtitle_vi_media_id`, `subtitle_en_media_id`) và partial index trên `exhibit_revisions` |
| 4 | `1792150000000-WidenHotspotLabel` | Mở rộng độ dài nhãn hotspot hỗ trợ mô tả đa ngôn ngữ/chi tiết hơn |
| 5 | `1792943375524-AddRefreshSessionDeviceInfo` | Bổ sung thông tin thiết bị (`signed_in_at`, `user_agent`, `ip`) vào `refresh_sessions` cho quản lý phiên đăng nhập |
| 6 | `1793033761577-SoftDeleteRoles` | Bổ sung `is_deleted`, `deleted_at` và partial unique index `UQ_roles_code_active` cho `roles` |
| 7 | `1793300000000-AddTranslationsAndPartnerApiKeys` | Tạo bảng `translations` (CMS i18n) và `partner_api_keys` (tích hợp đối tác) |
| 8 | `1793400000000-PartnerApiKeyRateLimitAndSoftDelete` | Thêm `rate_limit_per_minute`, `is_deleted`, `deleted_at` cho `partner_api_keys` |
| 9 | `1793500000000-AuditNullableResourceAndClientInfo` | Cho phép `resource_id` nullable và bổ sung `ip`, `user_agent` vào `audit_logs` |
| 10 | `1793600000000-AddNotifications` | Tạo bảng `notifications` kèm index `(user_id, created_at)` và partial index chưa đọc |
| 11 | `1793700000000-AddTwoFactor` | Thêm các cột TOTP (`totp_enabled_at`, `totp_secret_enc`, `totp_pending_enc`, `totp_last_step`) vào `users` và tạo bảng `user_recovery_codes` |
| 12 | `1793800000000-AddMediaUploadJobs` | Tạo bảng `media_upload_jobs` cho hàng đợi upload bất đồng bộ hỗ trợ `idempotency_key` |
| 13 | `1793900000000-AddRoomTranslations` | Thêm cột JSONB `translations` cho bảng `rooms` |
| 14 | `1794000000000-AddTranslationsPagingIndexes` | Bật extension `pg_trgm`; tạo `IDX_translations_category_namespace` và index GIN trigram `IDX_translations_search_trgm` phục vụ phân trang keyset & tìm `ILIKE` |
| 15 | `1794100000000-AddAuditLogListIndexes` | Thêm 3 index danh sách cho `audit_logs`: `(occurred_at, id)`, partial `(actor_id, occurred_at, id) WHERE actor_id IS NOT NULL`, và `(action, occurred_at, id)` |
| 16 | `1794200000000-AddAdminListIndexes` | Thêm 3 partial index cho danh sách CMS: `IDX_media_library_created` (`is_deleted = false`), `IDX_media_trash_deleted` (`is_deleted = true`), `IDX_exhibit_revisions_review_queue` (`state = 'in_review'`) |
| 17 | `1794300000000-AddMediaImageVariants` | Thêm cột `width`, `height`, `variants` (`jsonb DEFAULT '{}'`) và ràng buộc `CHK_media_dimensions` cho bảng `media` để lưu ảnh thu nhỏ WebP |
| 18 | `1794400000000-AddExhibitPublicSearchText` | Thêm cột generated `public_search_text` trên `exhibit_revisions` và index GIN trigram partial `IDX_exhibit_revisions_public_search_trgm` (`state = 'approved'`) cho tìm kiếm công khai |
| 19 | `1794500000000-AddHotspotsRevisionIndex` | Thêm `IDX_hotspots_revision_order (revision_id, display_order)` |
| 20 | `1794600000000-CreatePosts` | Tạo `posts`, `post_media`, `post_likes`, `post_comments`; thêm 8 quyền `post:*`, `comment:moderate` và gán cho 3 vai trò mặc định |
| 21 | `1794700000000-CreateNewsletter` | Tạo `newsletter_subscribers`, `newsletter_announced_exhibits`; đánh dấu sẵn mọi hiện vật đang công khai là đã thông báo |
| 22 | `1794800000000-CreateAiAssistant` | Tạo `ai_providers`, `ai_settings`, `ai_content_chunks`, `ai_questions` |
| 23 | `1794900000000-FoldExhibitPublicSearchText` | Tạo lại cột `public_search_text` để tìm không dấu. Giống migration 18: ghi lại và khóa ghi bảng `exhibit_revisions` |

> **Migration 18 ghi lại toàn bộ bảng `exhibit_revisions` và khóa ghi trong lúc chạy.** Nên chạy ngoài giờ biên tập.
>
> Migration 20 tự gán quyền cho `admin`, `moderator`, `editor`; vai trò tự tạo thì admin phải tự cấp. Các tính năng mới có thêm chuỗi giao diện, nên deploy bằng `npm run db:deploy` để nạp luôn bản dịch.

### Quy tắc an toàn migration

- Chỉ người phụ trách database chạy `npm run migration:run` / `migration:revert` trên DB dùng chung.
- Không sửa hoặc xóa file migration đã chạy; luôn tạo migration mới cho thay đổi tiếp theo.
- Không chỉnh sửa thủ công bảng `public.migrations` do TypeORM quản lý.

## 4. Các script Seed và Tiện ích lưu trữ (`src/database/seeds/`, `scripts/`)

| Lệnh npm | File nguồn | Chức năng & Tính an toàn (Idempotency) |
|---|---|---|
| `npm run seed` | `seeds/seed.ts` | Tạo đủ 39 quyền, 3 vai trò mặc định (`admin`, `moderator`, `editor`) và tài khoản admin đầu tiên từ `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`. Bảo toàn cấu hình RBAC hiện có (kiểm chứng bởi `seed-rbac-preservation.spec.ts`). |
| `npm run seed:translations` | `seeds/seed-translations.ts` | Nạp bộ chuỗi UI công khai từ `public-ui-strings.ts` vào bảng `translations` cho 6 ngôn ngữ. Chỉ thêm key/ngôn ngữ còn thiếu, không ghi đè bản Admin đã sửa. |
| `npm run check:translations` | `seeds/seed-translations.ts --check` | Không ghi; thoát mã 1 nếu DB thiếu key hoặc ngôn ngữ so với seed. |
| `npm run db:deploy` | — | `migration:run` rồi `seed:translations`; chạy mỗi lần deploy để chuỗi giao diện mới có đủ bản dịch. |
| `npm run seed:demo` | `seeds/seed-demo-content.ts` | Thêm 5 hiện vật `[Mẫu]` đã xuất bản vào phòng `phong-lich-su-quan-su-viet-nam` trong 1 transaction có khóa phòng; bỏ qua bản ghi đã tồn tại, không ghi đè chỉnh sửa của admin. |
| `npm run seed:models` | `seeds/seed-storage-models.ts` | Tải và kiểm SHA-256 đủ 5 model GLB từ Supabase Storage trước khi tạo phòng `bo-suu-tap-glb`, 5 bản ghi `media` và 5 cặp `exhibit`/`exhibit_revision`. |
| `npm run media:upload-supabase` | `scripts/upload-media-to-supabase.ts` | Tiện ích tải các file media mẫu/cục bộ lên bucket private `SUPABASE_STORAGE_BUCKET` của Supabase Storage. |
| `npm run media:variants` | `scripts/generate-image-variants.ts` | Backfill ảnh thu nhỏ WebP (`width`, `height`, `variants`) theo lô 50 bản ghi cho các media ảnh cũ có `width IS NULL`, `processing_state = 'ready'`, `is_deleted = false` (hỗ trợ `--dry-run`; chạy lại an toàn, bỏ qua ảnh đã xóa mềm). |

## 5. Sơ đồ quan hệ tổng quát giữa 28 bảng

```mermaid
erDiagram
    users ||--o{ user_roles : "has"
    roles ||--o{ user_roles : "assigned_to"
    roles ||--o{ role_permissions : "grants"
    permissions ||--o{ role_permissions : "mapped"
    users ||--o{ refresh_sessions : "owns"
    users ||--o{ user_recovery_codes : "has_2fa_backup"
    users ||--o{ notifications : "receives"
    users ||--o{ audit_logs : "acts_as_actor"

    rooms ||--o{ exhibits : "contains"
    exhibits ||--o{ exhibit_revisions : "versions"
    exhibit_revisions ||--o{ hotspots : "defines"
    media ||--o{ exhibit_revisions : "referenced_by_6_slots"
    media ||--o{ media_upload_jobs : "produced_by"

    exhibits ||--o{ content_reports : "reported_on"
    users ||--o{ content_reports : "assigned_to"

    users ||--o{ posts : "writes"
    media ||--o{ posts : "cover"
    posts ||--o{ post_media : "embeds"
    media ||--o{ post_media : "used_in"
    posts ||--o{ post_likes : "liked_by_visitor"
    posts ||--o{ post_comments : "has"
    users ||--o{ post_comments : "moderates"
    exhibits ||--o| newsletter_announced_exhibits : "announced"

    translations {
        uuid id
        varchar namespace
        varchar category
        jsonb values
    }
    partner_api_keys {
        uuid id
        varchar partner_name
        char key_hash
        jsonb scopes
    }
    newsletter_subscribers {
        uuid id
        varchar email
        varchar status
    }
    ai_providers {
        uuid id
        varchar kind
        text api_key_sealed
        boolean is_active
    }
    ai_settings {
        int id
        boolean enabled
    }
    ai_content_chunks {
        uuid id
        varchar source_type
        uuid source_id
        real_array embedding
    }
    ai_questions {
        uuid id
        text question
        varchar status
    }
```
