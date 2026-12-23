# Cấu hình môi trường

`.env.docker` ở gốc dùng dạng thô KEY=value, không dấu nháy, không nội suy, mỗi khóa một lần. Chỉ backend nhận file. Đặt quyền 600, thư mục 700. Không dùng `source`, không xuất `docker compose config` ra log. Make và script chỉ định `--env-file /dev/null` để bỏ qua .env của máy.

| Khóa | Cách thiết lập |
|---|---|
| DATABASE_URL | PostgreSQL session pooler, ví dụ dạng `postgresql://USER:PASSWORD@HOST:5432/postgres`. Mã hóa URL cho ký tự đặc biệt. Production không nhận query string. |
| DATABASE_SSL, DATABASE_SSL_CA | Prod ép true. Mặc định dùng CA Node. Nếu cần CA riêng, mount chỉ đọc cùng đường dẫn cho API và lệnh một lần, đặt PGSSLROOTCERT tương ứng trên host backup. |
| DATABASE_POOL_MAX | 1–100, mặc định 10 mỗi tiến trình. Dành thêm kết nối cho preflight và sao lưu. |
| FRONTEND_ORIGIN, MEDIA_PUBLIC_BASE_URL | Cùng `https://tên-miền`, không path, không dấu / cuối. MOBILE_WEB_ORIGIN tùy chọn cho Expo web. |
| SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_STORAGE_BUCKET | URL HTTPS của project, khóa server và bucket private. Dùng khóa mới cho preflight. Không gửi khóa vào web/mobile. |
| MEDIA_STORAGE_DRIVER | local khi thử trên máy, supabase khi triển khai. MEDIA_ORPHAN_CLEANUP giữ dry-run. |
| JWT_ACCESS_SECRET, TOTP_ENCRYPTION_KEY, MEDIA_URL_SIGNING_SECRET | Sinh độc lập ít nhất 32 ký tự ngẫu nhiên mỗi khóa. Lưu khóa TOTP trong két riêng, mất khóa có thể làm mất khả năng giải mã 2FA. |
| NODE_ENV, PORT, TRUST_PROXY | Compose ép production, 3001, 1. Nginx ghi đè chuỗi IP trước NestJS. |
| WEB_PORT, API_MEMORY, API_CPUS, WEB_MEMORY, WEB_CPUS | Biến shell của Compose mặc định 8080, 1g, 1.5, 128m, 0.5. VPS đọc cổng từ .deploy/target. |
| BACKEND_DIGEST, FRONTEND_DIGEST | Chuỗi sha256 kèm 64 chữ số hex từ workflow, không lưu trong .env.docker. |

Các biến điều chỉnh TTL, rate limit, bcrypt, số job và thời gian giữ media ở [mẫu backend](../../back-end/.env.example). Không đặt biến SEED_* trên VPS đang chạy. Để tạo khóa mới trong file mẫu trống, chạy một lần trước khi điền các trường còn lại.

```bash
python3 - <<'PY'
import pathlib, secrets
p = pathlib.Path('.env.docker')
lines = p.read_text().splitlines()
keys = {'JWT_ACCESS_SECRET=', 'TOTP_ENCRYPTION_KEY=', 'MEDIA_URL_SIGNING_SECRET='}
p.write_text(''.join(line + (secrets.token_hex(32) if line in keys else '') + '\n' for line in lines))
PY
chmod 600 .env.docker
```

Vite nhúng biến công khai lúc build. Docker đặt `VITE_API_BASE_URL=/api`, `VITE_MEDIA_BASE_URL=/media`. QR dùng origin hiện tại. Dev ngoài Docker theo [mẫu Vite](../../front-end/.env.example). Expo dùng `EXPO_PUBLIC_API_URL=https://tên-miền/api`. Không đặt khóa trong biến VITE_* hoặc EXPO_PUBLIC_*.
