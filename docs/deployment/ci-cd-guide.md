# GitHub Actions và GHCR

## Luồng kiểm tra

CI chạy trên PR đến dev/main, push vào hai nhánh và Run workflow. Backend dùng PostgreSQL 16 tạm trên runner và giữ các ngưỡng 80%. Frontend kiểm tra kiểu, lint, Vitest và build. Playwright dùng dev server cho audio-player, guided-tour-core và hai spec import trực tiếp từ /src, dùng preview cho CMS, audio công khai và sáu shard Chrome/SwiftShader. Mobile giữ Jest, Hermes và workflow Maestro theo đường dẫn riêng.

Job containers kiểm tra Compose, mô phỏng lỗi và chạy smoke trên hai build Buildx. Job security dùng Gitleaks và cổng npm audit mức high (`deploy/scripts/audit-gate.mjs`). Image được quét Trivy từ tar cục bộ, không gắn Docker socket. Ngoại lệ đã review của cả hai nằm trong `deploy/security/`, xem [hướng dẫn bảo mật](security-guide.md). Chỉ khi toàn bộ job bắt buộc thành công thì workflow dùng lại release.yml mới chạy cho dev hoặc main của ailabs26/ailabs-museum. Không phát hành từ PR. Khi sửa chính sách bắt buộc, chọn các job CI, không yêu cầu deploy trên PR.

Release build lại bằng cache của Buildx, chạy smoke và Trivy trên chính cặp image chuẩn bị đẩy. Tag là SHA đủ 40 ký tự. Khi Run workflow từ main có thể điền thêm `v1.2.3` vào version. Nếu tag đã có image khác, quy trình dừng. Digest ghi ở job summary, chuyển thẳng qua outputs cho deploy. Chạy thủ công vẫn qua CI. Bảo vệ dev/main, giới hạn sửa workflow và cấm force push.

## Thiết lập một lần

1. Cho phép GitHub Actions dùng Docker và actions đã ghim SHA. Tổ chức phải cho phép tạo hai package `ghcr.io/ailabs26/aura-backend` và `ghcr.io/ailabs26/aura-frontend`. Nếu đã tồn tại, liên kết repository và cấp Actions quyền ghi. Job publish dùng GITHUB_TOKEN với packages:write, các job khác chỉ cần contents:read. Tham khảo [quyền GHCR](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).
2. Tạo GitHub Environments staging chỉ cho dev và production chỉ cho main. Đặt required reviewers, chặn tự duyệt nếu gói hỗ trợ. Nếu không hỗ trợ, giữ tắt tự động và dùng quy trình người vận hành duyệt digest trên VPS.
3. Khởi tạo VPS theo [runbook](vps-deployment.md), cấu hình các secret riêng từng Environment.

| Secret | Nội dung |
|---|---|
| DEPLOY_HOST | Tên DNS hoặc IPv4 máy SSH cổng 22 |
| DEPLOY_USER | Tài khoản triển khai riêng |
| DEPLOY_KEY | Private key SSH đa dòng của tài khoản đó |
| DEPLOY_KNOWN_HOSTS | Dòng known_hosts đã đối chiếu fingerprint qua console VPS |

4. Đặt repository variables `ENABLE_STAGING=true` sau khi có staging. Chỉ đặt `ENABLE_PRODUCTION=true` sau khi có cổng duyệt, kiểm tra staging và được phép vận hành. Thiếu biến thì bỏ qua deploy. Hai biến không điều khiển việc publish khi CI xanh.
5. Kiểm tra tab Actions, chấp thuận Environment nếu đã kiểm chứng backup, mã và digest. Concurrency theo đích, xác minh HEAD ở bước SSH và flock tại VPS ngăn ghi đè đồng thời. Không chuyển token GHCR hay khóa Supabase qua SSH.

Có thể gọi lại CI sau khi workflow đã có trên nhánh mặc định và được phép phát hành.

```bash
gh workflow run ci.yml --ref dev
gh run list --workflow ci.yml --limit 5
```

Phần cứng XR, kiểm thử live với dữ liệu thật, chứng thư công khai và luồng đăng nhập trên thiết bị thuộc kiểm tra staging. Không đưa secret thật vào Playwright trace.
