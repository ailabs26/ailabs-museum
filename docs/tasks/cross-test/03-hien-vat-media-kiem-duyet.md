# Hiện vật, media, kiểm duyệt, báo cáo, mobile cơ bản

Đọc [README](README.md) trước. Mở sẵn 3 profile trình duyệt: Editor, Moderator, và Khách (không đăng nhập).

## A. Media (Editor → Media)

### TI-01 Upload hợp lệ

1. Upload `that.jpg`, `that.glb`, một MP3, `phu-de.vtt`; thử cả kéo thả lẫn chọn file.
2. Bấm xem trước từng file.
3. **Sửa thông tin**: chỉ điền Nguồn, lưu; rồi điền đủ Nguồn, Tác giả, Giấy phép.

**Phải thấy:** có tiến độ; ảnh hiện, model xoay được, audio phát được; quyền sử dụng ghi **Thiếu** cho tới khi đủ cả 3 mục.

### TI-02 File xấu

| File | Phải thấy |
| --- | --- |
| `anh-qua-nang.jpg` | Từ chối vì quá 2 MB |
| `model-qua-nang.glb` | Từ chối vì quá 10 MB |
| `html-gia-anh.png` | Từ chối, không lưu |
| `model-hong.glb` | Từ chối vì file hỏng |
| `phu-de-hong.vtt` | Từ chối vì sai định dạng |
| `rong.jpg` | Từ chối vì file rỗng |

Với mỗi file kiểm tra thêm: thông báo nói rõ lý do; Network là 4xx, không phải 5xx; tải lại trang thì file **không** nằm trong thư viện. Nếu giao diện chặn trước khi gửi thì ghi "FE chặn", rồi thử qua API để chắc máy chủ cũng chặn:

```bash
curl -i "$API/admin/media/upload" -H "Authorization: Bearer $TOKEN" -F "file=@html-gia-anh.png"
```

### TI-03 Mất mạng khi upload

1. Chọn **Slow 4G**, upload `that.glb`, khi đang chạy thì chuyển Offline. Tắt Offline, upload lại.
2. Bấm upload cùng một file hai lần thật nhanh.

**Phải thấy:** báo lỗi, không treo tiến độ mãi; upload lại được; không có bản ghi hỏng.

### TI-04 Xóa media đang dùng (làm sau TI-09)

1. Xóa ảnh đang gắn ở hiện vật đã xuất bản. Xóa một media không dùng ở đâu.
2. Vào thùng rác, khôi phục media vừa xóa, xem trước lại.

**Phải thấy:** media đang dùng không xóa được và nói rõ lý do, trang khách không mất ảnh; media khôi phục vẫn mở được.

## B. Hiện vật (Editor → Hiện vật)

### TI-05 Tạo và tự lưu

1. **Thêm hiện vật**: để trống tên, bấm Lưu. Rồi chọn phòng, nhập tên `QA-TI-Trống 1`, đặt Scale X = 0, Lưu; sửa về 1, chọn bục trống, Lưu.
2. Mở sửa, đổi mô tả, **không bấm Lưu**, đợi dòng "Đã lưu nháp lúc…", tải lại trang rồi mở lại.
3. Đổi mô tả khi đang Offline, chờ báo tự lưu thất bại, tắt Offline.

**Phải thấy:** hai lỗi đầu báo ngay tại ô nhập; nội dung tự lưu còn nguyên; có mạng lại thì lưu tiếp, không mất chữ.

### TI-06 Hai người sửa cùng lúc (quan trọng)

1. Mở cùng một hiện vật nháp ở profile Editor và Admin.
2. Editor đổi mô tả thành `AAA`, chờ lưu. Sau đó Admin đổi thành `BBB`, chờ lưu.
3. Admin bấm **Tải bản mới nhất**.

**Phải thấy:** Admin nhận báo "Có bản mới hơn trên máy chủ", bản `AAA` **không** bị ghi đè âm thầm; tải bản mới thì thấy `AAA`.

### TI-07 Bục, hotspot, thứ tự

1. Tạo hiện vật thứ hai, xem lưới 5 bục của phòng.
2. Thêm 3 hotspot, đặt vị trí bằng **Chọn trên mô hình**, đổi thứ tự, xóa cái giữa, lưu, mở lại.
3. Đổi thứ tự hiện vật của phòng, xem tour bên khách.

**Phải thấy:** bục đã có hiện vật ghi rõ; hotspot giữ đúng vị trí, nội dung, thứ tự; tour chạy theo thứ tự mới.

