# Khởi tạo production lần đầu

Dành cho người vận hành có quyền trên VPS và database. Làm **một lần** cho mỗi môi trường mới, khi database còn trống. Các lần cập nhật sau chỉ dùng [quy trình deploy thường](vps-deployment.md#cập-nhật-và-rollback).

`make deploy` không tự tạo database: bước kiểm tra đầu của nó cần bảng `public.migrations`, nên trên database trống nó dừng với thông báo `Check runtime configuration, origin, private bucket and provisioned database`. Trang này tạo schema, vai trò và quản trị viên đầu tiên để lần deploy đầu chạy được.

## 1. Chuẩn bị

Làm xong mục [Cấp phát](vps-deployment.md#cấp-phát) của hướng dẫn VPS, rồi kiểm:

- [ ] `/opt/aura/production` có `compose.yaml`, `compose.prod.yaml`, `Makefile`, `deploy/`; đã đăng nhập GHCR.
- [ ] `.deploy/target` đúng đích, tên miền và cổng, ví dụ `production museum.example.com 8080`.
- [ ] `.env.docker` quyền 600, đã điền theo [biến môi trường](environment-variables.md). **Không** thêm biến `SEED_*` vào file này.
- [ ] `TOTP_ENCRYPTION_KEY` và `AI_SECRET_KEY` (nếu dùng) đã lưu trong két riêng.
- [ ] Bucket Storage để **private**.
- [ ] Database còn trống. Chạy câu dưới trong SQL Editor của Supabase; cả hai cột phải là `NULL`:

```sql
SELECT to_regclass('public.migrations') AS migrations, to_regclass('public.users') AS users;
```

Nếu có cột khác `NULL` thì database đã được dùng. **Dừng lại** và hỏi chủ database.

Tài khoản trong `DATABASE_URL` phải tạo được bảng và extension `uuid-ossp`, `citext`, `pg_trgm`.

## 2. Nạp phiên bản và định nghĩa lệnh

Lấy SHA và hai digest từ job summary của **cùng một** lần CI xanh trên `main`. Giữ nguyên cửa sổ shell này cho tới hết bước 5.

```bash
cd /opt/aura/production
read -rp 'SHA ' REVISION
read -rp 'API sha256:... ' BACKEND_DIGEST
read -rp 'Web sha256:... ' FRONTEND_DIGEST
read -r TARGET DOMAIN WEB_PORT < .deploy/target
export REVISION BACKEND_DIGEST FRONTEND_DIGEST TARGET WEB_PORT API_ENV_FILE="$PWD/.env.docker"
compose() { docker compose --env-file /dev/null -p "aura-$TARGET" -f compose.yaml -f compose.prod.yaml "$@"; }
compose config -q && compose pull
```

## 3. Tạo schema

```bash
compose run --rm --no-deps -T backend node node_modules/typeorm/cli.js migration:run -d dist/config/data-source.js
```

Lệnh in `executed successfully` cho từng migration. Nếu lỗi, mọi thay đổi của lần chạy được hoàn tác: sửa nguyên nhân (thường là quyền tạo extension hoặc `DATABASE_URL`) rồi chạy lại.

## 4. Tạo vai trò và quản trị viên đầu tiên

Mật khẩu ở đây chỉ dùng tạm cho lần đăng nhập đầu. Lệnh seed **không** kiểm tra độ mạnh, nên hãy sinh ngẫu nhiên:

```bash
read -rp 'Email quản trị viên ' SEED_ADMIN_EMAIL
SEED_ADMIN_PASSWORD="$(openssl rand -hex 12)a1"
export SEED_ADMIN_EMAIL SEED_ADMIN_PASSWORD
compose run --rm --no-deps -T -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD backend node dist/database/seeds/seed.js
echo "Mật khẩu tạm: $SEED_ADMIN_PASSWORD"
unset SEED_ADMIN_EMAIL SEED_ADMIN_PASSWORD
```

Kết quả cần thấy: 3 vai trò (`admin` 39 quyền, `moderator` 13, `editor` 15), dòng `+ admin <email>` và `Seed xong.` Nếu thấy `Bỏ qua tạo admin` thì thiếu biến; chạy lại cả khối lệnh.

Lệnh này cũng tạo chuỗi giao diện và **hai khóa API đối tác mẫu**, sẽ xóa ở bước 6. Không chạy `seed:demo` hay `seed:models` trên production.

## 5. Deploy lần đầu

```bash
make deploy
cat .deploy/current
```

Thành công khi có dòng `Healthy production <SHA>`. Schema vừa tạo khớp phiên bản nên bước này không cần file duyệt. Lần đầu chưa có bản cũ để lùi: nếu lỗi, container bị dừng; xem [xử lý sự cố](troubleshooting.md).

## 6. Việc phải làm ngay sau khi web chạy

Đăng nhập `https://<tên-miền>/admin` bằng tài khoản vừa tạo:

1. **Cài đặt → Mật khẩu**: đổi mật khẩu tạm.
2. **Cài đặt → Xác thực 2 lớp**: bật và lưu mã khôi phục ở nơi an toàn.
3. **API Key đối tác**: xóa hai khóa mẫu "VietnamPlus" và "EduTech Labs". Không ai dùng được hai khóa này vì bản rõ đã bị bỏ, nhưng tên là dữ liệu giả và không nên nằm trong danh sách đối tác.
4. **Bản dịch đa ngôn ngữ**: tìm `trong-dong-dong-son` và xóa hai chuỗi mẫu nếu bảo tàng không có hiện vật này.
5. **Tài khoản**: tạo tài khoản riêng cho từng biên tập viên và kiểm duyệt viên. Không dùng chung tài khoản quản trị.
6. **Phòng trưng bày** và **Hiện vật**: nhập nội dung thật theo [hướng dẫn CMS](../guides/cms-user-guide.md).
7. Mở `/privacy`, kiểm nội dung [chính sách riêng tư](security-guide.md#chính-sách-riêng-tư) đúng với cách vận hành thật.
8. Tùy chọn: bật [bản tin và trợ lý AI](vps-deployment.md#bật-bản-tin-email-và-trợ-lý-ai).

Cuối cùng, chạy `make backup` để có bản sao lưu đầu tiên và đặt [lịch sao lưu](backup-restore.md).

## Câu hỏi thường gặp

| Tình huống | Cách xử lý |
| --- | --- |
| Chạy seed lần hai có sao không? | Không ghi đè mật khẩu admin đã có hoặc quyền đã chỉnh của vai trò khác. Quyền của `admin` luôn được nạp đủ. |
| Nhập sai email admin | Chạy lại bước 4 với email đúng, đăng nhập rồi khóa tài khoản sai trong **Tài khoản**. |
| `make deploy` báo `Unmanaged deployment` | Đã có container chạy ngoài quy trình. Kiểm tra bằng `compose ps -a`, xử lý xong mới deploy lại. |
| Chạy bằng Node, không dùng Docker | Trong `back-end/`: `npm run db:deploy`, rồi `npm run seed` với hai biến `SEED_ADMIN_*`. |

## Đã kiểm chứng tới đâu

Ngày 25/12/2026, trên PostgreSQL 16 trống trong Docker: 23 migration chạy hết, seed tạo đúng 3 vai trò, 39 quyền và một quản trị viên; tài khoản đó đăng nhập được vào image back-end và xóa được hai khóa mẫu. Lệnh migration và seed trong container cũng được CI chạy ở mỗi PR (`deploy/tests/smoke.sh`).

**Chưa thử** trên VPS và Supabase thật, vì dự án chưa có môi trường production. Nên làm thử trên staging trước.
