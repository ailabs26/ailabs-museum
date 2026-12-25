# 15 — Bài viết và Bình luận (`modules/posts/`)

> Mã nguồn: `back-end/src/modules/posts/`. Migration: `1794600000000-CreatePosts`.

Phân hệ blog của bảo tàng: biên tập viên soạn bài trong CMS, kiểm duyệt viên duyệt, khách đọc, thả tim và bình luận mà không cần tài khoản.

## 1. Mô hình dữ liệu

| Bảng | Vai trò | Ghi chú |
|---|---|---|
| `posts` | Bài viết | `content` (jsonb) là bản **đang soạn**, `published` (jsonb) là bản **khách đang đọc**; `published = null` nghĩa là bài không hiện trên trang khách |
| `post_likes` | Lượt tim | Khóa chính `(post_id, visitor_hash)`, mỗi thiết bị tim một lần |
| `post_comments` | Bình luận | `status`: `pending`, `approved`, `rejected`; chỉ `approved` hiện ra ngoài |
| `post_media` | Ảnh bài đang dùng | `live = true` khi ảnh thuộc bản đang công khai; giữ ảnh khỏi job dọn media mồ côi |

- Slug chỉ duy nhất trong các bài **chưa xóa** (partial unique index `IDX_posts_slug_live`), nên xóa bài thì dùng lại được slug.
- `visitorId` do trình duyệt sinh; DB chỉ lưu SHA-256 (`visitor_hash`), không lưu IP.
- `view_count`, `like_count`, `comment_count` là số đếm lưu sẵn trên `posts`.

## 2. Vòng đời bài viết

```mermaid
stateDiagram-v2
    [*] --> draft: Viết bài mới
    draft --> in_review: Gửi duyệt
    in_review --> published: Xuất bản
    in_review --> rejected: Trả về kèm góp ý
    rejected --> in_review: Sửa rồi gửi lại
    draft --> published: Người duyệt đăng thẳng
    published --> draft: Sửa bài đã đăng hoặc gỡ khỏi trang khách
```

1. **Sửa bài đã đăng không làm khách mất bài.** Trạng thái về `draft`, nhưng khách vẫn đọc bản trong `published` cho tới khi bản mới được duyệt.
2. **Gỡ khỏi trang khách** (`unpublish`) xóa bản `published`; bản đang soạn còn nguyên. Bài chưa từng đăng thì trả 409.
3. **Bài thiếu tiêu đề hoặc nội dung** không gửi duyệt hay xuất bản được (400).
4. **Xóa** là xóa mềm: bài biến mất khỏi CMS và trang khách, slug và ảnh được nhả.

## 3. Nội dung và làm sạch

Nội dung là JSON của trình soạn thảo TipTap, không phải HTML. `sanitizePostContent` chỉ giữ những gì có trong danh sách cho phép:

| Hạng mục | Cho phép |
|---|---|
| Khối | `paragraph`, `heading`, `bulletList`, `orderedList`, `blockquote`, `codeBlock`, `horizontalRule`, `image`, `youtube` |
| Định dạng chữ | `bold`, `italic`, `underline`, `strike`, `code`, `highlight`, `link` |
| Liên kết | `http(s)`, `mailto` và đường dẫn nội bộ |
| Ảnh | Chỉ lưu `mediaId` trong thư viện; URL được dựng lại lúc đọc |
| Video | Chỉ YouTube |
| Giới hạn | Sâu tối đa 12 cấp, 5.000 node, 200.000 ký tự |

Trường nhập (`post-input.dto.ts`): `title` bắt buộc, tối đa 200 ký tự; `slug` tối đa 120 ký tự dạng `chu-thuong-khong-dau`, để trống thì tự sinh, trùng thì 409; `excerpt` tối đa 400 ký tự, để trống thì tự cắt khoảng 220 ký tự đầu bài.

## 4. Endpoint quản trị

