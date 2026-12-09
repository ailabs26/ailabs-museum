# 08 — Pipeline Media, Phân phối tệp và Hàng đợi Upload bất đồng bộ (`modules/media/`)

> Mã nguồn: `back-end/src/modules/media/` (`controllers/`, `entities/`, `services/`, `storage/`, `inspection/`, `repositories/`, `dto/`).

`MediaModule` chịu trách nhiệm toàn bộ vòng đời tài nguyên nhị phân (model 3D GLB, ảnh, audio MP3, phụ đề WebVTT): kiểm tra an toàn byte thực tế khi upload, lưu trữ trừu tượng qua driver Local/Supabase, phân phối có kiểm soát quyền và xử lý upload bất đồng bộ.

## 1. Entity `Media` (`media`) và Các định dạng được phép

Bảng `media` lưu metadata đầy đủ: `kind` (`model` | `image` | `audio` | `subtitle`), `storage_key` (unique), `mime_type` (xác định từ nội dung thực tế), `size_bytes` (`bigint`), `checksum_sha256` (`char(64)`), `processing_state` (`pending` | `ready` | `failed` | `quarantined`), `original_name`, `alt_text`, `source`, `author`, `license`, `width`, `height`, `variants` (`jsonb`, mặc định `{}`), `created_by`, `is_deleted`, `deleted_at`.

- **Ràng buộc & Index danh sách**: `CHK_media_dimensions` bảo đảm `(width IS NULL AND height IS NULL) OR (width > 0 AND height > 0)`. Hai partial index `IDX_media_library_created (created_at, id) WHERE is_deleted = false` và `IDX_media_trash_deleted (deleted_at, id) WHERE is_deleted = true` kết hợp `offset`/`limit` + `countRows()` trong `MediaRepository.listPaginated` tối ưu hóa tải thư viện và thùng rác CMS.

### Kiểm tra byte thực tế (`MediaInspectionService` — NFR-19)
Backend **không bao giờ tin** `Content-Type` hay phần mở rộng tên file client gửi lên. Mọi buffer tải lên phải qua 2 bước `identify()` (magic bytes) và `validateStructure()` (parse/decode cấu trúc):

| Định dạng (`MediaFormat`) | `MediaKind` | MIME chuẩn lưu DB | Giới hạn kích thước (1 MB = 1.000.000 B) |
|---|---|---|---|
| `glb` | `model` | `model/gltf-binary` | 10 MB |
| `jpeg` | `image` | `image/jpeg` | 2 MB |
| `png` | `image` | `image/png` | 2 MB |
| `webp` | `image` | `image/webp` | 2 MB |
| `mp3` | `audio` | `audio/mpeg` | 10 MB |
| `vtt` | `subtitle` | `text/vtt` | 1 MB |

- **Chống XSS / polyglot**: hàm `looksLikeMarkup()` từ chối tuyệt đối SVG, HTML, XML hoặc script (`MARKUP_REJECTED`).
- **Chống decompression bomb**: ảnh bị giới hạn cạnh tối đa `MAX_IMAGE_DIMENSION = 8192` px và dung lượng điểm ảnh sau giải nén tối đa `MAX_DECODED_IMAGE_BYTES = 100 MB`.

## 2. Lớp trừu tượng lưu trữ & Ảnh thu nhỏ WebP (`storage/`, `ImageVariantService`)

`MediaStorageService` ủy quyền ghi/đọc/xóa/liệt kê file cho một trong 2 driver tùy biến môi trường `MEDIA_STORAGE_DRIVER`:
- **`LocalStorageDriver` (`local`)**: lưu file trên đĩa cục bộ (phù hợp phát triển local & kiểm thử).
- **`SupabaseStorageDriver` (`supabase`)**: kết nối bucket private `SUPABASE_STORAGE_BUCKET` (mặc định `museum-assets`) bằng `SUPABASE_SECRET_KEY` (hoặc legacy `SUPABASE_SERVICE_ROLE_KEY`). Toàn bộ secret chỉ nằm trên back-end, không bao giờ gửi xuống trình duyệt.

