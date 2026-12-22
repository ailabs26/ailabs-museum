# 10 — Phương án mở rộng lên 1.000–2.000 khách đồng thời

> Trạng thái: bước 0 đã làm. Bước 1–4 là **đề xuất**, chưa triển khai.
> Yêu cầu bắt buộc của dự án vẫn là 100 khách đồng thời (NFR-08).

## Kết luận

Giữ **modular monolith**, không cần microservices. Cần thêm ba lớp quanh nó:

1. **CDN** phát ảnh, âm thanh, mô hình 3D và file tĩnh.
2. **Cache** kết quả API công khai, để không truy vấn lại database cho mỗi khách.
3. **Nhiều instance API** sau load balancer, cùng **một worker** cho việc nền.

## Vì sao hiện tại chưa đủ

| Giới hạn | Số liệu | Ở mức 2.000 khách |
|---|---|---|
| CPU của một tiến trình Node | Đo được khoảng 300 request/giây ([k6](../tasks/be/k6-api-load.md)); 1.000 VU có p95 2,1 giây | Cần khoảng 1.400 request/giây (2.000 × 0,69), gần gấp 5 lần |
| Băng thông mô hình 3D | Phòng Công nghệ có 7 mô hình, tổng 19,9 MB | Tất cả mở phòng lần đầu: khoảng 40 GB, hơn 5 phút trên đường 1 Gbps |
| Đường đi của media | Supabase → back-end → khách | Mỗi file chiếm băng thông của back-end hai lần |
| Bộ nhớ trong tiến trình | Rate limit, hàng đợi upload | Không dùng chung được giữa các instance |

0,69 request/giây mỗi khách là nhịp của kịch bản k6, nhanh hơn khách thật, nên đây là ước tính thiên về an toàn.

## Kiến trúc đích

```mermaid
flowchart LR
  V[Khách] --> CDN[CDN]
  CDN --> LB[Caddy / nginx<br/>load balancer]
  LB --> A1[API 1]
  LB --> A2[API 2]
  LB --> A3[API ...N]
  A1 & A2 & A3 --> R[(Redis<br/>cache, rate limit)]
  A1 & A2 & A3 --> P[Connection pooler]
  P --> DB[(PostgreSQL)]
  A1 & A2 & A3 --> S[(Supabase Storage)]
  W[Worker<br/>upload, cron, email] --> P
  W --> S
```

## Thứ tự làm

### Bước 0: Nén dữ liệu (đã làm)

- Caddy 2.11 tự thêm header `Via`, làm nginx ngừng nén JS/CSS. `gzip_proxied any` khắc phục việc này.
- Nén thêm JSON công khai: dữ liệu phòng Lịch sử giảm từ 184 KB còn 54 KB. API đăng nhập và quản trị vẫn không nén (BREACH).
- nginx nhận 4.096 kết nối mỗi tiến trình, trước đây là 1.024.
- `.env.example` đặt `PUBLIC_API_RATE_LIMIT=15000` cho khách chung Wi-Fi. Giá trị mặc định trong code vẫn là 600. Đánh đổi: một IP xấu có thể gửi tới 250 request/giây, gần bằng sức chịu của một instance.

### Bước 1: CDN cho media và file tĩnh

Lợi ích lớn nhất cho tốc độ tải mà khách cảm nhận được, ít phải sửa code.

- File `/assets/*` có hash trong tên và đã đặt cache một năm, CDN giữ được ngay.
- `/media/*` đang trả `no-cache` kèm ETag SHA-256. CDN giữ nội dung nhưng hỏi lại back-end mỗi request; back-end trả 304 không có nội dung.
- Không để CDN giữ media quá hạn mà không hỏi lại: hiện vật vừa ẩn vẫn sẽ tải được, trái BR-22/AC-51.
- Cần kiểm chứng với nhà cung cấp CDN: có tuân thủ `no-cache` + ETag không, có cache đuôi `.glb` không, và có bỏ qua URL đã ký (`no-store`) không.
- Phải cập nhật cách lấy IP thật của khách, nếu không mọi khách sẽ bị tính chung IP của CDN.

