# Bảo mật và điều kiện phát hành

**Chưa mở phát hành.** CI đòi hỏi Gitleaks, npm audit và Trivy thành công. Không hạ ngưỡng, không bỏ qua hàng loạt lỗi chưa có bản vá. Ngoại lệ chỉ nằm trong hai danh sách đã review, mỗi mục có lý do và hạn:

- `deploy/security/npm-audit-allowlist.json`: advisory high/critical theo gói và mã GHSA. `deploy/scripts/audit-gate.mjs` chặn mọi advisory khác và tự đỏ khi quá `reviewBy` (hiện là 2027-01-31).
- `deploy/security/trivyignore`: từng mã lỗ hổng của image, mỗi dòng có `exp:`.

Thêm hoặc gia hạn mục nào cũng phải qua review PR. Xem [báo cáo kiểm thử](test-report.md).

## Kết quả và việc cần làm

- Đã cập nhật cross-spawn tương thích trong cả ba lockfile, chuyển backend sang Node 24 distroless và vá BusyBox. Parser và upload đã vá trong cùng major bằng `overrides` của backend: body-parser 1.20.9 và multer 2.5.0 cho `@nestjs/platform-express`/express, js-yaml 4.3.3 và lodash 4.18.1 cho `@nestjs/swagger`/`@nestjs/config`. Image backend còn sharp 0.34 (libvips, libheif, librsvg) và libc6 của distroless chưa có bản vá, đang nằm trong danh sách ngoại lệ. Việc tiếp: nâng sharp 0.35 và kiểm lại ảnh biến thể; nâng NestJS và `@nestjs/cli` 12 trên nhánh riêng với hồi quy multipart, RBAC, OpenAPI, Range và ảnh. Không ép major qua npm audit fix --force.
- Frontend còn react-router (cần React Router 7), zod (cần zod 4) và Vitest 2 cùng vite lồng trong nó, tinypool (cần Vitest 5, chỉ dùng khi test). Mobile còn tar, @xmldom/xmldom, image-size, postcss, minimatch, node-fetch trong công cụ Expo và expo-three (nâng Expo theo nhóm SDK, chạy lại bundle và Maestro), query-string 7 (cần bản 10), plist (cần plist 5 chỉ có ESM, trong khi image EAS của SDK 52 chạy Node 20.18) và zod. `overrides` của mobile đã đưa parse5 trong jsdom lên 8.1.1. Dependabot kiểm tra lockfile, Dockerfile và Actions hằng tuần.
- Gitleaks báo 8 mục generic-api-key, đã review: không có khóa thật của dự án. 4 fixture test (password-policy, config, two-factor, rbac-http) là dữ liệu giả, đánh dấu `gitleaks:allow` ngay tại dòng; chuỗi `sb_secret_` trong config test không trùng khóa Supabase thật. 4 ví dụ phản hồi API công khai trong tài liệu skill Neon vendored ở .claude được loại trừ theo fingerprint trong `.gitleaksignore` (dự án không dùng Neon). Không in giá trị, không allowlist theo thư mục. Nếu sau này phát hiện khóa thật: thu hồi, luân chuyển ngay rồi mới xử lý cảnh báo.
- Không đưa nội dung URL, query, token, body hay thông tin DB vào access log. Nginx ghi JSON gồm mã request, method, status, thời gian và dung lượng. Nest giữ Helmet, guard phân quyền, throttle, cookie HttpOnly, SameSite=Lax, Secure và chặn chi tiết lỗi 5xx production. Không bật debug SQL, shell xtrace hay lưu docker inspect đầy đủ vào artifact.
- CORS giới hạn origin. Caddy ghi đè IP, Nginx thiết lập lại header forwarded. Chỉ cho proxy trên máy tin cậy kết nối cổng loopback. Giữ bucket private, không cache /media và /api ở CDN. URL ký dùng private, no-store, dữ liệu công khai phải tái xác thực để unpublish có hiệu lực. API mô hình riêng stream toàn GLB, Range kiểm thử trên /media/uploads.
- Chỉ CMS nhận GLB nhúng tài nguyên, MP3 tối đa 10 MB mỗi tệp, JPEG/PNG/WebP 2 MB, VTT 1 MB. Đuôi glTF và KTX2 có MIME tĩnh, CMS không hỗ trợ tải lên glTF rời. Không nới giới hạn nghiệp vụ theo giới hạn proxy 32 MiB.
- Đặt secret vào Environment và file hạn chế quyền. Không để khóa seed trong image. Tạo khóa SSH riêng, xác minh host key ngoài băng, khóa branch và bật phê duyệt người thật. Ghim action theo [khuyến nghị GitHub](https://docs.github.com/en/actions/reference/security/secure-use). Kiểm tra runner và image định kỳ, giới hạn quyền GHCR, tránh dùng Docker socket trong ứng dụng.

## Bản tin và trợ lý AI

- Đặt AI_SECRET_KEY riêng, lưu trong két như khóa TOTP. API key của LLM nằm trong DB ở dạng mã hóa AES-256-GCM, nên bản sao lưu DB **không** đủ để dùng lại khóa nếu mất AI_SECRET_KEY.
- Câu hỏi của khách được gửi tới Google và nhà cung cấp LLM. Nêu rõ trong chính sách riêng tư trước khi bật cho công chúng.
- Đặt hạn mức chi tiêu ở phía nhà cung cấp LLM. Hạn mức ngày trong CMS bằng 0 nghĩa là **không giới hạn**.
- Quyền `apikey:manage` cho phép đặt địa chỉ LLM bất kỳ, kể cả máy nội bộ. Chỉ cấp cho quản trị viên tin cậy.
- Danh sách email bản tin là dữ liệu cá nhân: hạn chế quyền đọc DB và bản sao lưu. Hủy đăng ký xóa dòng khỏi DB nhưng không xóa khỏi bản sao lưu cũ.

## Kiểm tra lại

```bash
node deploy/scripts/audit-gate.mjs
bash deploy/scripts/scan-images.sh
```

Quét secret trong checkout sạch bằng job security. Nếu sử dụng máy cá nhân, chỉ đưa file được quản lý vào thư mục quét. Quét thư mục không thay thế quét lịch sử và bảo vệ push của GitHub.
