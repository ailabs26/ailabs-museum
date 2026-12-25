# Báo cáo chạy 48 ca cross-test web

- Ngày: 24/12/2026
- Nhánh: `test/comprehensive-qa`, sau khi merge `dev` mới nhất (`8af7746b`).
- Kịch bản: [docs/tasks/cross-test](../../tasks/cross-test/README.md).
- Script: `tools/cross-test/`, cách chạy lại ở [chay-tu-dong.md](../../tasks/cross-test/chay-tu-dong.md).
- Không sửa mã sản phẩm. Chưa tạo issue, cột KQ trong các file kịch bản để trống cho người test tay.

## 1. Kết quả

| Mảng | PASS | FAIL | BLOCKED một phần |
|---|---|---|---|
| [Phòng 3D, bài viết](../../tasks/cross-test/01-phong-3d-bai-viet.md) (11 ca) | TH-01, 02, 03, 07, 09, 13, 17 | TH-06, 08, 15 | TH-12: chụp ảnh đạt, VR chưa có kính |
| [Đăng nhập, phân quyền, web khách](../../tasks/cross-test/02-dang-nhap-phan-quyen-web-khach.md) (17 ca) | QU-01, 03, 04, 05, 06, 07, 08, 09, 10, 11, 13, 15 | QU-02, 12, 14, 16, 17 | |
| [Hiện vật, media, kiểm duyệt](../../tasks/cross-test/03-hien-vat-media-kiem-duyet.md) (13 ca) | TI-01, 02, 03, 04, 06, 07, 08, 09, 10, 11 | TI-05, 12, 13 | |
| [Vận hành, API đối tác, bản dịch](../../tasks/cross-test/04-van-hanh-api-ai-mobile.md) (7 ca) | TE-01, 02, 03, 04, 06, 07, 08 | | |
| **Tổng 48** | **36** | **11** | **1** |

Làm thêm TH-16 (bản tin): đạt, nhưng với hộp thư giả trên máy, chưa thử nhà cung cấp email thật.

## 2. Lỗi mới

| Mã | Mức | Ca | Lỗi | Chỗ nghi ngờ |
|---|---|---|---|---|
| BUG-08 | Cao | TH-06 | Trong phòng 3D, bấm vào hiện vật xong thì phím `W A S D` mất tác dụng. Bấm `S` không dừng được camera đang bay. Phải bấm lại vào khung 3D mới đi tiếp được. | `ExhibitDetailPanel.tsx:54` chuyển focus sang tiêu đề, còn phím chỉ nhận khi canvas có focus |
| BUG-09 | Trung bình | TI-12 | Nhập CSV: dòng để trống tên tiếng Việt vẫn báo hợp lệ và tạo ra bản nháp không tên. | `exhibit-transfer.service.ts` |
| BUG-10 | Trung bình | TI-03 | Mất mạng đúng lúc mở form thông tin media: cả trang CMS bị thay bằng màn hình lỗi, chỉ còn nút "Tải lại". | `MediaPreview.tsx:6` (tải `ModelPreview` lỗi, không có khung chặn lỗi riêng) |
| BUG-11 | Trung bình | QU-17 | Khi API tắt, trang danh sách bài viết không có nút "Thử lại". Trang chi tiết báo sai là "Không tìm thấy bài viết". | `PostsListPage.tsx:81`, `PostDetailPage.tsx:89` |
| BUG-12 | Trung bình | QU-02 | Mật khẩu quá phổ biến (ví dụ `Password2024!`) được chấm "Mạnh", lưu thì chỉ báo "Dữ liệu không hợp lệ", không nói lý do. | `password-policy.ts:70` có câu báo rõ nhưng giao diện không hiện |
| BUG-13 | Trung bình | TI-13 | Gửi báo cáo quá nhanh thì form hiện nguyên câu `ThrottlerException: Too Many Requests`. Chữ đã gõ vẫn còn. | Form báo cáo chưa xử lý mã 429 |
| BUG-14 | Trung bình | QU-16 | Đóng form báo cáo xong, focus không về nút đã bấm. Ô chọn ngôn ngữ trên đầu trang không có viền focus. | Form báo cáo, header |
| BUG-15 | Thấp | ngoài ca | Danh sách hiện vật trong CMS ghi "0 điểm" dù hiện vật có 2 hotspot. | `exhibit-response.dto.ts:155` |
| BUG-16 | Thấp | TI-05 | Nhập tỉ lệ (scale) bằng 0 thì tự đổi thành 0,01 mà không báo. | `ExhibitsPage.tsx` |
| BUG-17 | Thấp | TH-08 | Tua audio rơi đúng mốc nối hai câu phụ đề thì hiện cả hai câu, tới khi sang câu sau. Tua chỗ khác vẫn đúng. | `AudioPlayer.tsx:64`; chính trình duyệt trả về cả hai câu |

