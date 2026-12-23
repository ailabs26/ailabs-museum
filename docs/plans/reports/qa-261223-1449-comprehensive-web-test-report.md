# Báo cáo kiểm thử toàn diện Aura Museum

- Ngày: 23/12/2026
- Nhánh: `test/comprehensive-qa`. Kiểm thử trên `dev` tại `e0995a08`; trước khi mở PR đã cập nhật lên `3155a437` (PR #346) và chạy lại test, typecheck, lint.
- Phạm vi thay đổi: chỉ thêm file test và báo cáo này. Không sửa mã nguồn ứng dụng.

## 1. Kết luận

Luồng chính chạy ổn: xem hiện vật, phòng 3D, đổi ngôn ngữ, đăng nhập, phân quyền, soạn – duyệt – xuất bản. Không thấy lỗ hổng cho phép vượt quyền.

Tìm được **7 lỗi**. Nên sửa trước khi release: BUG-01, BUG-02 và BUG-04, vì khách hoặc biên tập viên gặp trực tiếp khi dùng bình thường.

| Mã | Mức | Lỗi | Trạng thái xác nhận |
|---|---|---|---|
| BUG-01 | Cao | Thả tim bài viết xong, số tim hiện 0 | API + trình duyệt + test |
| BUG-02 | Cao | Bấm lưu mà không sửa gì, bài đang chờ duyệt bị đẩy về nháp | API + trình duyệt + test |
| BUG-04 | Cao | Giới hạn chống spam của Báo cáo vi phạm và Tim/Bình luận bị tráo cho nhau | Đo trên web thật + test |
| BUG-05 | Trung bình | Tải lại trang CMS liên tiếp quá nhanh thì bị đăng xuất | Trình duyệt |
| BUG-06 | Trung bình | Bật "Chế độ đọc" làm chữ nhỏ đi (20px → 16px) | Web thật |
| BUG-03 | Thấp | Gửi dữ liệu quá lớn nhận lỗi 500 thay vì 413 | API + test |
| BUG-07 | Thấp | Bấm link chân trang đôi khi không về đầu trang | Trình duyệt, chỉ khi điều khiển bằng script |

## 2. Cách kiểm thử

Back-end đang chạy trên máy nối vào **DB Supabase dùng chung**. Vì vậy:

- Web thật (`localhost:5173`): chỉ xem, không ghi dữ liệu, không đăng nhập CMS.
- Mọi thao tác ghi (đăng nhập, soạn bài, duyệt, upload, thả tim) làm trên một bản sao riêng của ứng dụng với PostgreSQL tạm. Bản sao này đã được tắt và xóa.

## 3. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| Back-end `npm test` | 2607 đạt | 2661 đạt, 0 trượt, 2 todo |
| Back-end `npm test` trên `dev` mới (`3155a437`) | – | 2669 đạt, 0 trượt, 2 todo |
| Back-end test với PostgreSQL thật | 213 đạt (bỏ file mới) | 224 đạt, 3 todo (xem mục 6 về test chập chờn) |
| Coverage back-end: dòng / nhánh / hàm | 82,58% / 83,61% / 84,72% | 84,14% / 84,22% / 86,48% |
| Front-end unit | 511 đạt, 75 file | 667 đạt, 83 file |
| Typecheck và lint, cả hai phía | – | Đạt |

Coverage và test PostgreSQL đo tại `e0995a08`, chưa đo lại sau khi cập nhật `dev`.

5 test "todo" mô tả đúng hành vi mong muốn của BUG-01 đến BUG-04. Chúng không làm đỏ CI; khi sửa xong lỗi thì bỏ cờ `todo`.

Một số file được phủ thêm nhiều (coverage dòng, chưa tính test DB):

| File | Trước | Sau |
|---|---|---|
| `post-comments.service.ts` | 28% | 100% |
| `stats.service.ts` | 59% | 100% |
| `mail.service.ts` | 47% | 100% |
| `ai-admin.service.ts` | 64% | 88% |

Kiểm thử hộp đen trên bản sao:

- API và bảo mật: 67/70 đạt, 3 trượt là BUG-01, 02, 03. Gồm header bảo mật, cookie, xoay vòng refresh token, SQL injection, CORS, dò tài khoản, khóa tài khoản.
- Phân quyền: thử 156 route với khách và với tài khoản không quyền. Chỉ các route chủ ý công khai mở được, không route nào trả lỗi 5xx.
- Luồng nghiệp vụ: 34/36 đạt. 1 trượt là BUG-04, 1 là tìm kiếm không dấu (không phải yêu cầu). Gồm upload file giả, duyệt/xuất bản, hai người sửa cùng lúc, ẩn khẩn cấp, báo cáo, bình luận, API key đối tác, dò mật khẩu.
- CMS trên trình duyệt: 16/16 trang trong menu mở được, không tràn ngang.

Web thật: trang chủ, bộ sưu tập, tìm kiếm, chi tiết, hiện vật/phòng không tồn tại, trang 404, bài viết, đổi Anh/Nhật và giữ sau khi tải lại, giao diện sáng/tối, phòng 3D. Tất cả chạy đúng, trừ các lỗi ở mục 4.

## 4. Chi tiết lỗi

### BUG-01 – Số tim luôn trả về 0 (Cao)

- **Tái hiện:** mở một bài viết có 0 tim, bấm tim. Số hiện 1 rồi về 0. Tải lại trang mới thấy 1. DB vẫn lưu đúng.
- **Nguyên nhân:** `back-end/src/modules/posts/repositories/posts.repository.ts`, hàm `toggleLike`. Với `UPDATE … RETURNING`, TypeORM trả `[rows, affected]`, còn code lấy phần tử đầu như thể đó là một dòng.
- **Sửa:** `const [[row]] = await em.query(...)`, giống cách `media.repository.ts` đang làm.

### BUG-02 – Lưu y nguyên làm mất trạng thái chờ duyệt (Cao)

- **Tái hiện:** mở bài đang "chờ duyệt", không sửa gì, bấm Ctrl+S. Bài chuyển về "nháp" và rời hàng chờ duyệt.
- **Ảnh hưởng thêm:** sửa bài rồi sửa ngược về đúng bản đang đăng, hệ thống vẫn báo có thay đổi chưa đăng.
- **Nguyên nhân:** `back-end/src/modules/posts/services/posts.service.ts` dòng 73, 140, 151 so sánh nội dung bằng `JSON.stringify`. PostgreSQL đổi thứ tự khóa của `jsonb`, nên cùng nội dung vẫn ra hai chuỗi khác nhau.
- **Sửa:** so sánh không phụ thuộc thứ tự khóa, ví dụ `isDeepStrictEqual` của `node:util`.

### BUG-04 – Giới hạn tần suất bị tráo (Cao)

- **Đo trên web thật** (header `X-RateLimit-Limit`, gửi dữ liệu sai nên không ghi gì):

| Route | Thiết kế | Thực tế |
|---|---|---|
| `POST /public/reports` | 5 lượt/phút | 30 |
| `POST /public/posts/:slug/like`, `/comments` | 30 lượt/phút | 5 |

- **Ảnh hưởng:** chống spam báo cáo yếu đi 6 lần. Khách dùng chung Wi-Fi bảo tàng (chung một IP) sẽ nhanh bị chặn khi thả tim hoặc bình luận. Biến `PUBLIC_REPORT_RATE_LIMIT` đang chỉnh nhầm route.
- **Nguyên nhân:** `content-reports.module.ts` và `posts.module.ts` cùng đăng ký `ThrottlerModule`. Module này là global nên hai cấu hình đè nhau.
- **Sửa:** đăng ký một lần duy nhất rồi đặt giới hạn theo từng route bằng `@Throttle`.

### BUG-05 – Tải lại CMS quá nhanh thì bị đăng xuất (Trung bình)

- **Tái hiện:** đăng nhập CMS, tải lại trang liên tiếp cách nhau khoảng 0,3 giây. Phiên mất ở lần thứ 3. Cách nhau 2,5 giây thì 14/14 lần vẫn giữ phiên.
- **Nguyên nhân:** mỗi lần tải trang đều gọi `/auth/refresh`. Nếu trang bị tải lại giữa chừng, server đã đổi token nhưng trình duyệt chưa nhận cookie mới. Lần sau gửi token cũ, server trả 401 và front-end xóa phiên.
- Khoảng ân hạn 10 giây trong `token.service.ts` ngăn việc thu hồi phiên, nhưng không cấp lại token nên người dùng vẫn bị đẩy ra. Mạng càng chậm thì càng dễ gặp.
- **Sửa:** cần chọn hướng, vì cấp lại token trong thời gian ân hạn là đánh đổi với bảo mật (xem mục 7).

### BUG-06 – Chế độ đọc làm chữ nhỏ đi (Trung bình)

- **Tái hiện:** mở chi tiết hiện vật, bật "Chế độ đọc". Phần câu chuyện giảm từ 20px xuống 16px dù hiển thị "Cỡ chữ 100%". Phải tăng lên khoảng 125% mới bằng ban đầu.
- **Nguyên nhân:** `ExhibitDetailPage.module.css` dòng 158 tính từ `1rem`, trong khi chữ thường là `1.25rem` (dòng 144).
- **Sửa:** `font-size: calc(1.25rem * var(--reading-scale))`. Phần `.credits .body` vốn là 15px, cần xem riêng.
- Test Playwright `visitor-reading` bắt được lỗi này, nhưng CI không chạy nó.

### BUG-03 – Dữ liệu quá lớn trả 500 thay vì 413 (Thấp)

- **Tái hiện:** gửi JSON trên 100KB tới `/auth/login`, hoặc trên 1MB khi lưu bài viết.
- **Ảnh hưởng:** biên tập viên thấy "Lỗi hệ thống" thay vì "nội dung quá lớn". Người chưa đăng nhập cũng tạo được log lỗi 500 giả.
- **Nguyên nhân:** `all-exceptions.filter.ts` chỉ nhận `HttpException`, bỏ qua mã `status` của lỗi từ body-parser.
- **Sửa:** tôn trọng `status` 4xx có sẵn trên lỗi.

### BUG-07 – Đôi khi không về đầu trang (Thấp)

- Trang vừa cuộn xong mà bấm ngay link chân trang thì trang mới có lúc mở ở cuối: 8/16 lần khi bấm bằng script ngay sau khi cuộn.
- Mô phỏng chuột, con lăn và bàn phím như người thật: 0/72 lần. Khách thật có lẽ hiếm gặp.
- Tắt cuộn mượt thì lỗi biến mất, nên nguyên nhân nằm ở thư viện Lenis (`useSmoothScroll.ts`). Nhiều khả năng Lenis chưa kịp cập nhật vị trí nên bỏ qua lệnh về 0.

## 5. Playwright (E2E)

Đã chạy 354 test nhóm CMS và trang khách: 310 đạt, 38 trượt, 6 bỏ qua. Sau khi chạy lại nhóm trượt, còn **24 test trượt** ổn định.

- 2 test trượt vì lỗi thật: BUG-06 và BUG-07.
- Một số test đã cũ so với giao diện. Ví dụ menu nay có 4 mục (thêm "Bài viết") nhưng test vẫn đòi 3.
- Phần còn lại chưa phân loại từng test, nên có thể còn che lỗi thật.

**CI bỏ sót 41/110 file spec**, trong đó có toàn bộ nhóm `collection*`, `exhibit-detail*`, `home*`, `visitor-*`, `public-foundation`. Vì vậy CI vẫn xanh khi các test này hỏng.

## 6. Ghi nhận khác

- **Test chập chờn có sẵn:** `trash-restore.integration.spec.ts` và một test chỉ mục AI đôi khi trượt khi chạy song song. Không do test mới: bỏ test mới vẫn trượt 2/3 lần, chạy tuần tự thì đạt hết.
- `/admin/stats/*` mở cho mọi tài khoản đã đăng nhập, kể cả không có quyền (số liệu tổng, tên phòng).
- Ba route GET công khai của bài viết không có giới hạn tần suất như các route GET khác.
- Gửi báo cáo cho hiện vật đang ẩn vẫn được nhận (201).
- Phòng 3D ở khung 1280×800: bản đồ nhỏ che nửa dưới cần điều khiển di chuyển.
- Tìm kiếm không hỗ trợ gõ không dấu ("trong qa" không ra "Trống…").
- Hai gói JS trên 500 kB: trình soạn bài viết (535 kB) và bộ đọc mô hình 3D (880 kB).

## 7. Chưa kiểm thử

- Đăng nhập và ghi dữ liệu trên web thật, vì dùng DB chung.
- Nhóm Playwright phòng 3D/hành trình (`museum-`, `tour-`, `guided-`) không chạy lại ở máy này. CI đã xanh trên đúng commit `e0995a08`.
- Gửi email thật, trợ lý AI thật, lưu file lên Supabase: bản sao không cấu hình các dịch vụ này.
- Ứng dụng mobile, Firefox/Safari, thiết bị thật, tải lớn.

## Câu hỏi cần chốt

1. BUG-05: cho phép cấp lại token trong thời gian ân hạn, hay giữ như hiện tại để an toàn hơn?
2. `/admin/stats/*` có chủ ý mở cho mọi tài khoản CMS không?
3. Có nhận báo cáo cho hiện vật đã ẩn không?
4. Có đưa 41 file spec còn lại vào CI không? Nếu có thì cần sửa hoặc bỏ các test cũ trước.
