# Phòng 3D web, bài viết, bình luận, bản tin

Đọc [README](README.md) trước. Cần ít nhất một phòng có 3 hiện vật đã xuất bản, trong đó một hiện vật có GLB, hotspot và audio.

## A. Phòng 3D

Mở `http://localhost:5173/tour`, vào một phòng, **bấm chuột vào khung 3D trước** vì phím chỉ có tác dụng khi khung 3D đang được chọn.

### TH-01 Di chuyển và va chạm

1. Giữ `W` đi thẳng vào tường 5 giây.
2. Vẫn giữ `W`, thêm `A` rồi `D` để trượt dọc tường.
3. Đi thẳng vào một bục, rồi đi chéo vào góc bục.
4. Giữ `W`, thêm `Shift`.
5. Giữ `W`, chuyển sang tab khác bằng `Ctrl+Tab`, thả phím, quay lại.

**Phải thấy:** không xuyên tường hay bục; không rung giật ở góc; `Shift` đi nhanh hơn; quay lại tab thì camera **đứng yên**, không tự trôi.

### TH-02 Nhìn và zoom

1. Giữ chuột kéo ngang đủ một vòng, rồi kéo lên và xuống hết cỡ.
2. Bấm bốn phím mũi tên, `+`, `-`, `Home`.
3. Vừa giữ `W` vừa kéo chuột.

**Phải thấy:** không bị lật ngược khi nhìn lên/xuống hết cỡ; `+` tiến, `-` lùi và không xuyên vật; `Home` về góc ban đầu; kéo chuột không làm ngắt bước đi.

### TH-03 Độ cao ở chỗ sàn trống

1. Bấm `Home`. Bấm `PageUp` 3 lần, `PageDown` 3 lần.
2. Bấm `PageUp` 30 lần, rồi `PageDown` 30 lần.
3. Giữ `E`, rồi `Space`, rồi `Q`.
4. Lên cao, mở nút **Thêm điều khiển → Về tầm mắt**.

**Phải thấy:** mỗi lần bấm đổi độ cao một nấc đều nhau; không xuyên trần hay sàn; "Về tầm mắt" đưa về độ cao như lúc mới vào.

### TH-04 Bay qua vật treo và kiến trúc

1. Bay lên gần trần, đi hết một vòng sát tường và dọc các vòm.
2. Bay vào hiện vật treo nếu phòng có.

**Phải thấy:** không chui vào trong tường, vòm hoặc hiện vật; không bao giờ kẹt tới mức mọi phím đều vô hiệu.

### TH-05 "Về tầm mắt" khi đang ở trên bục

1. Bấm `PageUp` khoảng 6 lần, giữ `W` cho tới khi ở ngay phía trên một bục.
2. Bấm **Về tầm mắt**, rồi bấm thêm 2 lần.

**Phải thấy:** camera về tầm mắt bình thường, hoặc có thông báo vì sao không hạ được.

### TH-06 Mở hiện vật và hotspot

1. Bấm từng hiện vật ngay trong phòng, rồi từ dải ảnh bên dưới, rồi từ **Sơ đồ phòng**.
2. Bấm `F`. Mở từng hotspot. Đóng khung bằng `Esc`.
3. Bấm nhanh liên tiếp 3 hiện vật khác nhau.
4. Đang bay tới hiện vật thì bấm `S`.

**Phải thấy:** khung chi tiết đúng hiện vật vừa bấm **cuối cùng**; hotspot chỉ đúng vị trí; bấm `S` thì camera dừng bay và trả quyền điều khiển ngay.

### TH-07 Tìm trong phòng

1. **Tìm trong phòng**, gõ tên có dấu, không dấu, một phần tên, `zzzz`.
2. Chọn kết quả → **Đi tới hiện vật**. Đang đi bấm **Dừng điều hướng**.
3. Bay lên cao rồi lặp lại bước 2.

**Phải thấy:** có dấu và không dấu cho cùng kết quả; `zzzz` báo không tìm thấy; dừng được giữa chừng; từ trên cao vẫn đi tới đúng nơi hoặc báo không có đường đi an toàn.

### TH-08 Tham quan có hướng dẫn và audio

1. **Bắt đầu tham quan có hướng dẫn**. Để tự chạy hết một vòng, ghi thứ tự hiện vật.
2. Chạy lại: **Tạm dừng** 30 giây → **Tiếp tục** → **Hiện vật tiếp theo** → **Hiện vật trước**.
3. Đang chạy thì bấm `W`. Đang chạy thì **Tiếp tục trong 2D**, sau đó quay lại 3D.
4. Phát audio, tua, đổi ngôn ngữ, chuyển hiện vật khi audio đang chạy.

