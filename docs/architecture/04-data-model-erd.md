# 04 — Mô hình dữ liệu & ERD

> Đề xuất schema cho MVP + chỗ mở rộng phase 2/3. Người phụ trách DB (Thắng) chốt bản cuối;
> tài liệu này là điểm khởi đầu đã khớp với base code hiện có (`Room`, `Exhibit`, `Media`).

## 4.1 Nguyên tắc

- **Tách identity ↔ content qua Revision:** `Exhibit` giữ vị trí/thứ tự ổn định; nội dung (tên, mô tả,
  transcript, media) nằm trong `ExhibitRevision` có trạng thái `draft → pending → published → archived`.
  `Exhibit.currentRevisionId` trỏ bản **đang xuất bản** → API public chỉ đọc bản này.
- **Draft không lọt public:** query public luôn join theo `currentRevisionId` (published).
- **Audit append-only:** `AuditLog` chỉ insert, không update/delete.
- **Xóa mềm:** `users`, `roles`, `rooms`, `media`, `exhibits` có `is_deleted` + `deleted_at` (CHECK `is_deleted = (deleted_at IS NOT NULL)`);
  không xóa dòng, mọi truy vấn lọc bản ghi chưa xóa. Unique nghiệp vụ (vd mã vai trò) chỉ áp cho bản ghi chưa xóa.
  Media xóa mềm giữ file trên storage; hiện vật xóa mềm giữ revisions/hotspots.
- **UUID** khóa chính; `createdAt/updatedAt` mọi bảng; JSONB cho metadata/translations mở rộng.

## 4.2 ERD

```mermaid
erDiagram
    ROOM ||--o{ EXHIBIT : "chứa"
    EXHIBIT ||--o{ EXHIBIT_REVISION : "có lịch sử"
    EXHIBIT_REVISION }o--|| EXHIBIT : "current (published)"
    EXHIBIT_REVISION }o--o| MEDIA : "model (GLB)"
    EXHIBIT_REVISION }o--o| MEDIA : "image"
    EXHIBIT_REVISION }o--o| MEDIA : "audio vi / audio en"
    EXHIBIT_REVISION }o--o| MEDIA : "subtitle vi / subtitle en (WebVTT)"
    EXHIBIT_REVISION ||--o{ REPORT : "bị báo cáo"
    USER ||--o{ USER_ROLE : ""
    ROLE ||--o{ USER_ROLE : ""
    ROLE ||--o{ ROLE_PERMISSION : ""
    PERMISSION ||--o{ ROLE_PERMISSION : ""
    USER ||--o{ REFRESH_SESSION : "phiên đăng nhập"
    USER ||--o{ AUDIT_LOG : "thực hiện"
    USER ||--o{ EXHIBIT_REVISION : "tạo/sửa"
    USER ||--o{ REPORT : "xử lý"

    ROOM {
      uuid id PK
      string slug UK
      string name
      text description
      int displayOrder
      timestamptz createdAt
      timestamptz updatedAt
    }
    EXHIBIT {
      uuid id PK
      uuid roomId FK
      uuid currentRevisionId FK "revision đang published, nullable"
      float positionX
      float positionY
      float positionZ
      int displayOrder
      string status "visible | hidden"
      timestamptz createdAt
      timestamptz updatedAt
    }
    EXHIBIT_REVISION {
      uuid id PK
      uuid exhibitId FK
      int version
      string status "draft|pending|published|rejected|archived"
      string name
      text description
      text transcript
      uuid modelId FK "Media, nullable"
      uuid imageId FK "Media, nullable"
      uuid audioId FK "Media, nullable — audio tiếng Việt"
      uuid audioEnId FK "Media, nullable (Task 9)"
      uuid subtitleViId FK "Media, nullable (Task 9)"
      uuid subtitleEnId FK "Media, nullable (Task 9)"
      jsonb translations "i18n phase 3"
      uuid createdBy FK
      uuid reviewedBy FK "nullable"
      text reviewNote "lý do reject/hide"
      timestamptz createdAt
      timestamptz publishedAt
    }
    MEDIA {
      uuid id PK
      string kind "model|image|audio|subtitle"
      text url
      string mimeType
      bigint sizeBytes
      string altText "nullable"
      string status "quarantine|ready"
      string checksum "sha256"
      uuid uploadedBy FK
      timestamptz createdAt
    }
    USER {
      uuid id PK
      citext email UK
      string passwordHash
      string displayName
      string status "active|disabled"
      boolean isDeleted
      timestamptz deletedAt
      timestamptz createdAt
      timestamptz updatedAt
    }
    ROLE {
      uuid id PK
      string code UK "chỉ trong vai trò chưa xóa; admin|moderator|editor có sẵn"
      string name
      boolean isDeleted "admin và vai trò đang gán không xóa được"
      timestamptz deletedAt
    }
    REFRESH_SESSION {
      uuid id PK
      uuid userId FK
      uuid familyId "= 1 phiên/thiết bị; claim sid của access token"
      char tokenHash UK "SHA-256, không lưu raw"
      uuid replacedById FK "token kế tiếp khi xoay vòng"
      timestamptz usedAt
      timestamptz revokedAt
      timestamptz expiresAt
      timestamptz signedInAt "giữ qua các lần xoay vòng"
      string userAgent
      string ip
      timestamptz createdAt "hoạt động gần nhất của thiết bị"
    }
    PERMISSION {
      uuid id PK
      string key UK "exhibit:update, media:upload, report:resolve..."
      string resource
      string action
      string description
    }
    USER_ROLE {
      uuid userId FK
      uuid roleId FK
    }
    ROLE_PERMISSION {
      uuid roleId FK
      uuid permissionId FK
    }
    REPORT {
      uuid id PK
      uuid revisionId FK "phiên bản bị báo cáo"
      string reason
      text detail
      string reporterContact "nullable"
      string status "open|reviewing|resolved|dismissed"
      uuid handledBy FK "nullable"
      text resolutionNote
      timestamptz createdAt
      timestamptz resolvedAt
    }
    AUDIT_LOG {
      uuid id PK
      uuid actorId FK "null khi chưa đăng nhập / hệ thống"
      string action "auth.login|exhibit.publish|user.create..."
      string resourceType
      uuid resourceId "null khi không gắn tài nguyên"
      uuid revisionId FK "nullable"
      text reason "nullable, JSON chi tiết"
      string requestId
      string ip "nullable"
      string userAgent "nullable"
      timestamptz occurredAt
    }
```

