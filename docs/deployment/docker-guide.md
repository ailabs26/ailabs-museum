# Chạy tại máy lập trình

Tại thư mục gốc, dùng Bash, GNU Make, Node 24, npm, Python 3, OpenSSL, curl, Docker Engine và Compose hỗ trợ `env_file.format: raw` (v2.30+). Các lệnh Docker có thể tạo container và volume. Không chạy với thông tin production.

## Phát triển có tải lại mã

```bash
nvm install
nvm use
for app in back-end front-end mobile; do (cd "$app" && npm ci) || exit 1; done
cp -n back-end/.env.example back-end/.env
cp -n front-end/.env.example front-end/.env
${EDITOR:-vi} back-end/.env
make dev
```

Dùng DB dev đã được cấp schema. Mở http://localhost:5173 và http://localhost:3001/api/health/ready. Script kiểm tra cổng và dọn các nhóm tiến trình do nó khởi chạy. Expo chạy riêng theo [README mobile](../../mobile/README.md).

## Thử bản build từ nguồn

```bash
umask 077
cp -n .env.example .env.docker
${EDITOR:-vi} .env.docker
make validate
make build
make up
make status
make health
make logs
# Ctrl+C để thoát xem log
make down
```

Đặt driver local, hai origin cùng bằng `http://127.0.0.1:8080`, URL của DB dev truy cập được từ mạng Docker và ba khóa riêng. Chỉ dùng DATABASE_SSL=false nếu PostgreSQL thử nghiệm nội bộ không có TLS. Loopback bên trong container trỏ chính container đó. Để thử Supabase đầy đủ cần origin HTTPS, cấu hình như staging. Chế độ Docker luôn bật Secure cho cookie, hãy kiểm tra refresh qua HTTPS.

Compose dev gắn volume vào `/app/public/media` và `/app/storage/quarantine`. Lệnh down giữ volume. Cấu hình prod ép driver Supabase và chỉ nhận image theo digest. Cả hai đều chạy API bằng node, phục vụ SPA bằng Nginx và không công bố cổng 3001. Hai Dockerfile dùng context riêng và danh sách cho phép, giữ cả hai HTML entry và texture.

## Thử cô lập

Sau khi có duyệt cho DB tạm, chạy từ thư mục gốc. PostgreSQL được đặt trong project ngẫu nhiên, không publish port, xóa cùng volume tạm khi kết thúc. Không chạy hai lượt song song với cùng tag local hoặc cổng.

```bash
make test
bash deploy/tests/rollback.sh
# Với Chrome, front-end/node_modules và Playwright đã cài
BROWSER_SMOKE=1 bash deploy/tests/smoke.sh
bash deploy/scripts/scan-images.sh
```

`make test` build hai tag `aura-check-{back,front}-end:local`, kiểm tra migration biên dịch, CMS, upload, quyền media, restart, recreate và DB gián đoạn. Script rollback dùng cổng 18087, smoke dùng 18086, có thể ghi đè WEB_PORT. DB test của bộ tích hợp Node dùng URL localhost riêng như trong CI. Không đặt CORE_TEST_DATABASE_URL hay MEDIA_TEST_DATABASE_URL trỏ vào DB có dữ liệu cần giữ.
