# Plan: Đăng ký nhận tin qua email khi có hiện vật mới

Ngày: 2026-12-21 · Nhánh: `feat/newsletter-subscription` (từ `dev`)

## Mục tiêu
Khách (không cần tài khoản) để lại email ở chân trang → xác nhận qua mail → nhận **bản tin tổng hợp** khi
bộ sưu tập có hiện vật mới được công khai. Mỗi mail có link hủy đăng ký một chạm.

## Quyết định chính
| Vấn đề | Quyết định | Lý do |
|---|---|---|
| "Bộ sưu tập mới" | Hiện vật **lần đầu** được công khai (trang `/collection`), nhóm theo phòng | Phòng không có bước xuất bản; hiện vật là nội dung mới thật sự |
| Khi nào gửi | **Bản tin gộp** theo cron mỗi ngày 08:00 (Asia/Saigon) + nút "Gửi ngay" trong CMS | Duyệt 20 hiện vật không thành 20 mail spam |
| Nhận biết "mới" | Bảng `newsletter_announced_exhibits`; migration đánh dấu sẵn hiện vật đang công khai | Ẩn/hiện lại hay sửa bản không gửi lại; lần đầu không gửi dồn cả kho |
| Chống gửi trùng | Claim bằng `INSERT … ON CONFLICT DO NOTHING RETURNING` | Cron và nút "Gửi ngay" chạy cùng lúc vẫn chỉ một bên gửi |
| Xác nhận | Double opt-in, token ngẫu nhiên, chỉ lưu **hash SHA-256**, hết hạn 48h | Không ai đăng ký hộ email người khác |
| Hủy đăng ký | Token riêng trong mỗi mail → **xóa hẳn** bản ghi | Nghị định 13/2023: thu tối thiểu, xóa khi người dùng rút lại đồng ý |
| Chống bot | Bucket rate-limit mới `newsletter` (5/phút/IP) + honeypot + không gửi lại mail xác nhận trong 10 phút | Dùng lại `PublicRateLimitGuard` có sẵn, không thêm throttler thứ hai |
| Lộ email đã đăng ký? | Luôn trả cùng một câu "Kiểm tra hộp thư" | Không dò được email nào đã đăng ký |
| Gửi mail | `nodemailer` qua SMTP (Gmail/Brevo/Resend đều có SMTP); **không cấu hình SMTP → không gửi; dev đặt `MAIL_LOG_PREVIEW=true` để in mail ra log** | Dev chạy được ngay, đổi nhà cung cấp chỉ cần đổi env |
| Ngôn ngữ mail | `vi` hoặc `en` (khách chọn ngôn ngữ khác nhận `en`) | 6 ngôn ngữ cho mail là quá tay ở bản đầu |
| Quyền CMS | Dùng lại `revision:publish` | Người xuất bản nội dung là người gửi bản tin; không cần migration RBAC |
| Dọn rác | Cron xóa đăng ký `pending` quá 7 ngày | Không giữ email chưa xác nhận |

Ngoài phạm vi (làm sau nếu cần): Turnstile/CAPTCHA, bài viết mới trong bản tin, hàng đợi gửi mail, trang quản lý danh sách email.

## Back-end
Module mới `modules/newsletter/`:
- `entities/newsletter-subscriber.entity.ts` — `id, email (unique, lowercase), locale, status (pending|active),
  confirm_token_hash, confirm_expires_at, confirm_sent_at, unsubscribe_token (unique), consented_at, confirmed_at, created_at`.
- `entities/newsletter-announced-exhibit.entity.ts` — `exhibit_id (PK, FK exhibits CASCADE), announced_at`.
- Migration `CreateNewsletter` (2 bảng + đánh dấu hiện vật đang công khai là đã thông báo).
- `repositories/newsletter.repository.ts` (extends BaseRepository) — subscriber CRUD, đếm, claim hiện vật mới (dùng
  `ExhibitsRepository.buildPublicSearchIdQuery()` để cùng định nghĩa "công khai").
- `services/mail.service.ts` — `MailService.send({to, subject, html, text, headers})`; transport SMTP hoặc log.
- `services/newsletter-templates.ts` — hàm thuần dựng mail xác nhận + bản tin (vi/en), escape HTML.
- `services/newsletter.service.ts` — subscribe / confirm / unsubscribe / sendDigest / stats / cleanup + 2 cron.
- `controllers/public-newsletter.controller.ts` — `@Public()`:
  - `POST /public/newsletter/subscribe {email, locale, consent, website?}` (bucket `newsletter`)
  - `POST /public/newsletter/confirm {token}` · `POST /public/newsletter/unsubscribe {token}`
