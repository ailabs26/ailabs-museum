# Triển khai một VPS Linux

Mỗi môi trường dùng DB, bucket, khóa, thư mục và tên miền riêng. Ví dụ dưới đây cho staging trên một VPS. Với production dùng main, đổi tên đích, hostname và chọn cổng khác nếu dùng chung máy. Máy cần Docker Engine, Compose v2.30+, Bash, Make, Python 3, curl, util-linux, client PostgreSQL cùng hoặc mới hơn server, Caddy chạy qua systemd. Đồng bộ giờ và giới hạn SSH theo IP quản trị. Kiểm tra quyền tài khoản deploy, quyền điều khiển Docker tương đương quyền quản trị máy.

## Cấp phát

1. Đặt DNS A và chỉ đặt AAAA khi IPv6 hoạt động. Mở TCP 80/443 cho Caddy. Không công khai 8080, 3001 hoặc DB. Dùng Supabase session pooler, bucket private giới hạn tối thiểu 10 MB, cho phép upload application/octet-stream. Chặn anon truy cập trực tiếp. DB phải có schema, bảng public.migrations và tài khoản CMS thật trước lần deploy đầu; nếu DB còn trống thì làm xong mục này rồi theo [khởi tạo production lần đầu](first-time-setup.md). Không chạy seed demo trên máy thật.
2. Từ bản checkout đã review, cấp thư mục cho tài khoản deploy. Sao chép đúng phiên bản file vận hành trên máy trước khi bật workflow. Sao lưu phiên bản file cũ trước khi thay. SSH chỉ chuyển SHA và digest.

```bash
TARGET=staging
ROOT=/opt/aura/$TARGET
sudo install -d -m 700 -o "$USER" "$ROOT"
tar cf - compose.yaml compose.prod.yaml Makefile deploy/Caddyfile deploy/scripts back-end/tools/db/backup.sh .env.example | tar xf - -C "$ROOT"
cd "$ROOT"
chmod 644 deploy/scripts/preflight.cjs
umask 077
mkdir -p .deploy
printf '%s\n' 'staging staging.example.com 8080' > .deploy/target
cp -n .env.example .env.docker
chmod 600 .env.docker
${EDITOR:-vi} .env.docker
```

Điền [biến môi trường](environment-variables.md). Tên miền trong .deploy/target phải khớp hai origin và Caddy. Đăng nhập GHCR trên VPS bằng tài khoản chỉ đọc package, PAT classic read:packages, ưu tiên Docker credential helper.

```bash
read -rp 'GitHub user ' GH_USER
read -rsp 'GHCR token ' GH_PAT
printf '%s' "$GH_PAT" | docker login ghcr.io -u "$GH_USER" --password-stdin
unset GH_PAT
```

3. Với Caddy chuyên dụng trên máy mới, thay hostname và cổng theo target. Nếu đã có Caddy, ghép site vào cấu hình hiện có, giữ các site khác. Caddy nhận TLS trực tiếp từ Internet, tự cấp và gia hạn Let's Encrypt, ghi đè X-Real-IP. HTTP nội bộ loopback đi vào Nginx 8081, API chỉ tin một hop. Dùng HTTPS để kiểm tra WebXR trên trình duyệt tương thích.

```bash
read -r TARGET DOMAIN PORT < .deploy/target
AURA_DOMAIN="$DOMAIN" WEB_PORT="$PORT" caddy adapt --adapter caddyfile --config deploy/Caddyfile --validate >/dev/null
sed -e "s/{\\\$AURA_DOMAIN}/$DOMAIN/g" -e "s/{\\\$WEB_PORT:8080}/$PORT/g" deploy/Caddyfile > .deploy/Caddyfile
sudo install -m 644 .deploy/Caddyfile /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```

Không đặt Cloudflare Tunnel trực tiếp trước cổng 8081 vì hợp đồng IP tin cậy ở đây dành cho Caddy. Kiểm tra fingerprint SSH trực tiếp tại VPS trước khi đưa vào Environment.