### Sinh ảnh thu nhỏ WebP đáp ứng (`ImageVariantService` & `image-variant.utils.ts`)
Khi upload media loại `image` đạt trạng thái `ready`, `MediaService` gọi `ImageVariantService.generate()` (dùng `sharp`, `WEBP_QUALITY = 78`) ngay trước khi lưu DB:
- **Các bậc độ rộng cố định (`IMAGE_VARIANT_WIDTHS`)**: `[320, 640, 960, 1280]` px. Chỉ sinh các bậc nhỏ hơn độ rộng thật (sau khi xoay theo EXIF orientation `5–8`) và nhẹ hơn file gốc (không phóng to, không tạo bản thừa, không sao chép metadata EXIF/GPS).
- **Quy ước khóa lưu trữ**: `imageVariantKey(storageKey, width)` tạo `<storage_key>.w<px>.webp` lưu cạnh file gốc bằng `MediaStorageService.saveDerived()` (cho phép ghi đè idempotent khi gặp `EEXIST`); kích thước bản ghi lưu trong cột JSONB `media.variants` (`{ "<width>": <sizeBytes> }`).
- **Tối ưu không chặn upload**: nếu bước sinh biến thể gặp lỗi, `MediaService` vẫn lưu bản ghi với `width = null, height = null, variants = {}` (client dùng ảnh gốc) và có thể tạo bù sau qua `npm run media:variants` (`generate-image-variants.ts`, bỏ qua ảnh đã xóa mềm). Nếu ghi DB lỗi, cả file gốc lẫn các biến thể đã ghi đều được dọn rollback.
- **DTO quản trị (`MediaResponse`)**: trả thêm `width`, `height`, `variantWidths: number[]` (tăng dần) để CMS dựng `<url>&w=<px>` (hoặc `<url>?w=<px>` khi URL chưa có query).

## 3. Endpoint quản trị Media (`AdminMediaController` — `/api/admin/media`)

Tất cả route quản trị đều yêu cầu quyền `media:upload`:
- `GET /api/admin/media`, `GET /api/admin/media/:id`, `GET /api/admin/media/:id/content`
- `POST /api/admin/media/upload` (`@Audit('media.upload')`)
- `PATCH /api/admin/media/:id` (`@Audit('media.update')` — cập nhật `altText`, `rights`, `license`…)
- `DELETE /api/admin/media/:id`, `POST /api/admin/media/bulk-delete` (`@Audit('media.delete')`) — chặn xóa nếu còn revision tham chiếu (BR-21, `DeletionBlockedException`).
- `POST /api/admin/media/bulk-restore` (`@Audit('media.restore')`).

## 4. Phân phối tệp an toàn (`MediaDeliveryController`)

Route `GET /media/uploads/:directory/:fileName` nằm **ngoài tiền tố `/api`** (cấu hình loại trừ trong `main.ts`), gắn `@Public()` + `@UseGuards(PublicRateLimitGuard)` với `@PublicRateBucketOf('media')` (3000 req/phút/IP).

1. **Quyền truy cập tệp (`MediaDeliveryService.resolve`)**: chỉ trả tệp khi thỏa **một trong hai** điều kiện:
   - Được một `ExhibitRevision` đang công khai hiện hành (`published_revision_id` của hiện vật visible trong phòng active) tham chiếu; HOẶC
   - Có cặp query `?exp=<unix>&sig=<hmac>` hợp lệ được ký bằng `MEDIA_URL_SIGNING_SECRET` (`MediaUrlService`, hạn `MEDIA_SIGNED_URL_TTL_SECONDS = 900s`) cho chế độ Preview CMS.
   - Mọi trường hợp khác trả `404` thống nhất để tránh lộ sự tồn tại của tệp nháp.
2. **Chọn biến thể ảnh qua `?w=<px>` (`MediaDeliveryService.files`)**:
   - Với `MediaKind.IMAGE`, query `?w=<px>` (số nguyên dương 1–4 chữ số) dùng `pickImageVariant()` chọn bản thu nhỏ WebP nhỏ nhất có độ rộng `≥ px`, trả `Content-Type: image/webp` và `ETag: "<checksumSha256>-w<width>"`.
   - Quyền truy cập luôn xét theo bản ghi media gốc (Hide/Unpublish vô hiệu hóa mọi biến thể ngay lập tức). Nếu file biến thể bị thiếu trong kho, controller tự động fallback sang file gốc thay vì trả `404` (tránh làm hỏng `srcset`).
3. **Header bảo mật & cache**:
   - `Content-Type` lấy từ file đang phân phối (riêng `subtitle` ép `text/vtt; charset=utf-8`), `Content-Disposition: inline`.
   - `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: cross-origin`.
   - `ETag`: `"<checksumSha256>"` cho file gốc hoặc `"<checksumSha256>-w<width>"` cho biến thể WebP; trả `304 Not Modified` khi khớp `If-None-Match`.
   - `Cache-Control: no-cache` (public) để Hide/Unpublish có hiệu lực ngay ở request kế tiếp (BR-22, AC-51); `private, no-store` cho URL ký xem trước.