| Method & Route | Quyền | `@Audit` | Mô tả |
|---|---|---|---|
| `GET /api/posts` | `post:read` | — | Danh sách, lọc `state`, `live`, `q`, có phân trang |
| `GET /api/posts/counts` | `post:read` | — | Số bài theo trạng thái cho các tab |
| `GET /api/posts/:id` | `post:read` | — | Bản đang soạn |
| `POST /api/posts` | `post:create` | `post.create` | Tạo bản nháp |
| `PATCH /api/posts/:id` | `post:update` | `post.update` | Lưu bản đang soạn |
| `POST /api/posts/:id/submit` | `post:submit` | `post.submit` | Gửi duyệt |
| `POST /api/posts/:id/publish` | `post:publish` | `post.publish` | Duyệt và đăng |
| `POST /api/posts/:id/reject` | `post:reject` | `post.reject` | Trả về, `note` tối đa 1.000 ký tự |
| `POST /api/posts/:id/unpublish` | `post:publish` | `post.unpublish` | Gỡ khỏi trang khách |
| `DELETE /api/posts/:id` | `post:delete` | `post.delete` | Xóa mềm |
| `GET /api/post-comments` | `comment:moderate` | — | Bình luận, lọc `status`, `postId` |
| `POST /api/post-comments/:id/approve` | `comment:moderate` | `comment.approve` | Cho hiện trên trang khách |
| `POST /api/post-comments/:id/reject` | `comment:moderate` | `comment.reject` | Ẩn bình luận |
| `DELETE /api/post-comments/:id` | `comment:moderate` | `comment.delete` | **Xóa hẳn**, không có thùng rác |

Quyền mặc định: `admin` có đủ; `editor` có `post:read/create/update/submit`; `moderator` có `post:read/publish/reject` và `comment:moderate`. Migration tự thêm quyền cho ba vai trò mặc định, nên không cần chạy lại seed. Vai trò tự tạo phải được cấp tay trong **Ma trận phân quyền**.

## 5. Endpoint công khai

| Method & Route | Mô tả |
|---|---|
| `GET /api/public/posts` | Bài đã đăng, `pageSize` tối đa 50 |
| `GET /api/public/posts/:slug?visitorId=` | Chi tiết; có `visitorId` thì biết thiết bị đã tim hay chưa |
| `POST /api/public/posts/:slug/like` | Bật/tắt tim, body `{ visitorId }` |
| `POST /api/public/posts/:slug/view` | Ghi một lượt đọc |
| `GET /api/public/posts/:slug/comments` | Bình luận đã duyệt |
| `POST /api/public/posts/:slug/comments` | Gửi bình luận, luôn trả `{ status: "pending" }` |

Bình luận gồm `visitorId`, `authorName` (tối đa 80 ký tự), `body` (tối đa 2.000 ký tự) và `website`. `website` là ô bẫy bot: người dùng thật không thấy nên luôn để trống.

**Chống lạm dụng:** ba route POST giới hạn 30 lần/phút/IP (`ThrottlerGuard`); mỗi thiết bị gửi tối đa 3 bình luận trong 10 phút, vượt thì 429. Mọi route công khai của bài viết, kể cả đọc, còn tính chung vào trần API công khai theo IP (`PublicRateLimitGuard`, `PUBLIC_API_RATE_LIMIT`, mặc định 600 lần/phút).

## 6. Front-end

| Màn hình | Route | Quyền |
|---|---|---|
| Danh sách bài cho khách | `/posts` | Công khai |
| Đọc bài | `/posts/:slug` | Công khai |
| Quản lý bài viết | `/admin/posts` | `post:read` |
| Soạn bài | `/admin/posts/new`, `/admin/posts/:id` | `post:read`; nút theo quyền từng thao tác |
| Duyệt bình luận | `/admin/post-comments` | `comment:moderate` |

Trình soạn thảo tự lưu và báo rõ khi chưa lưu được, gồm cả trường hợp bỏ trống tiêu đề (#367).

## 7. Kiểm thử

Ba file trong `modules/posts/tests/`: làm sạch nội dung, nghiệp vụ service và HTTP. Chạy cùng nhóm báo cáo bằng `npm run test:reports`, hoặc cùng toàn bộ bằng `npm test`.