**Phải thấy:** thứ tự khớp thứ tự trong CMS; tạm dừng thì không tự sang bước; sang 2D rồi về 3D vẫn đúng hiện vật; phụ đề khớp tiếng; **không bao giờ có hai audio cùng phát**.

### TH-09 Lỗi tải và mất WebGL

1. F12 → Network → bật **Offline** khi phòng đang tải model, đợi báo lỗi, tắt Offline, bấm **Thử lại**.
2. Đóng Chrome, mở lại không có WebGL: `google-chrome --disable-3d-apis --user-data-dir=/tmp/qa-chrome`, vào `/tour`.
3. Chrome bình thường, trong Console của phòng 3D chạy:

   ```js
   const c = document.querySelector('canvas');
   c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
   ```

**Phải thấy:** (1) báo lỗi có nút thử lại, thử lại thì tải được; (2) hiện "Không thể mở không gian 3D" và vẫn đọc được nội dung 2D; (3) báo đang khôi phục hoặc cho thử lại. Không trường hợp nào trắng trang.

### TH-10 Độ bền

1. F12 → **Performance monitor**, ghi JS heap và số DOM node.
2. Đổi qua lại giữa 2 phòng 10 lần, về phòng đầu, đợi 30 giây, ghi lại.
3. Đi liên tục trong phòng 10 phút.

**Phải thấy:** bộ nhớ dao động rồi ổn định, không tăng đều sau mỗi lần đổi phòng; không giật dần. Ghi cả hai con số vào kết quả.

### TH-11 Điện thoại thật

Máy và laptop chung Wi-Fi, mở `http://<IP laptop>:5173/tour`. Nếu trang mở được nhưng không có dữ liệu, kiểm tra API URL của front-end và `FRONTEND_ORIGIN` của back-end, rồi mới kết luận là lỗi.

1. Đi bằng joystick tay trái, **đồng thời** vuốt nhìn bằng tay phải.
2. Giữ nút **Nâng góc nhìn** và **Hạ góc nhìn**.
3. Mở hiện vật, xoay ngang, xoay dọc, khóa máy 20 giây rồi mở.

**Phải thấy:** hai tay dùng cùng lúc được; thả tay là dừng; khung chi tiết không che nút đóng và joystick; mở khóa vẫn dùng được. Ghi tên máy, hệ điều hành, trình duyệt.

### TH-12 Chụp ảnh và VR

1. Bấm **Chụp ảnh** ở phòng đã tải xong, mở file tải về.
2. Có kính VR: **Enter VR**, di chuyển, chọn hiện vật, **Exit VR**. Lặp lại bước vào VR khi đang ở trên cao.

**Phải thấy:** ảnh đúng góc đang nhìn, không đen; VR bắt đầu trên sàn trống; thoát VR thì điều khiển web hoạt động lại. Không có kính ghi `BLOCKED` phần 2.

## B. Bài viết (CMS → Bài viết)

### TH-13 Vòng đời bài viết

1. Editor: **Viết bài mới**, tiêu đề `QA-TH-Bai 1`, nội dung có tiêu đề phụ, danh sách, link và ảnh; chọn ảnh bìa. Đợi "Đã lưu lúc…", tải lại trang.
2. **Gửi duyệt**. Mở `/posts` bằng trình duyệt khách.
3. Moderator: mở bài, **Trả về** với góp ý `Sửa đoạn 2`.
4. Editor: xem góp ý, sửa, gửi lại. Moderator: **Xuất bản**.
5. Editor sửa tiêu đề thành `QA-TH-Bai 1 (mới)`, **chưa** gửi duyệt. Xem trang khách.
6. Gửi duyệt, moderator duyệt bản mới. Sau đó **Gỡ khỏi trang khách**.

**Phải thấy:** tải lại không mất nội dung; khách chỉ thấy bài sau bước 4; ở bước 5 khách **vẫn thấy tiêu đề cũ**; sau khi gỡ, link bài báo "Không tìm thấy bài viết". Editor không có nút **Xuất bản**.

### TH-14 Dữ liệu sai và mất mạng

| Nhập | Phải thấy |
| --- | --- |
| Tiêu đề trống, gửi duyệt | Báo bài viết cần có tiêu đề |
| Có tiêu đề, nội dung trống, gửi duyệt | Báo bài viết chưa có nội dung |
| Đường dẫn `Bài Viết!` | Báo chỉ chữ thường không dấu, số, gạch ngang |
| Đường dẫn của một bài khác | Báo đường dẫn đã được bài khác dùng |
| Bật Offline, gõ thêm 1 câu, đợi 10 giây, tắt Offline | Báo chưa lưu được, câu vừa gõ còn nguyên và lưu lại được |

