# MOB-E7-03 — Panel kể chuyện hotspot trên mobile

Base `90d047f6a2b0bcf844d9a74387fc0c014992e45f` từ `origin/dev`. Nhánh `feat/mob-e7-03-hotspot-story-panel`. P4, TV5, 5 SP. Điều kiện nghiệm thu là duyệt được các điểm và đọc được tiến độ. [WBS](../261118-mobile-expo-visitor-app/task-breakdown.md)

## Audit phụ thuộc

| PR | Merge trên `dev` | Contract dùng trong task |
| --- | --- | --- |
| [#229](https://github.com/ailabs26/ailabs-museum/pull/229) | `23825f58` | Resolver nhận selection theo room/exhibit/hotspot. Helper tọa độ phân biệt marker mặc định và authored. |
| [#231](https://github.com/ailabs26/ailabs-museum/pull/231) | `90d047f6` | HUD phân biệt tap với gesture. Raycast hỗ trợ alpha mask GLB. `GalleryRoomView` kiểm tra selection rồi cập nhật marker, nút 2D và callbacks. |
| [#232](https://github.com/ailabs26/ailabs-museum/pull/232) | `8ed1a370` | `Card`, `Stack`, `AppText`, `Button` và theme. `Button` có min-height 48 dp và trạng thái disabled thực. |

`room/[slug].tsx` bọc safe area, map dữ liệu phòng và đặt key theo room ID. `mapRoomDisplays` sắp authored hotspots theo `displayOrder`, tie-break theo ID. Selection hợp lệ sống qua đổi chế độ và cập nhật model. Khi phòng, hiện vật hoặc điểm hiện tại không còn khớp, selection bị xóa. Tại base, `GalleryRoomView` hiển thị thẻ thông tin hiện vật. Màn chi tiết 2D và AR là các luồng riêng.

## Thiết kế

- Resolve từ `selectedDisplay` và selection có cùng `roomId`. Dùng kết quả đó cho cả panel và điều kiện highlight. Điều hướng qua `handleSelectHotspot(exhibitId, hotspotId)` giống marker/raycast và nút 2D. Xử lý thao tác chọn lại điểm đang active như trên web để tránh callback trùng.
- `HotspotStoryPanel` nhận story đã resolve, tên hiện vật và callbacks chọn/đóng. Previous/Next lấy hàng xóm trực tiếp theo `index`. Tiến độ là `index + 1` trên `hotspots.length`. Đóng story xóa hotspot selection và khôi phục thẻ thông tin hiện vật.
- Theo parity web, label rỗng dùng tên hiện vật, body rỗng/whitespace dùng bản sao dự phòng và body authored giữ xuống dòng. Mobile dùng copy tiếng Việt theo convention hiện tại. E10 có thể thay copy và formatter bằng `ui.hotspot-story.*` cùng mẫu tiến độ đọc thành tiếng. [Tham chiếu web](../../../front-end/src/components/museum/HotspotStory.tsx)
- Card cuộn nằm cùng cấp với viewport hoặc danh sách 2D. Chiều cao tối đa tính theo phần còn lại dưới header. Body và nút nằm trong một ScrollView. Header, nút story và nút HUD xuống hàng khi thiếu chiều ngang. Giữ AR và nút đến gần trong cùng khu vực chi tiết để dùng được khi panel mở.
- Android dùng native polite live region cho tiến độ và tiêu đề. Nhãn đầy đủ được đặt khi live region đã layout để thông báo lúc mở. iOS ưu tiên `announceForAccessibilityWithOptions` với `queue: true` và dùng API cơ bản khi API có options vắng mặt. Nội dung thông báo ổn định qua rerender do model, FPS và theme. Heading và các nút có focus độc lập theo thứ tự ngữ cảnh, nội dung và điều hướng.

## Kiểm chứng và bàn giao

Chạy baseline mobile trước khi sửa source. Sau đó chạy test panel, integration, hồi quy HUD/raycast/GLB/AR, typecheck, lint, full Jest và export Hermes Android/iOS với budget CI. Dùng lại LDPlayer/APK debug và fixture HTTP từ E7-02 nếu chạy được. Kiểm tra riêng màn hình nhỏ, chữ lớn, light/dark, TalkBack và VoiceOver. Ghi từng phần còn thiếu theo bằng chứng. [Ma trận](test-matrix.md)

- **E7-04** dùng current display, hotspot ID và normalization hiện tại cho `getHotspotWorldTarget`. Hotspot ID là danh tính ổn định khi thứ tự story đổi.
- **E7-05:** nối vào `onHotspotSelected(selection)` để bao phủ marker, nút 2D và điều hướng story.
- **E8-04** dùng cùng hợp đồng selection để tour nhận thao tác của visitor. Đóng story xóa điểm đang đọc. Tour quyết định khi nào tiếp tục.
