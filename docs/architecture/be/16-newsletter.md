# 16 — Bản tin email (`modules/newsletter/`)

> Mã nguồn: `back-end/src/modules/newsletter/`. Migration: `1794700000000-CreateNewsletter`.

Khách để lại email ở cuối trang chủ để nhận tin khi bảo tàng có hiện vật mới. Đăng ký theo kiểu **xác nhận hai bước** (double opt-in): chỉ email đã bấm link xác nhận mới nhận bản tin.

## 1. Luồng đăng ký

```mermaid
sequenceDiagram
    participant K as Khách
    participant API as PublicNewsletterController
    participant DB as PostgreSQL
    participant M as SMTP

    K->>API: POST /public/newsletter/subscribe {email, consent: true}
    API->>DB: lưu pending + hash của token xác nhận
    API->>M: gửi link xác nhận (hạn 48 giờ)
    API-->>K: 202 { status: "pending_confirmation" }
    K->>API: POST /public/newsletter/confirm {token}
    API->>DB: pending -> active, xóa token
    API-->>K: { status: "confirmed" }
    Note over K,API: Mọi bản tin đều có link hủy
    K->>API: POST /public/newsletter/unsubscribe {token}
    API->>DB: xóa hẳn dòng email
    API-->>K: { status: "unsubscribed" }
```

- Phản hồi đăng ký **luôn giống nhau** dù email đã có hay chưa, để không ai dò được ai đang nhận tin.
- Token xác nhận chỉ lưu SHA-256, dùng một lần, hạn 48 giờ. Sai, hết hạn hoặc đã dùng thì 400.
- Bấm đăng ký lại trong vòng 10 phút thì không gửi thêm mail.
- Hủy đăng ký luôn báo thành công và **xóa hẳn** email khỏi DB.
- Đăng ký chưa xác nhận quá 7 ngày bị xóa tự động.

## 2. Gửi bản tin

"Hiện vật mới" là hiện vật đang công khai mà chưa có trong `newsletter_announced_exhibits`. Migration đánh dấu sẵn mọi hiện vật công khai lúc chạy, nên bản tin đầu tiên không gửi dồn cả kho.

| Cách gửi | Khi nào | Ghi chú |
|---|---|---|
| Tự động | 08:00 hằng ngày, giờ Việt Nam | Bỏ qua khi chưa có SMTP thật |
| Gửi tay | Dashboard → **Bản tin email** → **Gửi bản tin ngay** | Cần quyền `revision:publish` |

- Mỗi bản tin tối đa 100 hiện vật, gửi theo lô 100 người.
- Hiện vật được "giành" vào bảng đã thông báo **trước khi** gửi. Cron và nút gửi tay chạy cùng lúc cũng không gửi trùng.
- Không có ai đăng ký thì hiện vật vẫn được đánh dấu đã thông báo.
- Kết quả trả `{ exhibits, recipients, failed }`; `failed` là số người gửi lỗi.

## 3. Endpoint

| Method & Route | Quyền | Mô tả |
|---|---|---|
| `POST /api/public/newsletter/subscribe` | Công khai, 5 lần/phút/IP | `{ email, locale?: "vi"\|"en", consent: true, website? }` → 202; chưa có SMTP hoặc gửi lỗi → 503 |
| `POST /api/public/newsletter/confirm` | Công khai | `{ token }` → `{ status: "confirmed" }` |
| `POST /api/public/newsletter/unsubscribe` | Công khai | `{ token }` → `{ status: "unsubscribed" }` |
| `GET /api/newsletter/stats` | `revision:publish` | `{ activeSubscribers, pendingSubscribers, newExhibits, mailLive }` |
| `POST /api/newsletter/digest/send` | `revision:publish` | 409 khi đang gửi; 503 khi thiếu SMTP và **không** đánh dấu hiện vật |

`website` là ô bẫy bot. Gửi tay thành công ghi nhật ký `newsletter.digest_send` kèm người gửi và kết quả; gửi tự động theo lịch chỉ có trong log máy chủ.

## 4. Lược đồ

- `newsletter_subscribers`: `email` (duy nhất), `locale` (`vi`, `en`), `status` (`pending`, `active`), `confirm_token_hash`, `confirm_expires_at`, `confirm_sent_at`, `unsubscribe_token`, `consented_at`, `confirmed_at`.
- `newsletter_announced_exhibits`: `exhibit_id` (khóa chính), `announced_at`.

## 5. Cấu hình SMTP

| Biến | Mặc định | Ghi chú |
|---|---|---|
| `SMTP_HOST` | trống | Trống = không gửi mail: form đăng ký báo lỗi, bản tin tự động tạm dừng |
| `SMTP_PORT` | `587` | Cổng 465 thì đặt `SMTP_SECURE=true` |
| `SMTP_SECURE` | `false` | `true` cho TLS ngay từ đầu kết nối |
| `SMTP_USER`, `SMTP_PASS` | trống | Gmail phải dùng **mật khẩu ứng dụng**, không dùng mật khẩu tài khoản |
| `MAIL_FROM` | mẫu trong `.env.example` | Người gửi, vd `Aura Museum <no-reply@example.com>` |
| `MAIL_LOG_PREVIEW` | `false` | Chỉ cho dev: in mail và link xác nhận ra log. Production bỏ qua biến này |
| `PUBLIC_NEWSLETTER_RATE_LIMIT` | `5` | Lượt đăng ký mỗi phút cho một IP |

Khi thiếu SMTP, log không chứa email người nhận hay link.

## 6. Lịch chạy nền

| Giờ | Việc |
|---|---|
| 03:15 (giờ máy chủ) | Xóa đăng ký chưa xác nhận quá 7 ngày |
| 08:00 (giờ Việt Nam) | Gửi bản tin hiện vật mới |

## 7. Front-end và kiểm thử

- Form ở cuối trang chủ; trang `/newsletter/confirm`, `/newsletter/unsubscribe`; thẻ **Bản tin email** ở Dashboard.
- `npm run test:newsletter` chạy 5 file: mail service, HTTP, service, mẫu email và integration. File integration chỉ chạy khi `NEWSLETTER_TEST_DATABASE_URL` trỏ tới PostgreSQL cục bộ; CI chạy file này trên database riêng `aura_newsletter_test`.