```bash
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

## Bật bản tin email và trợ lý AI

Hai tính năng này tùy chọn; thiếu cấu hình thì phần còn lại vẫn chạy.

1. Bỏ dấu `#` và điền các khóa `SMTP_*`, `MAIL_FROM`, `AI_EMBEDDING_API_KEY`, `AI_SECRET_KEY` trong `.env.docker` theo [biến môi trường](environment-variables.md#email-và-trợ-lý-ai-tùy-chọn). Giữ quyền 600.
2. Mở chiều ra từ VPS tới máy chủ SMTP (587 hoặc 465) và HTTPS 443. Một số nhà cung cấp VPS chặn cổng gửi mail, cần yêu cầu mở.
3. Deploy lại để container nhận biến mới.
4. Bản tin: vào Dashboard, thẻ **Bản tin email** không còn cảnh báo chưa cấu hình SMTP. Đăng ký thử một email của mình.
5. Trợ lý AI: thêm nhà cung cấp, bấm **Thử**, bấm **Lập chỉ mục ngay**, rồi bật trợ lý. Các bước: [be/17 §10](../architecture/be/17-ai-assistant.md#10-bật-lần-đầu).

Bản phát hành từ migration 18 trở đi: `AddExhibitPublicSearchText` ghi lại bảng `exhibit_revisions` và khóa ghi trong lúc chạy, nên deploy ngoài giờ biên tập.

## Cập nhật và rollback

Dùng [CI/CD](ci-cd-guide.md). Nếu cần triển khai thủ công đã duyệt, nhập thông tin cùng một run xanh từ job summary trên VPS.

```bash
cd /opt/aura/staging
read -rp 'SHA ' REVISION
read -rp 'API sha256:... ' BACKEND_DIGEST
read -rp 'Web sha256:... ' FRONTEND_DIGEST
export REVISION BACKEND_DIGEST FRONTEND_DIGEST
TARGET=staging make deploy
cat .deploy/current
```

Script kiểm tra đích, quyền file, digest, trạng thái trước đó, pull, xác minh origin, DB và bucket private. Nếu có migration thiếu, dừng trước ghi. Chỉ chủ DB sau khi review tương thích ngược, kiểm tra backup và cho phép đúng commit mới thực hiện trên VPS.

```bash
[[ $REVISION =~ ^[0-9a-f]{40}$ ]] && touch ".deploy/approve-$REVISION"
TARGET=staging make deploy
```

Bước này chạy backup, tiêu thụ duyệt, chạy TypeORM JS và bổ sung bản dịch thiếu, rồi kiểm tra lại. Nếu migration xong mà bước bản dịch lỗi hoặc bị ngắt, file `.deploy/seed-pending` còn lại và chặn mọi bản phát hành mới; xem lại DB, tạo duyệt mới rồi chạy lại `make deploy` để nạp lại (chạy lại an toàn, không ghi đè bản Admin đã sửa). Lùi bản cũ không bị chặn. Nếu chỉ đổi bản dịch, chủ DB chạy riêng `node dist/database/seeds/seed-translations.js` bằng compose run như trong deploy.sh. Deployment một VPS có khoảng gián đoạn khi recreate. Chỉ sau khi kiểm tra cả loopback và HTTPS mới ghi current và previous. Khi lỗi, tự lùi image, lần đầu chưa có bản cũ thì dừng. Lùi thủ công chỉ sau khi xác nhận schema tương thích.

```bash
TARGET=staging make rollback
bash deploy/scripts/healthcheck.sh https://staging.example.com
```

Nếu SSH đứt hoặc hết dung lượng, so sánh .deploy/current, before, candidate với container đang chạy trước khi thử lại. Bảo quản image cũ và bản cấu hình tương ứng. Không khôi phục DB tự động.