## 3. Lỗi cũ vẫn còn

- **BUG-01** (TH-15): vừa thả tim xong, nút hiện 0; tải lại mới đúng.
- **BUG-04** (TI-13): báo cáo thứ 6 trong một phút không bị chặn. Đo được là tới lần thứ 31 mới chặn, trong khi yêu cầu là 5.
- **QU-12**: tìm kiếm ở trang công khai không ra kết quả khi gõ không dấu hoặc thừa dấu cách ở giữa. Ô tìm trong phòng 3D thì gõ không dấu được.

BUG-02, 03, 05, 06, 07 không kiểm lại trong đợt này.

## 4. Cần nhóm quyết định

- **QU-14**: danh sách so sánh không được giữ khi tải lại trang. Nếu đây là chủ ý thì sửa kịch bản, nếu không thì là lỗi.

## 5. Cách làm và giới hạn

- Dùng một bản sao riêng của ứng dụng với PostgreSQL tạm trên máy. Không đụng DB Supabase dùng chung.
- Thao tác bằng Edge thật do Playwright điều khiển: bấm chuột, gõ phím, đọc tọa độ camera thật trong phòng 3D.
- TH-01: việc chuyển tab được giả lập bằng sự kiện của trình duyệt.
- TH-09: việc mất mạng khi tải mô hình được tạo bằng cách chặn đúng yêu cầu đó.
- Mô hình 3D lấy từ một kho giả trên máy. Với cấu hình mặc định trong `.env.example`, API mô hình luôn trả 503 vì thiếu kho Supabase.
- TI-12, TE-03: đã kiểm nội dung file CSV, chưa mở bằng Excel.
- QU-16: chưa thử Firefox và Safari.

Chưa làm được trên máy này: kính VR (TH-12), khóa AI (TE-09, 10, 11), điện thoại thật (TH-11, TE-05, TI-14 đến 16, TE-12 đến 16).

## 6. Test tự động sau khi merge `dev`

| Bộ | Kết quả |
|---|---|
| Back-end `npm test` | 2669 đạt, 0 trượt, 2 todo |
| Back-end với PostgreSQL thật | 229/232 đạt, 0 trượt, 3 todo |
| Front-end unit | Đạt hết, sau khi sửa kỳ vọng trong `museumCamera.test.ts` theo khoảng cách tường mới |
| Mobile | Đạt hết |
| Playwright | 683 test: 624 đạt, 31 trượt, 18 bỏ qua, 10 không chạy. Chạy lại riêng nhóm trượt, từng test một: 30 vẫn trượt |

Về 30 test Playwright trượt ổn định:

- Mã sản phẩm của nhánh giống hệt `dev`, nên không phải do nhánh này gây ra.
- 1 test (`asset-pipeline`) trượt vì máy thiếu gói `@gltf-transform/core`.
- 29 test còn lại chưa phân loại là test cũ hay lỗi thật, nên có thể còn che lỗi.
