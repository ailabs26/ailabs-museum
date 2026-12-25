# Audit trợ năng Mobile Visitor (#282)

Tiếp nối [PR #295](https://github.com/ailabs26/ailabs-museum/pull/295), đợt rà soát này dùng `dev@314a4b79` làm mốc. Các ca Jest kiểm tra thuộc tính và hành động của giao diện. `PENDING_DEVICE` đánh dấu phần cần nghe và thao tác trực tiếp trên bản cài [#268](https://github.com/ailabs26/ailabs-museum/issues/268). Chưa có kết quả VoiceOver hoặc TalkBack cho đợt này.

## Kiểm tra lại theo WCAG 2.2 AA

| Tiêu chí | Cách tái hiện và kết quả cục bộ | Kiểm tra còn thiếu trên thiết bị |
| --- | --- | --- |
| 1.4.4, 4.1.2 · Cỡ chữ, tên và trạng thái | Mở Catalogue dạng lưới với một tên dài và hiện vật đã lưu. [Test danh sách](../../mobile/src/features/catalogue/ExhibitCatalogueList.test.tsx) xác nhận hai cột ở 1× và 1,3×, một cột và bỏ giới hạn dòng tên ở 2×. Tên đầy đủ và trạng thái đã lưu có ở cả ba mức. | Kiểm tra kích thước hiển thị, cắt chữ và thứ tự focus trên từng OS. |
| 2.4.3, 2.5.7 · Thứ tự focus và thao tác kéo | Trong phòng 3D, joystick từng có nhãn nhưng chỉ nhận kéo. Đã bỏ điểm focus này. [Test điều hướng](../../mobile/src/features/scene3d/TouchNavigationHud.test.tsx) xác nhận bảy nút có tên riêng và gửi đúng lệnh nâng, hạ, quay trái, tiến, lùi, quay phải và đặt lại. | Duyệt từng nút bằng vuốt, kích hoạt bằng chạm hai lần, kiểm tra camera và đường ra khỏi phòng. |
| 4.1.3 · Thông báo trạng thái | Làm lỗi toàn bộ GLB hoặc lỗi renderer. [Test phòng](../../mobile/src/features/scene3d/GalleryRoomView.test.tsx) xác nhận vai trò alert trên nội dung lỗi. Nút chuyển 2D nằm ngoài nội dung được đọc và mở đúng danh sách. | Nghe thông báo một lần, xác nhận nút chuyển 2D nhận focus độc lập và Back về đúng màn. |

Các ca trên được kiểm tra trong nhóm 21 bộ Jest, 191 test đạt, kèm typecheck và lint. Chưa chấm đạt WCAG cho toàn ứng dụng. TV5 ghi riêng kết quả TalkBack và VoiceOver vào [ma trận thiết bị](mobile-native-device-matrix.md) theo SHA bản cài, kèm clip và mã lỗi nếu có.

## Kết quả theo luồng

| Luồng | Bằng chứng source | Bước kiểm tra trên thiết bị |
| --- | --- | --- |
| Home và bốn tab | Tab có nhãn bản địa hóa và chiều cao mục tối thiểu 48dp. Nhãn một dòng có thể co đến 70%. [Tabs](../../mobile/app/%28tabs%29/_layout.tsx) | `PENDING_DEVICE` — nghe từng tên, vai trò và trạng thái được chọn. Tăng font lên 200% với FR, kiểm tra nhãn còn đọc được. |
| Rooms và Catalogue | Nút mở Catalogue và 3D đưa tên phòng vào nhãn. Thẻ hiện vật dùng tên làm nhãn và có hint mở chi tiết. Tiêu đề thẻ bỏ giới hạn hai dòng khi font scale >1.3. [RoomCard](../../mobile/src/features/catalogue/RoomCard.tsx) · [ExhibitCatalogueCard](../../mobile/src/features/catalogue/ExhibitCatalogueCard.tsx) | `PENDING_DEVICE` — thứ tự tiêu đề phòng → hành động → phòng kế tiếp. Mở một thẻ rồi quay lại, xác nhận focus trở về đúng mục. |
| Detail và ảnh phóng to | Ảnh mở modal qua `imagebutton`, có tên và hint. Modal có nút zoom/đóng, action điều chỉnh và `onRequestClose`. Animation tắt khi bật giảm chuyển động. [ExhibitDetailMedia](../../mobile/src/features/catalogue/ExhibitDetailMedia.tsx) · [ImageViewerModal](../../mobile/src/features/catalogue/ImageViewerModal.tsx) | `PENDING_DEVICE` — focus vào modal khi mở, vuốt hết các nút để kiểm tra nền không nhận focus. Đóng modal bằng nút và Back, kiểm tra focus trả về ảnh. |
| Audio | Play/Pause, tua và tiến độ có tên. Thanh tiến độ có giá trị hiện tại. Radio bản thu dùng `checked` như nhóm ngôn ngữ ở Settings. Jest xác nhận bản cũ bỏ chọn khi đổi track. [AudioGuidePlayer](../../mobile/src/features/catalogue/AudioGuidePlayer.tsx) | `PENDING_DEVICE` — nghe hai ngôn ngữ và xác nhận bản thu hiện tại được thông báo. Kiểm tra tiến độ, transcript, mất mạng và quay lại Detail. |
| Search | Ô nhập có tên, bộ lọc có trạng thái mở/chọn, kết quả có tên hiện vật và phòng, số lượng kết quả dùng live region. Mục lọc và ô nhập tối thiểu 48dp theo chiều cao. [SearchScreen](../../mobile/src/features/search/SearchScreen.tsx) · [SearchRoomFilter](../../mobile/src/features/search/SearchRoomFilter.tsx) | `PENDING_DEVICE` — mở/đóng bộ lọc, nghe lựa chọn và thông báo, dùng Back từ kết quả, kiểm tra tab bar sau khi ẩn bàn phím. |
| Settings | Nhóm lựa chọn ngôn ngữ dùng `radio` và `checked`. Lỗi bộ nhớ được gán `alert`. [LanguageSettings](../../mobile/src/features/settings/LanguageSettings.tsx) · [StorageSettings](../../mobile/src/features/settings/StorageSettings.tsx) | `PENDING_DEVICE` — đổi ngôn ngữ, theme, mở/hủy xác nhận xóa cache, kiểm tra focus và nhãn phân biệt từng phòng. Nghe thông báo nếu xóa thất bại. |
| 2D fallback và phản hồi lỗi | Lỗi GL và GLB giờ đặt alert trên nội dung lỗi. Hai nút thử lại và chuyển 2D là phần tử riêng. Jest xác nhận alert và cả hai hành động khi loader/renderer lỗi. [Scene3DErrorBoundary](../../mobile/src/features/scene3d/Scene3DErrorBoundary.tsx) · [GlbArtifactView](../../mobile/src/features/scene3d/GlbArtifactView.tsx) | `PENDING_DEVICE` — gây lỗi GLB hoặc renderer, xác nhận nghe đúng lỗi và từng hành động. Chuyển sang 2D rồi kiểm tra focus, trạng thái loading/offline và Back. |
| Hotspot và guided tour | Danh sách 2D có trạng thái chọn; HotspotStoryPanel dùng live region trên Android và gửi thông báo tiến độ qua API trợ năng trên iOS. Guided tour có nút trước/sau, tạm dừng, thoát và trạng thái disabled. [GalleryRoomView](../../mobile/src/features/scene3d/GalleryRoomView.tsx) · [HotspotStoryPanel](../../mobile/src/features/scene3d/HotspotStoryPanel.tsx) · [GuidedTourBar](../../mobile/src/features/tour/GuidedTourBar.tsx) | `PENDING_DEVICE` — mở hotspot từ danh sách, đọc tiến độ, chuyển qua hai hotspot, đóng story, thử tour với giảm chuyển động. Kiểm tra thông báo tiến độ có đọc trùng và các nút có còn tiếp cận được ở font lớn. |

## Độ tương phản và kích thước vùng chạm

Đo tỷ lệ tương phản từ cặp màu trong source theo [WCAG 2.2 SC 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum). Các cặp chữ thường dưới đây dùng ngưỡng 4.5:1.

| Mẫu | Light | Dark | Kết quả |
| --- | ---: | ---: | --- |
| Chữ trên CTA primary dùng chung | 5.47:1 | 3.74:1 → 5.26:1 | Đã sửa, có test ngưỡng cho hai theme. |
| Chữ hero của Catalogue | 13.58:1 | 13.58:1 | Đạt với cặp token đã kiểm tra. |
| Chữ phụ và nhãn tab chưa chọn trên nền giấy | 6.75:1 | 8.97:1 | Đạt với cặp token đã kiểm tra. |
| Chữ CTA Catalogue | 10.23:1 | 10.72:1 | Đạt với cặp token đã kiểm tra. |
| Chữ lỗi Catalogue trên nền giấy | 6.42:1 | 9.04:1 | Đạt với cặp token đã kiểm tra. |

Ảnh Home trên iOS 18.5 cho thấy giờ và biểu tượng status bar màu trắng trên nền sáng. Root layout giờ dùng `style="auto"` của Expo để dùng nội dung tối trong theme sáng và nội dung sáng trong theme tối. Xác nhận lại ở cả hai theme trên máy thật. [Ảnh trong artifact Maestro](https://github.com/ailabs26/ailabs-museum/actions/runs/48834262946/job/150156607801)

Vùng chạm của `Button` dùng chung có `minHeight: 48` và `minWidth: 64`. Trong `GalleryRoomView`, nút **Đến gần** và nút đổi chế độ đều dùng `pillBtn` có chiều cao tối thiểu 48dp. `TouchNavigationHud` khai báo 44×44dp cho nút điều hướng. Khi retest, đo kích thước thực tế và khoảng cách khi text wrap. Đối chiếu [WCAG 2.2 SC 2.5.8](https://www.w3.org/TR/WCAG22/#target-size-minimum) cùng mức 48dp dùng chung của app. Chuyển kết quả 3D/HUD cho TV4 và kết quả tab cho TV1 sau khi có phép đo native.

## Cách nghiệm thu VoiceOver và TalkBack

1. Ghi thiết bị, phiên bản OS, build ID và SHA. Chọn bộ dữ liệu có phòng với ít nhất hai hiện vật, ảnh/alt text, hai bản thu, hotspot và tour. Chuẩn bị tình huống 404, lỗi tải model và offline có cache lẫn chưa cache.
2. Chạy bảng trên bằng VoiceOver và TalkBack. Điều hướng bằng thao tác vuốt sang phần tử tiếp theo và kích hoạt qua screen reader. Ghi thứ tự focus, nội dung đọc, trạng thái chọn và đích focus sau Back. Đặc biệt kiểm tra các nhãn lặp giữa các thẻ và modal.
3. Chạy lại với font scale 1, 1.3 và 2 ở chế độ sáng/tối. Kiểm tra cắt chữ, cuộn dọc và các nút sau khi wrap. Bật giảm chuyển động khi thử zoom ảnh, fallback và guided tour. Đối chiếu [Resize Text](https://www.w3.org/TR/WCAG22/#resize-text), [Focus Order](https://www.w3.org/TR/WCAG22/#focus-order), [Name, Role, Value](https://www.w3.org/TR/WCAG22/#name-role-value) và [Status Messages](https://www.w3.org/TR/WCAG22/#status-messages).
4. Ghi `PASS`, `FAIL` hoặc `BLOCKED` cho từng luồng, kèm clip/ảnh, bước tái hiện, owner và SHA retest. Giữ #282 mở tới khi đủ kết quả native và đã retest các lỗi tìm được.
