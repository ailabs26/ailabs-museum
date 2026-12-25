# Nhật ký thay đổi

Các mốc phát hành của Aura Museum, mới nhất ở trên. Số phiên bản theo [Semantic Versioning](https://semver.org/lang/vi/). Các mốc trước 1.0.0 không gắn tag, nên ghi theo ngày gộp vào `main` và số PR.

## [1.0.0-rc.1] - 2026-12-25

Bản ứng viên để bàn giao, chốt trên nhánh `dev`. Bản `1.0.0` được gắn trên `main` sau khi [PR #411](https://github.com/ailabs26/ailabs-museum/pull/411) được duyệt và gộp.

### Thêm

- Trang **Chính sách riêng tư** (`/privacy`) bằng sáu ngôn ngữ, có link ở chân trang, khung trợ lý và form bình luận.
- Hướng dẫn [khởi tạo production lần đầu](docs/deployment/first-time-setup.md), [cho khách tham quan](docs/guides/visitor-guide.md) và [tích hợp cho đối tác](docs/guides/partner-api-guide.md).
- [Giấy phép phi thương mại](LICENSE) của nhóm ailabs26 và nhật ký thay đổi này.
- Khung xem từng hiện vật trong phòng 3D (#410), menu chọn ngôn ngữ và chân trang mới (#409).
- Ứng dụng di động đồng bộ chức năng và giao diện với web (#407).
- Tự xóa câu hỏi trợ lý AI quá hạn, mặc định 365 ngày; ghi nhật ký khi gửi bản tin bằng tay (#373).
- Bộ kiểm thử chéo tự động (#347) và kịch bản Maestro cho phòng 3D trên di động (#404).

### Sửa

- Tìm kiếm ra kết quả khi gõ không dấu (#396, #413).
- Phòng 3D: rò tài nguyên khi đổi phòng, tầm mắt khi đứng gần bục, tường bị cắt hình, phím di chuyển khi mở chi tiết (#368, #369, #371, #398).
- CMS: đăng xuất khi tải lại nhanh, kiểm tra dữ liệu nhập, số điểm chú ý, xem trước media khi mất mạng (#370, #394, #397, #399, #400, #401, #402).
- Giới hạn tần suất của báo cáo và bình luận; dữ liệu quá lớn trả 413 thay vì 500 (#392, #393).

### Khi nâng cấp

- Có một migration mới, `FoldExhibitPublicSearchText1794900000000`. Tổng cộng 23.
- Biến môi trường mới, không bắt buộc: `AI_QUESTION_RETENTION_DAYS`.
- Chạy `npm run db:deploy` để nạp cả bản dịch giao diện mới.

### Hạn chế đã biết

- AR, trình đọc màn hình và hiệu năng của ứng dụng di động chưa được nghiệm thu trên máy thật (#277, #279, #280, #281, #282, #283, #284). VR chưa thử trên kính thật.
- Báo lỗi Sentry và analytics của ứng dụng di động chưa kiểm trên môi trường thật: chưa có quyền project Sentry, sự kiện analytics mới giữ trong app, chưa gửi ra dịch vụ ngoài (#278).
- Ứng dụng di động chưa phát hành trên kho ứng dụng.
- Gửi bản tin gặp lỗi SMTP giữa chừng thì hiện vật của đợt đó bị coi là đã thông báo và không tự gửi lại.

## 2026-12-23 ([#344](https://github.com/ailabs26/ailabs-museum/pull/344))

- Bài viết có kiểm duyệt, thả tim và bình luận.
- Bản tin email xác nhận hai bước.
- Trợ lý AI trả lời theo nội dung đã xuất bản, có dẫn nguồn.
- Giao diện web khách mới; ứng dụng di động xem được offline.
- Docker, CI/CD, sao lưu và phục hồi.

## 2026-12-02 ([#240](https://github.com/ailabs26/ailabs-museum/pull/240))

- Ứng dụng di động bằng Expo: phòng 3D, AR, điểm chú ý.
- Mở rộng đa ngôn ngữ.

## 2026-11-17 ([#202](https://github.com/ailabs26/ailabs-museum/pull/202))

- Cải thiện khả năng tiếp cận theo WCAG, âm thanh và phụ đề.
- SEO và trang chủ mới.

## 2026-11-04 ([#151](https://github.com/ailabs26/ailabs-museum/pull/151))

- Xác thực hai lớp, quản lý phiên đăng nhập và thông báo trong CMS.
- API cho đối tác, chế độ VR, quản lý bản dịch.

## 2026-10-25 ([#90](https://github.com/ailabs26/ailabs-museum/pull/90))

- Hệ giao diện Aura Design System 2.0.

## 2026-10-24 ([#80](https://github.com/ailabs26/ailabs-museum/pull/80))

- Hoàn thành giai đoạn 1 (MVP): phòng 3D, tour, bộ sưu tập 2D dự phòng, CMS có phân quyền và kiểm duyệt.

[1.0.0-rc.1]: https://github.com/ailabs26/ailabs-museum/releases/tag/v1.0.0-rc.1
