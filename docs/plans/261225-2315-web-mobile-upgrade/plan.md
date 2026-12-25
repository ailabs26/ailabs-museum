# Kế hoạch nâng cấp web và mobile sau đợt phát hành #411

- **Ngày lập:** 25/12/2026, từ `dev` tại `ee6b91b0`
- **Trạng thái:** đã duyệt, đang làm
- **Mục tiêu:** sửa lỗi đã biết, hoàn thiện 3D trên mobile, giảm nợ kỹ thuật; ít nhất 200 commit có nội dung thật

## Nguyên tắc

- Mỗi commit là một thay đổi có ích, tự build và test được. Không tách vụn hay thêm commit rỗng để đủ số.
- Số commit từng đợt dưới đây là ước lượng. Thiếu so với 200 thì bổ sung việc thật ở Đợt 7.
- Mỗi PR khoảng 8–15 commit, chỉ thuộc một nhóm file, tách từ `dev` mới nhất.
- Merge PR trước rồi mới mở PR sau nếu hai PR đụng cùng file. Dùng "Create a merge commit" để giữ commit.
- Sửa lỗi: viết test đỏ trước, rồi sửa.

## Căn cứ

- 5 góp ý mobile của dinhtienn ở #411 vẫn còn trong code.
- Ảnh smoke Android của #417 (màn hình 320 × 640): thanh trên và bảng dưới che gần hết khung 3D; nút điều hướng nằm đè dưới thanh trên.
- `ExhibitsPage.tsx` dài 1.853 dòng; `GalleryRoomView.tsx` 902 dòng.
- 87 file trong `mobile/src` và 43 file trong `front-end/src/components/museum` không có file test cùng tên. Một số có thể đã được test qua file khác, cần xem lại trước khi viết thêm.
- 12 issue mobile đang mở, phần lớn cần điện thoại thật hoặc tài khoản EAS.

## Các đợt

| Đợt | Nội dung | PR | Commit (ước lượng) |
|---|---|---|---|
| 0 | Chế độ VR cho mobile | 1 | 20 |
| 1 | Sửa 5 lỗi mobile của #411 | 2 | 15 |
| 2 | Giao diện phòng 3D trên màn hình nhỏ | 2 | 25 |
| 3 | Độ ổn định và tốc độ 3D mobile | 3 | 30 |
| 4 | Tách `ExhibitsPage` và các trang CMS lớn | 4 | 45 |
| 5 | Test cho phần web chưa phủ | 4 | 40 |
| 6 | Trợ năng, trạng thái lỗi và mất mạng trên web, mobile | 3 | 30 |
| 7 | Test mobile, tài liệu, dọn code | 2 | 20 |
| | **Tổng** | **21** | **225** |

### Đợt 0: Chế độ VR cho mobile

- Kính lắp điện thoại: chia hai mắt, bù méo thấu kính, hướng nhìn theo cảm biến.
- Nhìn hiện vật 1,5 giây để xem, nhìn sàn 2 giây để đi tới; chạm màn hình để chọn ngay.
- Không có cảm biến hoặc kính thì kéo ngón tay để nhìn quanh (mô phỏng).
- Cờ `vr` bật ở development và staging, tắt ở production tới khi thử trên kính thật.
- Ngưỡng bundle nâng từ 4 MiB lên 4 MiB + 64 KiB: trước khi có VR, bundle chỉ còn dư vài KB.

**Xong khi:** test tự động và ảnh dựng hai mắt đạt; còn lại chờ thử trên điện thoại và kính thật.

### Đợt 1: Sửa 5 lỗi mobile

1. `persistedStore.ts`: lỗi đọc không được coi là kho rỗng; không ghi đè, cho đọc lại.
2. `NoteEditor.tsx`: cập nhật ô nhập theo kho khi không có nội dung chờ lưu.
3. `CompareScreen.tsx`: báo mất mạng riêng, có nút thử lại, không hiện hai thông báo cùng lúc.
4. `BottomSheet.tsx`: co theo vùng còn lại khi mở bàn phím.
5. Trang chủ và `ExhibitDetailView.tsx`: ô nhập không bị bàn phím iOS che.

**Xong khi:** mỗi lỗi có test đỏ trước, xanh sau; hai lỗi bàn phím được thử trên máy iOS và Android.

### Đợt 2: Phòng 3D trên màn hình nhỏ

- Thu gọn thanh trên thành một hàng; bảng hiện vật mặc định thu nhỏ và kéo lên được.
- Nút điều hướng không bị che; dịch nốt nhãn tour còn tiếng Anh khi app dùng tiếng Việt, nếu đúng là thiếu bản dịch.
- Tách `GalleryRoomView.tsx` thành phần thanh trên, bảng dưới và khung cảnh.

**Xong khi:** ở 320 × 640, khung 3D thấy được ít nhất nửa màn hình khi chưa mở bảng; smoke Android đạt.

### Đợt 3: Độ ổn định và tốc độ 3D mobile

- Đo thời gian tải từng bước (tải, giải nén Draco, dựng hình). #416 ghi khoảng 100 giây để tải đủ phòng Công nghệ trên LDPlayer.
- Hiện tiến độ từng hiện vật, ưu tiên hiện vật gần camera, cho thử lại từng mô hình lỗi.
- Ghi loại lỗi GLB vào log để lần sau biết ngay nguyên nhân.
- Kiểm tra đổi mức chất lượng khi đang ở trong phòng.
- Giữ bundle dưới ngưỡng mới (4 MiB + 64 KiB). Liên quan #279, #280.

### Đợt 4: Tách các trang CMS lớn

- `ExhibitsPage` tách thành danh sách, form, nhập/xuất và điểm tương tác; sau đó `RoomsPage`, `MediaPage`, `AiAssistantPage`.
- Không đổi hành vi: viết test khóa hành vi hiện tại trước khi tách.

### Đợt 5: Test web

- Ưu tiên `core/auth`, `core/api`, `services`, `hooks`, rồi tới `components/museum`.
- Đưa `public-foundation.spec.ts` và `public-language.spec.ts` về xanh và vào CI. Mô tả #411 ghi hai file này đang lỗi.

### Đợt 6: Trợ năng và trạng thái lỗi

- Rà nhãn, thứ tự focus, vùng chạm, giảm chuyển động. Liên quan #282.
- Thống nhất trạng thái đang tải, rỗng, lỗi và mất mạng.

### Đợt 7: Hoàn thiện

- Test cho các file mobile thật sự chưa được phủ; cập nhật tài liệu và changelog.

## Tránh conflict

- Đợt 0 đến 3 cùng thuộc mobile nên làm lần lượt. Đợt 0, 2 và 3 cùng đụng `GalleryRoomView.tsx`.
- Đợt 4 (CMS) có thể chạy song song với Đợt 1–3 vì khác thư mục.
- Đợt 5 chỉ viết test cho CMS sau khi Đợt 4 xong.
- HIspcvn và ntrThanh đang nhận các issue 3D mobile; cần báo trước khi bắt đầu Đợt 2.

## Không nằm trong kế hoạch

- #268, #270, #271, #272, #277, #278, #281, #284: cần thiết bị thật, tài khoản EAS/store hoặc quyết định nâng SDK.
- Quy tắc dùng lại refresh token trong 10 giây: chờ nhóm quyết.

## Câu hỏi còn mở

1. Ai có điện thoại Android và iPhone để nghiệm thu Đợt 1–3?
2. Nhóm có chấp nhận quy tắc refresh token 10 giây không?