### Bước 2: Cache API công khai theo phiên bản nội dung

Cache theo thời gian (ví dụ 60 giây) **không dùng được**: BR-22 yêu cầu ẩn/xuất bản có hiệu lực ngay với request mới.

- Thêm một số phiên bản nội dung trong database, tăng trong **cùng transaction** với mọi thao tác làm đổi nội dung công khai (hiện vật, phòng, media, bản dịch).
- Mỗi request đọc số phiên bản (một truy vấn nhỏ), rồi lấy kết quả đã dựng sẵn theo khóa `phiên bản + đường dẫn + ngôn ngữ`.
- Dùng phiên bản làm ETag để trả 304 mà không phải dựng lại dữ liệu.
- Rủi ro chính là bỏ sót một đường ghi. Nên tăng phiên bản bằng trigger ở database và có test cho từng thao tác. Bước này cần migration trên database dùng chung.

### Bước 3: Nhiều instance API và một worker

Phải sửa trước khi chạy instance thứ hai:

| Chỗ đang giả định một instance | Hậu quả nếu bỏ qua | Cách sửa |
|---|---|---|
| `PublicRateLimiter`, `AuthRateLimiter`, `PartnerRateLimiter` | Mỗi instance đếm riêng, chặn dò mật khẩu yếu đi | Bộ đếm trong Redis |
| `MediaUploadJobService`: file chờ nằm trong RAM; lúc khởi động đánh dấu lỗi mọi job dang dở | Khởi động lại một instance làm hỏng job của instance khác | Lưu file tạm vào Storage, worker nhận job |
| Các `@Cron` (dọn media, phiên, bản tin, chỉ mục AI) | Chạy trùng trên mọi instance | Chỉ bật ở worker |
| Pool 10 kết nối mỗi instance (`DATABASE_POOL_MAX`) | Tổng kết nối vượt giới hạn Supabase | Tính tổng pool theo gói đang dùng, cân nhắc pooler |

Worker dùng **cùng mã nguồn**, chỉ khác cấu hình khởi động. Số instance: khoảng 6 nếu chưa có cache (1.400 / 300 cộng dự phòng); sau bước 2 phải đo lại, có thể chỉ cần 2–3. Con số này giả định database không trở thành điểm nghẽn mới.

### Bước 4: Giảm dung lượng phải tải

CDN không giúp khách có mạng chậm: 19,9 MB trên 4G 10 Mbps vẫn mất khoảng 16 giây.

- Tải mô hình gần khách trước, phần còn lại tải dần.
- Giảm kích thước texture (KTX2/WebP) và nén lưới (Draco/Meshopt) cho mô hình nặng nhất.
- Mục tiêu đề xuất: mỗi phòng dưới 8 MB. Phòng Lịch sử (6,0 MB) và Nghệ thuật (7,4 MB) đã đạt.

## Tiêu chí đo

Đo trên máy chủ thật, bắn tải từ máy khác, có cả media. Các bài đo trước chạy k6, API và database trên cùng một máy và chưa tính media.

| Chỉ số | Mục tiêu đề xuất ở 2.000 khách |
|---|---|
| p95 API công khai | < 500 ms |
| Tỷ lệ lỗi | < 1% |
| Media lấy từ CDN | > 95% dung lượng |
| Ẩn hiện vật khi cache đã nóng | Request kế tiếp không còn thấy (AC-51) |

## Cần nhóm quyết định

1. Có thật sự cần mức 1.000–2.000 khách, hay chỉ giữ làm hướng mở rộng? Bước 1 và 4 có ích ở mọi mức tải.
2. Chọn CDN nào, dùng tên miền nào?
3. `README.md` của thư mục này ghi "TTL cache ≤ 60s", mâu thuẫn với BR-22. Tài liệu này theo BR-22.
