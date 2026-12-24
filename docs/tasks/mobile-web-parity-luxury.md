# Đồng bộ mobile với web khách

> **Plan:** [261225-0017-mobile-web-parity-luxury-upgrade](../plans/261225-0017-mobile-web-parity-luxury-upgrade/plan.md) · **Ngày:** 2026-12-25

## Đã làm

| Phase | Nội dung |
| --- | --- |
| 0–1 | Bảng màu nền đêm và vàng đồng dùng chung, tab bar mới, header theo thương hiệu, bỏ route thử nghiệm và chữ debug |
| 2 | Trang chủ: hero tràn viền, số liệu, bài viết mới, bản tin |
| 3 | Tab Bộ sưu tập, so sánh 2–3 hiện vật, tab Của tôi |
| 4 | Chi tiết: phụ đề theo lời, chế độ đọc, ghi chú, nguồn ảnh |
| 5 | Bài viết: đọc, tim, bình luận, chia sẻ |
| 6 | Trợ lý bảo tàng có nguồn trích dẫn, ẩn khi API báo tắt |
| 7 | Tham quan 2D có hướng dẫn; phòng 3D có sơ đồ, tìm hiện vật, đổi phòng |
| 8 (một phần) | Icon, splash, khai báo dữ liệu thu thập trên iOS, `version` 0.2.0, QR mở bài viết và link hiện vật của web |

## Chưa làm

- **Link web mở thẳng app:** cần domain chính thức, Apple Team ID và SHA-256 của khóa ký Android.
- **Chụp ảnh trong phòng 3D:** để lại vì cần thêm module native.
- **Kiểm trên máy thật:** FPS phòng 3D, AR, TalkBack/VoiceOver, chữ hệ thống 200%.

## Khi phát hành

- `version` đã tăng nên cần build native mới. OTA phát sau đó không tới bản 0.1.0.
- Khai báo Data safety trên Google Play phải thêm: email (bản tin), tên hiển thị và nội dung bình luận, câu hỏi cho trợ lý, mã khách ngẫu nhiên.
- Chạy `npm run seed` ở back-end để có chuỗi dịch mới; thiếu bước này app hiện chữ tiếng Việt dự phòng.
