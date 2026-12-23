# Kế hoạch đưa Aura Museum lên một VPS

Cơ sở kiểm tra ngày 13/12/2026 là `origin/dev` tại `a8952b5a`. Nhánh hiện có trùng cơ sở. Giữ nguyên sửa đổi của nhóm trong kế hoạch CMS và tệp .env cục bộ. Không push, triển khai thật hay thao tác migration khi chưa được duyệt.

## Kết quả khảo sát

- Ba lockfile npm, CI Node 24, README từng app còn ghi mức tối thiểu khác nhau. NestJS 10 có Helmet, CORS, giới hạn theo IP, cookie Secure khi production, shutdown hooks, probe DB 2 giây. Còn mở Swagger, lỗi 500 có thể trả nội dung exception, TLS PG thiếu CA chưa xác minh, chưa giới hạn pool tường minh.
- TypeORM tắt synchronize, glob đọc cả JS. Lệnh deploy hiện cần ts-node và bổ sung bản dịch. Nhiều test tích hợp tự gọi migration khi có URL test.
- Vite có hai HTML entry, mặc định trỏ localhost. API kiểm quyền trước khi phát media có ETag, Range, URL ký. Có đường GLB riêng qua API. Giữ bucket private theo kế hoạch Supabase thay cho MinIO trong kế hoạch VPS cũ.
- Chưa có Docker, proxy, phát hành, phục hồi. CI đã kiểm tra cả Expo, coverage 80% và 6 shard tour. Audio nằm ngoài danh sách. start.sh giết PID theo cổng và in tài khoản mẫu.

## Thứ tự thực hiện

| Pha | Ưu tiên | Cần | Nghiệm thu | Trạng thái |
|---|---|---|---|---|
| 0 | P0 | Git | Kiểm tra mã, quy ước, kế hoạch, môi trường | Đã khảo sát |
| 1 | P0 | 0 | Kiểm định env, TLS, log, lỗi, CLI JS, dev an toàn | Đã kiểm tra build và runtime |
| 2 | P0 | 1 | Build sạch hai image non-root, Compose local và GHCR | Đã chạy hai image, GHCR chưa xác minh |
| 3 | P0 | 2 | SPA, IP, TLS, upload, cache và Range | Smoke đạt, TLS công khai chưa thử |
| 4 | P0 | 3 | CI cũ, gate phát hành, digest, khóa, smoke, rollback | Đã lint và thử rollback Docker, chưa chạy trên GitHub |
| 5 | P0 | 4 | Quét secret, phụ thuộc, image, quyền tối thiểu | Chặn phát hành do npm audit, Trivy và Gitleaks |
| 6 | P1 | 5 | Theo dõi, sao lưu và quy trình phục hồi | Đã phục hồi thử trên DB tạm |
| 7 | P0 | 1–6 | Chạy hồi quy, thử lỗi, đo thực tế và ghi phần bị chặn | Đã đo, còn live và toàn bộ shard |
| 8 | P1 | 7 | Runbook tiếng Việt, rà diff và kết luận | Đã lập báo cáo, chưa go-live |

Rủi ro chặn phát hành gồm schema không tương thích khi lùi image, chứng thư và IP proxy sai, lộ URL ký, thiết bị XR thiếu, quyền GHCR và Environment chưa xác nhận. Phải thử trên staging riêng với backup đã phục hồi thử trước khi bật production. Trạng thái triển khai mã và bằng chứng thực thi được tách trong báo cáo kiểm thử.