4. **Hỗ trợ `HEAD` và HTTP `Range` (`206 Partial Content`)**: phục vụ tua audio MP3 và tải GLB; dùng `node:stream.pipeline` và hủy stream nguồn nếu client đóng kết nối sớm để tránh unhandled upstream error từ Supabase.

## 5. Cron dọn media mồ côi (`MediaCleanupService`)

Chạy tự động lúc **03:30 hằng ngày** (`@Cron('30 3 * * *', { name: 'media-orphan-cleanup' })`), điều khiển bởi `MEDIA_ORPHAN_CLEANUP` (`off` | `dry-run` mặc định | `on`):
1. **Dọn thùng rác quá hạn**: xóa vĩnh viễn các bản ghi `media` đã xóa mềm quá `MEDIA_TRASH_RETENTION_DAYS` (mặc định 30 ngày) và không còn revision nào tham chiếu, ghi audit `media.purge` (`actorId: null`) rồi xóa toàn bộ các file biến thể `.w<px>.webp` đã ghi nhận trong `variants` cùng file gốc trên storage.
2. **Dọn file mồ côi trên storage**: xóa file khớp mẫu key do media quản lý nhưng không có bản ghi DB và cũ hơn 24 giờ (sót lại từ upload dở dang). Các file biến thể WebP được quy về khóa ảnh gốc qua `storage.ownerKey(key)` để đối chiếu tồn tại trong DB.

## 6. Hàng đợi Upload bất đồng bộ (`MediaUploadJob` — BT3)

Để không làm nghẽn request HTTP khi upload và kiểm định các tệp lớn (GLB/MP3 tới 10 MB), `AdminUploadJobsController` (`/api/admin/media/upload-jobs`) cung cấp luồng bất đồng bộ:

- `POST /api/admin/media/upload-jobs` (`media:upload`, `@Audit('media.upload_job.create')`): nhận file + header `Idempotency-Key`, tạo bản ghi `media_upload_jobs` trạng thái `queued` và trả ngay thông tin job.
- `GET /api/admin/media/upload-jobs/:id` (`media:upload`): polling tiến độ (`progress` 0..100), trạng thái (`status`), `media_id` khi hoàn tất hoặc `error_code`/`error_message` khi lỗi.

### Cơ chế Idempotency, giới hạn đồng thời & dọn dẹp
- **Idempotency theo `(created_by, idempotency_key)`**: lưu `request_checksum` (SHA-256). Nếu gửi lại cùng `Idempotency-Key` với cùng nội dung → trả lại job cũ; nếu khác checksum → từ chối xung đột để tránh ghi đè nhầm.
- **Hàng đợi FIFO có giới hạn đồng thời**: chạy tối đa `MEDIA_UPLOAD_JOB_CONCURRENCY` job song song (mặc định 3) trong tiến trình; các job thừa xếp hàng FIFO.
- **Đối soát khi khởi động & lưu giữ**: khi server khởi động lại, các job bị treo giữa chừng được đối soát (reconcile); các job đã kết thúc quá `MEDIA_UPLOAD_JOB_RETENTION_DAYS` (mặc định 7 ngày) được dọn sạch.

```mermaid
sequenceDiagram
    participant CMS as Admin CMS
    participant Ctl as AdminUploadJobsController
    participant Svc as MediaUploadJobService
    participant DB as media_upload_jobs / media
    participant Store as Local / Supabase Storage

    CMS->>Ctl: POST /api/admin/media/upload-jobs (file + Idempotency-Key)
    Ctl->>Svc: Kiểm tra Idempotency-Key & request_checksum
    Svc->>DB: Lưu job (status = queued, progress = 0)
    Svc-->>CMS: 202 / 201 { jobId, status: queued }
    Note over Svc: Worker pool (tối đa MEDIA_UPLOAD_JOB_CONCURRENCY = 3)
    Svc->>Svc: MediaInspectionService (magic bytes + structure)
    Svc->>Store: Ghi file theo storage_key
    Svc->>DB: Tạo bản ghi media + cập nhật job (completed, media_id)
    CMS->>Ctl: GET /api/admin/media/upload-jobs/:id
    Ctl-->>CMS: 200 { status: completed, progress: 100, mediaId }
```
