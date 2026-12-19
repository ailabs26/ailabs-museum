# Ma trận kiểm thử & kiểm chứng — MOB-E7-05

## 1. Ma trận kiểm thử tự động (Jest + RNTL)

| Lớp / Tệp kiểm thử | Kịch bản kiểm chứng | Kỳ vọng |
| --- | --- | --- |
| **Core Haptics** (`src/core/haptics/haptics.test.ts`) | `reducedMotion: false` trên `ios` và `android` | Gọi `Haptics.selectionAsync()` đúng 1 lần, trả `true`. |
| **Core Haptics** (`src/core/haptics/haptics.test.ts`) | `reducedMotion: true` hoặc `enabled: false` | Không gọi `selectionAsync`, trả `false`. |
| **Core Haptics** (`src/core/haptics/haptics.test.ts`) | `Platform.OS` là `web` hoặc nền tảng ngoài `ios`/`android` | Không gọi `selectionAsync`, trả `false`. |
| **Core Haptics** (`src/core/haptics/haptics.test.ts`) | `selectionAsync` ném lỗi đồng bộ, reject Promise, trả non-thenable, hoặc không phải hàm | Không bao giờ ném exception hay unhandled rejection ra ngoài. |
| **Reduced Motion Hook** (`src/hooks/useReducedMotion.test.tsx`) | `isReduceMotionEnabled()` resolve `true` và `false` | Hook cập nhật đúng giá trị OS sau khi resolve. |
| **Reduced Motion Hook** (`src/hooks/useReducedMotion.test.tsx`) | Sự kiện `reduceMotionChanged` bật/tắt ở runtime (`false → true → false`) | Hook phản ánh tức thời mỗi lần đổi trạng thái. |
| **Reduced Motion Hook** (`src/hooks/useReducedMotion.test.tsx`) | `reduceMotionChanged` phát sinh **trước** khi `isReduceMotionEnabled()` kịp settle | Giá trị runtime mới không bị Promise cũ ghi đè. |
| **Reduced Motion Hook** (`src/hooks/useReducedMotion.test.tsx`) | Component unmount trước khi Promise resolve + API lỗi đồng bộ/bất đồng bộ | Gỡ listener sạch, không setState sau unmount, mặc định an toàn `false`. |
| **Selection Feedback Hook** (`src/hooks/useSelectionFeedback.test.tsx`) | Đọc giá trị `reducedMotion` ban đầu & cập nhật theo `reduceMotionChanged` | Truyền đúng `{ reducedMotion }` mới nhất vào `triggerSelectionFeedback`. |
| **Selection Feedback Hook** (`src/hooks/useSelectionFeedback.test.tsx`) | Tính ổn định tham chiếu (`useCallback`) qua các lần toggle OS | `result.current` giữ nguyên một tham chiếu hàm duy nhất. |
| **Gallery 3D & Story Panel** (`src/features/scene3d/GalleryRoomView.test.tsx`) | Chạm marker authored hotspot 3D, nhấn **Điểm tiếp theo** / **Điểm trước** (`reducedMotion = false`) | Phát haptic đúng 1 lần cho mỗi bước chọn hợp lệ. |
| **Gallery 3D Reselect** (`src/features/scene3d/GalleryRoomView.test.tsx`) | Kéo/reset hủy focus camera rồi chạm lại cùng marker authored hotspot (`sameHotspot`) | Phát haptic 1 lần, camera focus lại điểm đó, **không** bắn trùng `onHotspotSelected`. |
| **Gallery Silent Flows** (`src/features/scene3d/GalleryRoomView.test.tsx`) | Mount với `initialExhibitId` + `initialHotspotId`, Guided Tour tự qua bước, đóng story panel, chạm default marker (`isDefault`), chạm trượt, hotspot ID lỗi, refetch, tải GLB xong | **0 lần** gọi `Haptics.selectionAsync()`. |
| **Gallery 2D & Error Isolation** (`src/features/scene3d/GalleryRoomView.test.tsx`) | Chọn hotspot khác ở chế độ 2D, bấm lại nút 2D đang active, `selectionAsync` reject/throw | Chọn mới phát 1 haptic; bấm lại nút đang active 0 haptic; lỗi haptic không chặn story/analytics/camera. |
| **Gallery Reduced Motion E2E** (`src/features/scene3d/GalleryRoomView.test.tsx`) | `reducedMotion = true` và đổi `reduceMotionChanged` lúc phòng đang mở (`false → true → false`) | Khi `true`: 0 lần rung ở 3D/2D/Story + camera nhảy thẳng góc đích 1 frame + marker giữ scale/màu tĩnh. Khi về `false`: rung & bay mượt hoạt động lại ngay. |
| **Story Panel A11y** (`src/features/scene3d/HotspotStoryPanel.test.tsx`) | Đọc tiến độ Android `polite` live region & iOS `announceForAccessibilityWithOptions` | Bảo toàn 100% thông báo đọc màn hình, không regression. |
| **AR Hotspot Parity** (`src/features/ar/ArExhibitExperienceView.test.tsx`) | Chạm marker AR 3D, Tiếp/Trước, chip HUD, đóng thẻ, toggle tắt, `RECONCILE`, default marker (`isDefault`), `reducedMotion` & lỗi `selectionAsync` | Authored hotspot mới phát 1 haptic khi `reducedMotion = false`; đóng/toggle-off/default/reducedMotion đều 0 haptic. |

---

## 2. Ma trận kiểm chứng Runtime Native (Android / iOS)

| Bước | Điều kiện OS | Thao tác | Kỳ vọng |
| --- | --- | --- | --- |
| 1 | Reduce Motion = OFF | Mở phòng 3D, chạm authored hotspot trên hiện vật | Rung nhẹ (`selectionAsync`), mở `HotspotStoryPanel`, camera lia mượt tới góc nhìn hợp lệ. |
| 2 | Reduce Motion = OFF | Nhấn **Điểm tiếp theo** / **Điểm trước** liên tiếp | Mỗi bước phát 1 nhịp rung nhẹ, UI và đọc tiến độ không trễ. |
| 3 | Reduce Motion = OFF | Xoay/kéo camera thủ công rồi chạm lại đúng marker vừa chọn | Rung nhẹ 1 lần, camera focus lại mượt, không lặp sự kiện analytics. |
| 4 | Reduce Motion = OFF | Đóng story panel (**Thông tin hiện vật**) | Không phát rung, quay về thẻ thông tin hiện vật. |
| 5 | Reduce Motion = OFF | Chuyển sang **Danh sách 2D** và bấm nút hotspot | Rung nhẹ 1 lần, mở đúng nội dung story. |
| 6 | Đổi OS sang Reduce Motion = ON lúc app đang mở | Quay lại phòng, chạm hotspot mới và bấm Tiếp / Trước | **Không rung**, camera đặt thẳng tới góc đích an toàn không chạy hiệu ứng bay kéo dài. |
| 7 | Đổi OS về Reduce Motion = OFF lúc app đang mở | Quay lại phòng, chạm hotspot khác | Rung nhẹ và chuyển động camera mượt hoạt động trở lại ngay lập tức. |
| 8 | Reduce Motion OFF / ON | Mở màn AR hiện vật, đặt mặt phẳng và chạm hotspot | Rung nhẹ khi OFF, tắt rung hoàn toàn khi ON, đóng thẻ không rung. |
