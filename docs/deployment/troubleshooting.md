# Theo dõi và xử lý sự cố

Với staging trên VPS, đọc đúng phiên bản đã xác nhận. Production đổi thư mục tương ứng.

```bash
cd /opt/aura/staging
read -r TARGET DOMAIN WEB_PORT < .deploy/target
read -r REVISION BACKEND_DIGEST FRONTEND_DIGEST < .deploy/current
export WEB_PORT BACKEND_DIGEST FRONTEND_DIGEST
stack() { docker compose --env-file /dev/null -p "aura-$TARGET" -f compose.yaml -f compose.prod.yaml "$@"; }
stack ps
stack logs --since 10m --tail 100 backend frontend
docker stats --no-stream $(stack ps -q)
df -h /
docker system df
bash deploy/scripts/healthcheck.sh "https://$DOMAIN"
```

Dùng dịch vụ uptime ngoài VPS theo dõi `/api/health` và `/api/health/ready` mỗi phút, báo động sau 3 lần lỗi, kiểm tra hạn chứng thư, cảnh báo khi đĩa vượt 80%. Bổ sung kiểm tra tải một media đã công khai bằng Range cho Storage. Không công bố dashboard quản trị. Đề xuất cảnh báo khi backup trễ hơn 24 giờ. Log json-file xoay 3 × 10 MB mỗi container. Không chạy prune toàn hệ thống vì sẽ ảnh hưởng bản rollback và dịch vụ khác.

| Dấu hiệu | Xử lý |
|---|---|
| 502 | Kiểm tra backend, mạng và cổng Caddy. Sau recreate chờ DNS Docker cập nhật trong 10 giây. Xem request ID, không sao chép URL có chữ ký. |
| Live 200, ready 503 | Kiểm tra pool, CA, kết nối session pooler và độ trễ SELECT 1 (timeout 2 giây). Kiểm tra cả /api/rooms để phát hiện schema thiếu. Healthcheck unhealthy không tự restart nếu process vẫn sống. |
| 403 hoặc refresh mất cookie | Kiểm tra HTTPS, Origin, Host, X-Real-IP và FRONTEND_ORIGIN. Không bật TRUST_PROXY=true. |
| 404 media | Kiểm tra revision, quyền public, HMAC, exp, giờ VPS và key trong bucket. Đường /media phải tới NestJS trước regex tệp tĩnh. |
| 413/422 | Proxy cho phép 32 MiB, ứng dụng áp giới hạn theo định dạng. Kiểm tra timeout 150 giây, MIME, kích thước bucket và bộ nhớ upload. |
| Đăng ký bản tin trả 503 | Thiếu SMTP_HOST, cổng ra bị chặn hoặc SMTP từ chối đăng nhập. Xem log backend, thử kết nối cổng 587/465 từ VPS. |
| API không khởi động sau khi thêm SMTP | Kiểm tra dòng `SMTP_PORT=` trống. Xóa dòng hoặc ghi 587. |
| Mail vào thư rác hoặc bị từ chối người gửi | Kiểm tra SPF/DKIM và MAIL_FROM không có dấu nháy. |
| Không thấy nút Hỏi trợ lý | Gọi /api/public/ai/status. `enabled: false` thì kiểm AI_EMBEDDING_API_KEY, nhà cung cấp đang bật và công tắc trong CMS. |
| Trợ lý luôn báo lỗi | CMS → Trợ lý AI → Thử nhà cung cấp. Nếu yêu cầu nhập lại khóa thì AI_SECRET_KEY hoặc TOTP_ENCRYPTION_KEY đã đổi. |
| Không vào XR | Kiểm tra secure context, quyền xr-spatial-tracking, trình duyệt và kính. Chuyển sang /collection khi không có WebGL. |
| Mã thoát 64, 75, 78 | Tương ứng lỗi tham số, đang khóa, thiếu cấu hình hoặc duyệt. Kiểm tra .deploy/target và quyền 600 của .env.docker. |
| Mã 42 hoặc migration thất bại | Xác nhận schema, bản dump, phê duyệt và bảng migrations với chủ DB. Không tự chạy lại nếu seed dở dang. |
| Không kéo được GHCR | Kiểm tra repo liên kết package, quyền read:packages, SSO và digest còn lưu. HTTP 404 cũng có thể do thiếu quyền. |
| E2E trắng trang | Xem trace request module. Dùng preview sau build cho CMS và tour, dev server cho fixture audio, guided-tour-core và hai spec cần /src. Không trỏ test vào production. |