## 4.3 Bảng mở rộng (phase 3 — để trước chỗ, chưa làm MVP)

| Bảng | Mục đích |
|---|---|
| `API_KEY` → **đã có**: bảng `partner_api_keys` | `key_hash` (SHA-256), `scopes` (jsonb), `status`, `rate_limit_per_minute`, `expires_at`, `last_used_at`, `revoked_at`, xóa mềm `is_deleted`/`deleted_at` |
| `TRANSLATION` → **đã có**: bảng `translations` | chuỗi giao diện 6 ngôn ngữ (`namespace`, `category`, `values` jsonb); bản dịch hiện vật nằm trong cột JSONB của revision |
| `ANALYTICS_EVENT` | sự kiện truy cập để báo cáo + scheduled cleanup |

## 4.4 Trạng thái Revision (state machine)

```mermaid
stateDiagram-v2
    [*] --> draft: Editor tạo
    draft --> pending: gửi duyệt
    pending --> published: Moderator duyệt
    pending --> rejected: Moderator từ chối (kèm lý do)
    rejected --> draft: Editor sửa lại
    published --> archived: xuất bản revision mới hơn
    published --> hidden: tạm ẩn (vi phạm)
    hidden --> published: gỡ ẩn
```

## 4.5 Khác biệt với base hiện tại (cần migrate)

| Hiện tại | Đề xuất | Lý do |
|---|---|---|
| `Exhibit` chứa thẳng name/description/transcript/media | tách sang `ExhibitRevision` | cần lịch sử phiên bản + draft/published |
| chưa có | `User/Role/Permission/UserRole/RolePermission` | RBAC phân hệ quản trị |
| chưa có | `Report`, `AuditLog` | báo cáo vi phạm + nhật ký |
| `Media` tối giản | thêm `sizeBytes/status/checksum/uploadedBy` | upload pipeline + quarantine |