### TI-08 Cổng kiểm tra trước khi gửi duyệt

Dùng `QA-TI-Trống 1`, gắn ảnh và audio tiếng Việt. Chuẩn bị đủ mọi thứ rồi **bỏ từng mục một**, bấm **Gửi kiểm duyệt**, sau đó điền lại:

| Bỏ mục | Phải thấy |
| --- | --- |
| Tên tiếng Anh | Báo tên tiếng Anh bắt buộc |
| Mô tả tiếng Anh | Báo mô tả tiếng Anh bắt buộc |
| Alt text vi hoặc en | Báo ảnh bắt buộc có alt text |
| Giấy phép của ảnh | Báo thiếu quyền sử dụng: license |
| Transcript tiếng Việt | Báo audio bắt buộc có transcript |
| Phụ đề tiếng Việt | Báo audio bắt buộc có phụ đề WebVTT |
| Gỡ audio nhưng giữ phụ đề | Báo phụ đề chỉ dùng khi có audio |

Bỏ **cùng lúc 3 mục**: phải liệt kê đủ cả 3 lỗi. Sau mỗi lần bị chặn, trạng thái vẫn là Bản nháp.

### TI-09 Duyệt, từ chối, sửa bản đã xuất bản

1. Điền đủ, gửi duyệt. Editor thử mở sửa lại ngay.
2. Moderator → **Kiểm duyệt**: xem chi tiết, **Từ chối** để trống lý do, rồi nhập lý do.
3. Editor xem chuông thông báo, sửa, gửi lại. Moderator xem **So sánh cũ/mới**, xuất bản.
4. Khách tải lại phòng, tìm hiện vật.
5. Editor đổi tên hiện vật vừa xuất bản, lưu nháp. Khách tải lại.
6. Moderator duyệt bản mới, xem lại so sánh và trang khách.

**Phải thấy:** đang chờ duyệt thì không sửa được; từ chối phải có lý do; Editor nhận thông báo; so sánh chỉ ra đúng trường đã đổi; ở bước 5 khách **vẫn thấy tên cũ**, chỉ đổi sau bước 6.

### TI-10 Duyệt trùng và trùng bục

1. Mở cùng một bản chờ duyệt ở Moderator và Admin. Cả hai bấm Xuất bản gần như cùng lúc.
2. Tạo hiện vật khác, chọn **đúng bục** của hiện vật đã xuất bản, gửi duyệt và xuất bản.

**Phải thấy:** một người thành công, người kia nhận thông báo xung đột (409), không tạo bản trùng; bước 2 bị chặn vì bục đã có hiện vật công khai.

### TI-11 Ẩn, hiện, xóa

1. Moderator **Tạm ẩn** hiện vật. Khách mở lại **link cũ**, tìm kiếm, vào phòng 3D, mở `/e/<id>`.
2. Bỏ ẩn, kiểm tra lại.
3. Editor thử xóa: hiện vật đã xuất bản, hiện vật đang chờ duyệt, bản nháp chưa từng duyệt. Khôi phục bản nháp từ thùng rác.

**Phải thấy:** khi ẩn thì cả 4 nơi đều không còn; bỏ ẩn hiện lại đúng bản cũ; hai loại đầu không xóa được và có lý do; bản nháp xóa và khôi phục được.

### TI-12 Nhập và xuất

1. **Xuất** CSV, mở bằng Excel, xem tiếng Việt có lỗi font không.
2. Giữ 3 dòng: dòng 1 đúng, dòng 2 xóa tên tiếng Việt, dòng 3 đổi `roomSlug` thành `khong-co`. Chọn **Kiểm tra**, rồi **Nhập**.
3. Nhập file 501 dòng; file `.txt` đổi đuôi `.csv`.

**Phải thấy:** bước Kiểm tra chỉ rõ dòng 2, 3 lỗi và **chưa tạo gì**; Nhập chỉ tạo dòng 1 ở dạng **bản nháp mới**, không đè hiện vật cũ; quá 500 dòng bị từ chối.

## C. Báo cáo nội dung

### TI-13 Gửi và xử lý

1. Khách mở hiện vật → **Báo nội dung**: không chọn danh mục; nội dung chỉ toàn dấu cách; nội dung có `<b>thử</b>`; rồi gửi bản hợp lệ.
2. Moderator → **Báo cáo vi phạm**: tiếp nhận, giao cho Admin, Admin xử lý xong với kết luận.
3. Gửi báo cáo thứ hai, lần này bác bỏ. Mở lại báo cáo đã đóng.
4. Làm cuối: gửi 6 báo cáo trong 1 phút.