- `controllers/newsletter.controller.ts` — `@Permissions('revision:publish')`:
  - `GET /newsletter/stats` · `POST /newsletter/digest/send` (không gắn `@Audit`: kết quả không có id tài nguyên nên
    interceptor không ghi được dòng nào; service tự log số hiện vật/người nhận)
- Config `config/mail.config.ts` (namespace `mail`): `MAIL_FROM, SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS`;
  `PUBLIC_NEWSLETTER_RATE_LIMIT` (mặc định 5) vào `app.publicRateLimit`. Cập nhật `env.validation.ts`, `.env.example`.
- Link trong mail dùng `FRONTEND_ORIGIN`.

## Front-end
- `services/newsletter.service.ts` (http-client).
- `layouts/NewsletterSignup.tsx` — form trong footer `PublicLayout`: email + checkbox đồng ý + honeypot ẩn; react-query mutation.
- Trang `pages/client/NewsletterConfirmPage.tsx` (`/newsletter/confirm?token=`) tự gọi xác nhận;
  `NewsletterUnsubscribePage.tsx` (`/newsletter/unsubscribe?token=`) có nút xác nhận hủy (tránh trình quét mail tự hủy).
- Admin: thẻ "Bản tin" trong trang Bài viết hoặc Dashboard: số người đăng ký, số hiện vật chờ, nút "Gửi bản tin ngay".
- Chuỗi `ui.newsletter.*` thêm vào seed `public-ui-strings` đủ 6 ngôn ngữ (spec bắt buộc).

## Kiểm thử
- Unit (node:test): templates (escape, link đúng), service (honeypot, không lộ trạng thái, cooldown, confirm hết hạn,
  unsubscribe xóa, digest không gửi khi không có gì mới, claim), rate-limit bucket, config/env.
- HTTP spec: validate DTO (email sai, thiếu consent → 400), route public/admin, 429.
- Integration DB nếu có môi trường: migration + claim chống trùng.
- `npm run typecheck`, `lint`, `test`, `build` cả BE và FE; `test:seed` cho chuỗi UI.
- Kiểm tra tay trên dev server: đặt `MAIL_LOG_PREVIEW=true` → đăng ký → mail in ra log → mở link xác nhận → "Gửi ngay" → mail bản tin → hủy.

## Thứ tự commit
1. config mail + rate-limit bucket · 2. entity + migration · 3. mail service + templates · 4. newsletter service + controllers
+ tests · 5. FE service + form footer + trang xác nhận/hủy · 6. admin card · 7. chuỗi UI seed · 8. docs.
Sau đó merge vào `dev`.

## Kết quả (2026-12-21)
- BE: `npm test` 2547/2547 pass (gồm 18 unit + 5 HTTP spec mới); integration 3/3 pass trên PostgreSQL docker cục bộ
  (`NEWSLETTER_TEST_DATABASE_URL=… npm run test:newsletter`); migration chạy, revert, chạy lại sạch; không lệch schema với entity.
- FE: typecheck, lint, build đạt; seed chuỗi UI đủ 6 ngôn ngữ (`public-ui-strings.spec`).
- E2E trình duyệt (server thử + DB cục bộ): chưa tích đồng ý bị chặn → đăng ký → link xác nhận (log) → xác nhận, link dùng lại
  báo hết hiệu lực → Dashboard đếm 1 người/2 hiện vật → "Gửi bản tin ngay" → mail đúng phòng/hiện vật, có link hủy →
  hủy đăng ký xóa email; không lỗi JS.

## Việc còn lại
- Chạy `npm run migration:run` trên Supabase dùng chung (cần nhóm đồng ý) — chưa chạy thì API bản tin trả 500.
- Đặt `SMTP_*`, `MAIL_FROM` thật (vd Gmail mật khẩu ứng dụng / Brevo) để gửi mail thật; thiếu SMTP thì form đăng ký báo 503 và bản tin tạm dừng, hiện vật vẫn chờ trong hàng đợi.
- Chạy `npm run seed:translations` để đưa 26 chuỗi `ui.newsletter.*` vào DB (thiếu thì giao diện dùng câu tiếng Việt dự phòng).
