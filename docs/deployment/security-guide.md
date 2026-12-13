# Bảo mật và điều kiện phát hành

**Chưa mở phát hành.** CI đòi hỏi Gitleaks, npm audit và Trivy thành công. Không có ngoại lệ CVE, bỏ qua lỗi chưa có bản vá hay hạ ngưỡng. Xem [báo cáo kiểm thử](test-report.md).

## Kết quả và việc cần làm

- Đã cập nhật cross-spawn tương thích trong cả ba lockfile, chuyển backend sang Node 24 distroless và vá BusyBox. Trivy lần cuối không báo High/Critical ở hai hệ điều hành hoặc frontend. Backend còn 15 High trong body-parser, js-yaml, lodash, multer và sharp. Ưu tiên parser và upload. Kiểm tra nâng NestJS và sharp trên nhánh riêng với hồi quy multipart, RBAC, OpenAPI, Range và ảnh. Không ép major qua npm audit fix --force.
- npm audit toàn cây còn Critical trong vitest, tinypool và tar. Xác nhận lại phiên bản Vitest tương thích Vite và nâng Expo theo nhóm SDK, chạy lại bundle và Maestro. Dependabot kiểm tra lockfile, Dockerfile và Actions hằng tuần.
- Gitleaks phát hiện 8 mục generic-api-key trong tài liệu ví dụ Neon ở .claude và fixture test password-policy, config, two-factor, rbac-http. Chưa kết luận là khóa thật. Không in giá trị hoặc đặt allowlist theo thư mục. Chủ sở hữu cần phân loại, thu hồi và luân chuyển ngay nếu có khóa thật. Chỉ loại trừ mẫu đã chứng minh vô hại sau review.
- Không đưa nội dung URL, query, token, body hay thông tin DB vào access log. Nginx ghi JSON gồm mã request, method, status, thời gian và dung lượng. Nest giữ Helmet, guard phân quyền, throttle, cookie HttpOnly, SameSite=Lax, Secure và chặn chi tiết lỗi 5xx production. Không bật debug SQL, shell xtrace hay lưu docker inspect đầy đủ vào artifact.
- CORS giới hạn origin. Caddy ghi đè IP, Nginx thiết lập lại header forwarded. Chỉ cho proxy trên máy tin cậy kết nối cổng loopback. Giữ bucket private, không cache /media và /api ở CDN. URL ký dùng private, no-store, dữ liệu công khai phải tái xác thực để unpublish có hiệu lực. API mô hình riêng stream toàn GLB, Range kiểm thử trên /media/uploads.
- Chỉ CMS nhận GLB nhúng tài nguyên, MP3 tối đa 10 MB mỗi tệp, JPEG/PNG/WebP 2 MB, VTT 1 MB. Đuôi glTF và KTX2 có MIME tĩnh, CMS không hỗ trợ tải lên glTF rời. Không nới giới hạn nghiệp vụ theo giới hạn proxy 32 MiB.
- Đặt secret vào Environment và file hạn chế quyền. Không để khóa seed trong image. Tạo khóa SSH riêng, xác minh host key ngoài băng, khóa branch và bật phê duyệt người thật. Ghim action theo [khuyến nghị GitHub](https://docs.github.com/en/actions/reference/security/secure-use). Kiểm tra runner và image định kỳ, giới hạn quyền GHCR, tránh dùng Docker socket trong ứng dụng.

## Kiểm tra lại

```bash
for app in back-end front-end mobile; do (cd "$app" && npm audit --audit-level=high); done
bash deploy/scripts/scan-images.sh
```

Quét secret trong checkout sạch bằng job security. Nếu sử dụng máy cá nhân, chỉ đưa file được quản lý vào thư mục quét. Quét thư mục không thay thế quét lịch sử và bảo vệ push của GitHub.