**Phải thấy:** nhập sai bị chặn, HTML hiện thành chữ; người được giao nhận thông báo; báo cáo đã đóng không xử lý lại được; báo cáo thứ 6 bị chặn (429), giao diện báo dễ hiểu và **không mất chữ đã gõ**.

## D. Mobile cơ bản

Trong `mobile/`: `npm ci`, chép `.env.example` thành `.env`, đặt `EXPO_PUBLIC_API_URL=http://<IP laptop>:3001/api`, làm theo `mobile/README.md` để cài dev build. App dùng thư viện native nên không giả định Expo Go chạy được. Ghi tên máy và phiên bản hệ điều hành.

### TI-14 Đi hết các tab

1. Vào Trang chủ, Phòng, Tìm kiếm, Đã lưu, Cài đặt. Kéo xuống để làm mới.
2. Phòng → hiện vật → chi tiết → bấm Back của máy từng bước.
3. Tìm có dấu, không dấu, `zzzz`; mở kết quả rồi Back.

**Phải thấy:** nội dung giống web; Back về đúng màn trước và giữ từ khóa; không văng app; không thoát app khi còn màn phía sau.

### TI-15 Cài đặt và cỡ chữ

1. Đổi ngôn ngữ, giao diện Sáng/Tối, Giảm chuyển động. Tắt hẳn app, mở lại.
2. Đặt cỡ chữ hệ thống lớn nhất, đi lại các tab.
3. Xóa từng loại bộ nhớ đệm, rồi mở lại hiện vật.

**Phải thấy:** cài đặt được giữ; chữ to không che nút; xóa xong app vẫn chạy, hiện vật **đã lưu** không mất.

### TI-16 Báo cáo, mất mạng, chạy nền

1. Gửi báo cáo từ app, kiểm tra ở CMS.
2. Bật chế độ máy bay, mở màn chưa từng xem, tắt đi, thử lại.
3. Đưa app xuống nền 5 phút rồi mở lại.

**Phải thấy:** CMS nhận đúng hiện vật; mất mạng có thông báo và thử lại được; mở lại đúng màn đang xem.

## Kết quả

**Script** mở đoạn mã chạy ca đó, **Tự động** là kết quả lần chạy 24/12/2026 ([báo cáo](../../plans/reports/qa-261224-1605-cross-test-web-report.md)). **KQ** để người test tay điền.

| Mã | Script | Tự động | KQ | Ghi chú / issue |
| --- | --- | --- | --- | --- |
| TI-01 | [ti-media](../../../tools/cross-test/cases/ti-media.cjs) | PASS | | |
| TI-02 | [ti-media](../../../tools/cross-test/cases/ti-media.cjs) | PASS | | |
| TI-03 | [ti-media](../../../tools/cross-test/cases/ti-media.cjs) | PASS | | |
| TI-04 | [ti-media](../../../tools/cross-test/cases/ti-media.cjs) | PASS | | |
| TI-05 | [ti-edit](../../../tools/cross-test/cases/ti-edit.cjs) | **FAIL** | | |
| TI-06 | [ti-edit](../../../tools/cross-test/cases/ti-edit.cjs) | PASS | | |
| TI-07 | [ti-edit](../../../tools/cross-test/cases/ti-edit.cjs) | PASS | | |
| TI-08 | [ti-review](../../../tools/cross-test/cases/ti-review.cjs) | PASS | | |
| TI-09 | [ti-review](../../../tools/cross-test/cases/ti-review.cjs) | PASS | | |
| TI-10 | [ti-review](../../../tools/cross-test/cases/ti-review.cjs) | PASS | | |
| TI-11 | [ti-lifecycle](../../../tools/cross-test/cases/ti-lifecycle.cjs) | PASS | | |
| TI-12 | [ti-lifecycle](../../../tools/cross-test/cases/ti-lifecycle.cjs) | **FAIL** | | |
| TI-13 | [ti-lifecycle](../../../tools/cross-test/cases/ti-lifecycle.cjs), [limits](../../../tools/cross-test/cases/limits.cjs) | **FAIL** | | |
| TI-14 | Chưa có | Cần điện thoại thật | | |
| TI-15 | Chưa có | Cần điện thoại thật | | |
| TI-16 | Chưa có | Cần điện thoại thật | | |