> Migration & seed 5 hiện vật mẫu: `database/migrations`, `database/seeds` (task #1 của Thắng).

## 4.6 Bảng bổ sung sau MVP

```mermaid
erDiagram
    USERS ||--o{ POSTS : "viết"
    USERS |o--o{ POSTS : "duyệt"
    MEDIA |o--o{ POSTS : "ảnh bìa"
    POSTS ||--o{ POST_MEDIA : "dùng ảnh"
    MEDIA ||--o{ POST_MEDIA : ""
    POSTS ||--o{ POST_LIKES : "được tim"
    POSTS ||--o{ POST_COMMENTS : "có bình luận"
    USERS |o--o{ POST_COMMENTS : "duyệt"
    EXHIBITS ||--o| NEWSLETTER_ANNOUNCED_EXHIBITS : "đã báo trong bản tin"

    POSTS {
      uuid id PK
      varchar slug "duy nhất trong bài chưa xóa"
      varchar title
      varchar excerpt "nullable"
      jsonb content "bản đang soạn"
      jsonb published "bản khách đọc, null = không đăng"
      uuid cover_media_id FK "nullable"
      varchar state "draft|in_review|rejected|published"
      uuid author_id FK
      uuid reviewer_id FK "nullable"
      text review_note
      timestamptz submitted_at
      timestamptz published_at
      int view_count
      int like_count
      int comment_count
      boolean is_deleted
      timestamptz deleted_at
    }
    POST_MEDIA {
      uuid post_id PK
      uuid media_id PK
      boolean live "ảnh thuộc bản đang đăng"
    }
    POST_LIKES {
      uuid post_id PK
      char visitor_hash PK "SHA-256"
      timestamptz created_at
    }
    POST_COMMENTS {
      uuid id PK
      uuid post_id FK
      varchar author_name
      text body
      varchar status "pending|approved|rejected"
      char visitor_hash
      uuid moderated_by FK "nullable"
      timestamptz moderated_at
    }
    NEWSLETTER_SUBSCRIBERS {
      uuid id PK
      varchar email UK
      varchar locale "vi|en"
      varchar status "pending|active"
      char confirm_token_hash "nullable"
      timestamptz confirm_expires_at
      varchar unsubscribe_token UK
      timestamptz consented_at
      timestamptz confirmed_at
    }
    NEWSLETTER_ANNOUNCED_EXHIBITS {
      uuid exhibit_id PK
      timestamptz announced_at
    }
    AI_PROVIDERS {
      uuid id PK
      varchar name
      varchar kind
      varchar base_url
      varchar model
      text api_key_sealed "AES-256-GCM"
      varchar api_key_last4
      real temperature
      int max_tokens
      boolean is_active "tối đa một dòng true"
    }
    AI_SETTINGS {
      int id PK "luôn là 1"
      boolean enabled
      int daily_limit
      int top_k
      real min_score
      text extra_instructions
    }
    AI_CONTENT_CHUNKS {
      uuid id PK
      varchar source_type "exhibit|post"
      uuid source_id
      int chunk_index
      varchar title
      varchar url
      text content
      real_array embedding "768 chiều"
      char content_hash
    }
    AI_QUESTIONS {
      uuid id PK
      text question
      text answer
      jsonb sources
      varchar status "answered|no_context|error|limited|disabled"
      varchar provider_name
      varchar model
      int prompt_tokens
      int completion_tokens
      int latency_ms
      real top_score
      varchar locale
      timestamptz created_at
    }
```

- `ai_content_chunks.source_id` **không có khóa ngoại** vì trỏ tới hai loại bảng; lần lập chỉ mục kế tiếp sẽ xóa đoạn của nội dung đã gỡ.
- Xóa tài khoản là xóa mềm, nên tác giả bài viết vẫn còn (`author_id` dùng `RESTRICT`).
- Lượt tim và bình luận chỉ lưu mã băm của thiết bị, không lưu IP. Email bản tin bị xóa hẳn khi khách hủy.

Danh sách đủ 28 bảng và 23 migration: [be/03](be/03-database-migrations-and-seeds.md).
