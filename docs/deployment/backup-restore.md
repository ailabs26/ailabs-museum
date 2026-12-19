# Sao lưu và phục hồi

Chủ DB chịu trách nhiệm xác minh điểm khôi phục trước thay đổi schema. Bật backup/PITR phù hợp với gói dịch vụ và kiểm tra định kỳ trong Dashboard. [Tài liệu Supabase](https://supabase.com/docs/guides/platform/backups) nêu rõ backup DB chỉ chứa metadata của object. Phải lưu riêng dữ liệu Storage, khóa mã hóa TOTP, cấu hình và digest.

## Sao lưu VPS

```bash
cd /opt/aura/staging
make backup
cd "$HOME/aura-backups/staging"
sha256sum -c -- *.sha256
```

Wrapper đọc DATABASE_URL từ file quyền 600, ép verify-full, gọi script sẵn có của backend. Cần pg_dump và pg_restore cùng phiên bản hoặc mới hơn server, Python 3 và quyền đọc schema. pg_dump -Fc có kiểm tra mục bảng, checksum và retention. Nếu role không đọc được schema Supabase quản lý, xử lý quyền hoặc dùng backup do nhà cung cấp quản lý với chủ DB trước phát hành. Không bỏ qua lỗi backup.

Đề xuất chạy hằng đêm bằng timer hoặc crontab của tài khoản deploy, kiểm tra exit code, dung lượng và tuổi bản cuối mỗi sáng. Mặc định giữ 14 ngày và ít nhất 3 bản local. Sao chép sang kho mã hóa khác tài khoản, giữ thêm 4 tuần và 3 tháng, kiểm thử phục hồi hằng tháng. Đảm bảo chính sách lưu trữ phù hợp dữ liệu cá nhân trong audit và thông tin đăng nhập.

## Storage

Tạo hai cấu hình rclone riêng bằng `rclone config`. Remote `museum` dùng endpoint S3 tương thích và khóa Storage do người vận hành cấp. Remote `vault` trỏ kho ngoài đã mã hóa. Giới hạn quyền, không dùng khóa này trong trình duyệt. Tạm dừng ghi CMS khi lấy cặp snapshot DB và Storage cần nhất quán.

```bash
set -eu
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
BUCKET=museum-assets
rclone copy "museum:$BUCKET" "vault:aura/staging/$STAMP/storage"
rclone check --download "museum:$BUCKET" "vault:aura/staging/$STAMP/storage"
rclone copy "$HOME/aura-backups/staging" "vault:aura/staging/$STAMP/db"
```

Ghi nhận thời điểm, project, bucket, phiên bản ứng dụng và checksum. Sao lưu cả quarantine, các bản ảnh thu nhỏ và GLB. Cấu hình lifecycle bên kho ngoài. Phục hồi bằng copy sang bucket **private trống khác** và kiểm tra lại với rclone check trước khi đổi cấu hình của môi trường thử.

## Diễn tập và sự cố

Tại checkout đầy đủ có node_modules, sau khi chủ DB duyệt chạy migration có sẵn trên DB tạm, chạy:

```bash
SCALE=2 bash back-end/tools/db/backup-restore-drill.sh
```

Script chỉ xóa container thử do chính nó tạo. Đối chiếu checksum, dấu mốc trước/sau, fingerprint, migration và test trên bản phục hồi. Không dùng thời gian tại máy dev làm cam kết RPO/RTO cho VPS.

Khi xảy ra sự cố, chặn ghi, giữ nguyên hệ thống gốc, ghi nhận thời điểm và báo chủ DB. Xác minh checksum rồi dùng project khôi phục riêng của Supabase hoặc một DB mới trống do chủ DB cấp. Ví dụ cho DB thử do DBA cấu hình trong pg_service.conf, không có kết nối production.

```bash
read -rp 'Tên file dump trong thư mục backup ' DUMP
sha256sum -c -- "$DUMP.sha256" && pg_restore --list "$DUMP" >/dev/null
# Chỉ sau khi DBA xác nhận DB mới trống và quyền của service
PGSERVICE=aura_recovery pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --dbname='service=aura_recovery' "$DUMP"
```

Kiểm tra role, extension, RLS, media, 2FA, các revision và quyền CMS. Quyết định chuyển traffic hoặc xử lý dữ liệu thiếu cần phê duyệt riêng. Không tự chạy down migration, xóa schema hay ghi đè DB production. Lùi image theo [runbook VPS](vps-deployment.md) nếu chỉ lỗi ứng dụng.