### TH-15 Tương tác và bình luận

1. Khách mở bài, **Tim bài này**, tải lại trang, bỏ tim.
2. Gửi bình luận tên `Minh`, nội dung `<script>alert(1)</script> <b>đậm</b>`.
3. Mở bài bằng trình duyệt khác. Moderator vào **Bình luận**, **Duyệt**, rồi xem lại.
4. Moderator ẩn bình luận đó, xem lại; sau đó xóa.
5. Thử tên trống, tên 81 ký tự, nội dung 2.001 ký tự. Tạo chuỗi dài trong Console: `'a'.repeat(2001)`.

**Phải thấy:** tim giữ nguyên sau tải lại và không tăng thêm trên cùng trình duyệt; bình luận chỉ hiện sau khi duyệt; thẻ HTML hiện thành chữ, **không có hộp alert**; dữ liệu quá dài bị chặn hoặc cắt ở ô nhập, không ra lỗi 5xx.

## C. Bản tin (cần SMTP)

### TH-16 Đăng ký tới hủy

1. Cuối trang chủ, nhập `abc`; rồi email đúng nhưng không tích đồng ý; rồi email đúng và có tích.
2. Mở email, bấm link xác nhận. Bấm **lại link đó lần nữa**.
3. Đăng ký một email thứ hai nhưng **không** xác nhận.
4. Xuất bản một hiện vật mới, admin vào Dashboard → **Bản tin email** → gửi.
5. Bấm gửi lần nữa ngay. Mở link hủy trong email, **Hủy đăng ký**, rồi xuất bản thêm một hiện vật và gửi lại.

**Phải thấy:** hai lần nhập đầu bị chặn đúng lý do; link dùng lại báo không còn hiệu lực; chỉ email đã xác nhận nhận bản tin; lần gửi thứ hai báo không có hiện vật mới; sau khi hủy không nhận nữa; link trong email mở đúng hiện vật.

### TH-17 Chống gửi dồn dập (làm cuối)

1. Bấm đăng ký 6 lần trong một phút bằng 6 email mình sở hữu, ví dụ `ten+1@gmail.com` tới `ten+6@gmail.com`.

**Phải thấy:** lần thứ 6 báo thao tác hơi nhanh, Network trả 429. Đợi 1 phút đăng ký lại được.

## Kết quả

**Script** mở đoạn mã chạy ca đó, **Tự động** là kết quả lần chạy 24/12/2026 ([báo cáo](../../plans/reports/qa-261224-1605-cross-test-web-report.md)). **KQ** để người test tay điền.

| Mã | Script | Tự động | KQ | Ghi chú / issue |
| --- | --- | --- | --- | --- |
| TH-01 | [th-move](../../../tools/cross-test/cases/th-move.cjs) | PASS | | |
| TH-02 | [th-move](../../../tools/cross-test/cases/th-move.cjs) | PASS | | |
| TH-03 | [th-move](../../../tools/cross-test/cases/th-move.cjs) | PASS | | |
| TH-04 | Chưa có | Chưa chạy | | #364 đã sửa, chờ người báo test lại |
| TH-05 | Chưa có | Chưa chạy | | #365 đã sửa, chờ người báo test lại |
| TH-06 | [th-select](../../../tools/cross-test/cases/th-select.cjs) | **FAIL** | | |
| TH-07 | [th-select](../../../tools/cross-test/cases/th-select.cjs) | PASS | | |
| TH-08 | [th-tour](../../../tools/cross-test/cases/th-tour.cjs) | **FAIL** | | |
| TH-09 | [th-render](../../../tools/cross-test/cases/th-render.cjs) | PASS | | |
| TH-10 | Chưa có | Chưa chạy | | #366 đã sửa, chờ người báo test lại |
| TH-11 | Chưa có | Cần điện thoại thật | | |
| TH-12 | [th-render](../../../tools/cross-test/cases/th-render.cjs) | Ảnh PASS, VR BLOCKED | | |
| TH-13 | [th-posts](../../../tools/cross-test/cases/th-posts.cjs), [limits](../../../tools/cross-test/cases/limits.cjs) | PASS | | |
| TH-14 | Chưa có | Chưa chạy | | #367 đã sửa, chờ người báo test lại |
| TH-15 | [th-posts](../../../tools/cross-test/cases/th-posts.cjs) | **FAIL** | | |
| TH-16 | [th-posts](../../../tools/cross-test/cases/th-posts.cjs) | PASS (hộp thư giả) | | |
| TH-17 | [limits](../../../tools/cross-test/cases/limits.cjs) | PASS | | |
