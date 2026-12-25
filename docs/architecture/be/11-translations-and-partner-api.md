# 11 — Đa ngôn ngữ (CMS i18n) và Cổng API Đối tác (`modules/translations/`, `modules/partner-api-keys/`)

> Mã nguồn: `back-end/src/modules/translations/` và `back-end/src/modules/partner-api-keys/`.

## 1. Module Bản dịch Đa ngôn ngữ (`TranslationsModule`)

Quản lý toàn bộ chuỗi giao diện đa ngôn ngữ cho trang khách và CMS, đồng bộ 6 mã ngôn ngữ với front-end (`translations/constants/locales.ts`):

- **`SUPPORTED_LOCALES`**: `vi` (ngôn ngữ gốc), `en`, `fr`, `zh`, `ko`, `ja`.
- **`TARGET_LOCALES`**: 5 ngôn ngữ đích `en`, `fr`, `zh`, `ko`, `ja` (dùng cho thống kê tiến độ và lọc thiếu bản dịch).
- **`OPTIONAL_CONTENT_LOCALES`**: `fr`, `zh`, `ko`, `ja` (khi xuất bản hiện vật, thiếu các ngôn ngữ này sẽ tự động fallback về `vi`).
- **`sanitizeValues()`**: lọc map JSONB từ client để chỉ giữ các khóa nằm trong `SUPPORTED_LOCALES`, ép kiểu chuỗi và `trim()` khoảng trắng thừa trước khi lưu DB.

### Entity `Translation` (`translations`) & Endpoint
- Bảng `translations` lưu `namespace` (unique `UQ_translations_namespace`, tối đa 160 ký tự), `context`, `category` (`exhibit` | `room` | `ui` | `audio`) và cột JSONB `values` chứa bản dịch theo từng locale. Migration #14 tạo thêm `IDX_translations_category_namespace (category, namespace)` và index GIN trigram `IDX_translations_search_trgm` (extension `pg_trgm`) trên biểu thức `namespace || ' ' || context || ' ' || coalesce(values->>'vi', '')` để tìm `ILIKE` nhanh mà không quét toàn bảng.
- **Public (`PublicTranslationsController`)**:
  - `GET /api/public/translations` (`@Public()`, `PublicRateLimitGuard`): trả từ điển chuỗi giao diện công khai cho Web/Mobile visitor.
- **Admin (`TranslationsController` — `/api/translations`)**:
  - `GET /api/translations` (`translation:read`): phân trang **keyset theo `namespace`** (`ListTranslationsQueryDto`: `limit` 1..100 mặc định 20, `cursor` mã hóa `base64url` của `namespace` cuối trang trước — trả `400` nếu cursor sai định dạng, `category`, `q` tìm trong namespace/context/tiếng Việt, `missing` lọc chuỗi chưa có bản dịch cho một `TargetLocale`). Trả `CursorPage<TranslationResponse>` (`{ items, nextCursor }`).
  - `GET /api/translations/stats` (`translation:read`): trả `{ total, translated: Record<TargetLocale, number> }` đo tiến độ dịch toàn bảng trong một câu `COUNT(*) FILTER (...)`.
  - `POST /api/translations`, `PATCH /api/translations/:id`, `DELETE /api/translations/:id` (`translation:manage`, gắn `@Audit(...)`): tạo, sửa hoặc xóa bản dịch từ giao diện CMS i18n.

## 2. Module API Key & Cổng Đối tác (`PartnerApiKeysModule`)

Cho phép đối tác tích hợp đọc dữ liệu bảo tàng đã xuất bản qua một cổng riêng `/api/partner/v1/*` mà không dùng JWT admin. Tài liệu gửi đối tác: [hướng dẫn tích hợp](../../guides/partner-api-guide.md).

### Entity `PartnerApiKey` (`partner_api_keys`)
- Lưu `partner_name`, `label`, `scopes` (JSONB mảng string), `status` (`active` / `revoked`), `key_prefix` (hiển thị định danh), **`key_hash`** (`char(64)` SHA-256 unique — không bao giờ lưu plaintext key), `last4` / `env`, `expires_at`, `last_used_at`, `revoked_at`, `rate_limit_per_minute` (mặc định `60`), `is_deleted`, `deleted_at`.

### Phạm vi quyền (`constants/scopes.ts`)
6 scope hợp lệ: `public:read`, `exhibits:read`, `rooms:read`, `media:read`, `tour:embed`, `analytics:read`.
- Hàm `hasScope()` quy ước **`public:read` bao trùm** 4 scope đọc nội dung (`rooms:read`, `exhibits:read`, `media:read`, `tour:embed`), nhưng **không** bao gồm `analytics:read`.

### Endpoint Quản trị & Cổng Đối tác
| Controller | Method & Route | Guard / Scope / Quyền | Mô tả |
|---|---|---|---|
| `PartnerApiKeysController` | `GET /api/partner-api-keys` | `apikey:read` | Danh sách API key (chỉ hiển thị prefix, không lộ key gốc) |
| `PartnerApiKeysController` | `POST /api/partner-api-keys` | `apikey:manage`, `@Audit('apikey.create')` | Cấp key mới (trả plaintext **duy nhất 1 lần** khi tạo) |
| `PartnerApiKeysController` | `POST /api/partner-api-keys/:id/revoke` | `apikey:manage`, `@Audit('apikey.revoke')` | Thu hồi ngay lập tức API key |
| `PartnerApiKeysController` | `DELETE /api/partner-api-keys/:id` | `apikey:manage`, `@Audit('apikey.delete')` | Xóa mềm API key |
| `PartnerApiController` | `GET /api/partner/v1/rooms` | `@Public()`, `PartnerApiKeyGuard` (`rooms:read`) | Danh sách phòng công khai |
| `PartnerApiController` | `GET /api/partner/v1/rooms/:slug` | `@Public()`, `PartnerApiKeyGuard` (`exhibits:read`) | Chi tiết phòng & hiện vật đã xuất bản |
| `PartnerApiController` | `GET /api/partner/v1/rooms/:slug/tour` | `@Public()`, `PartnerApiKeyGuard` (`tour:embed`) | Danh sách điểm dừng tour theo `displayOrder` |
| `PartnerApiController` | `GET /api/partner/v1/rooms/:slug/exhibits/:exhibitId/model` | `@Public()`, `PartnerApiKeyGuard` (`media:read`) | Stream GLB `model/gltf-binary` với `AbortController` hủy đọc Storage khi đối tác ngắt kết nối |

### Thứ tự kiểm tra trong `PartnerApiKeyGuard`

```mermaid
flowchart LR
    Req["Request tới /api/partner/v1/*<br/>Header: X-API-Key"] --> Auth["Băm SHA-256 & kiểm active/chưa hết hạn"]
    Auth -->|Sai / Revoked / Hết hạn| E401["401 Unauthorized"]
    Auth -->|Hợp lệ| RL["PartnerRateLimiter<br/>(rate_limit_per_minute của key)"]
    RL -->|Vượt ngưỡng| E429["429 Too Many Requests<br/>+ Retry-After"]
    RL -->|Còn hạn mức| Scope["Kiểm @PartnerScope + hasScope()"]
    Scope -->|Thiếu scope| E403["403 Forbidden"]
    Scope -->|Đủ scope| Ok["Gắn req.partner + ghi last_used_at -> Handler"]
```
