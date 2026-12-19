# MOB-E7-05 — Native Hotspot Selection Haptics & Reduced-Motion Compliance

- **Task ID:** `MOB-E7-05`
- **Epic:** `E7 — Hotspot Storytelling` (Phase P4, Story Points: 2, Owner: TV5)
- **Task branch:** `feat/mob-e7-05-hotspot-haptics` (tách độc lập cho 1 PR duy nhất vào `dev`)
- **Base branch:** `origin/dev` tại commit `bc66876138d2ece9a64ed37d743f4d8e874014ac`
- **Acceptance Criteria (WBS):** *Rung nhẹ; tôn trọng reduced motion.* ([WBS](../261118-mobile-expo-visitor-app/task-breakdown.md))

---

## 1. Kết quả kiểm toán baseline trên `origin/dev`

Trên `origin/dev` (`bc66876138d2ece9a64ed37d743f4d8e874014ac`), một bản baseline ban đầu của `MOB-E7-05` (PR [#236](https://github.com/ailabs26/ailabs-museum/pull/236), merge commit `af49faa8`) đã được hợp nhất **trước** khi các nhánh `MOB-E7-04` (PR [#234](https://github.com/ailabs26/ailabs-museum/pull/234), camera focus), `MOB-E8-03/04` (`99490fde`, đồng bộ Guided Tour) và `MOB-E9-04` (`8f04f3a9`, khôi phục trạng thái sau AR) đi vào `dev`.

### 1.1. Những phần đã có trên `origin/dev`

| Thành phần | Hiện trạng trên `origin/dev` |
| --- | --- |
| `mobile/package.json` | Đã khai báo `expo-haptics` (`~14.0.1`) khớp Expo SDK 52. |
| `mobile/src/core/haptics/haptics.ts` | Có `triggerSelectionFeedback({ reducedMotion })` gọi `Haptics.selectionAsync()`. |
| `mobile/src/hooks/useReducedMotion.ts` | Đọc `AccessibilityInfo.isReduceMotionEnabled()` và lắng nghe `reduceMotionChanged` (`MOB-E11-04`). |
| `mobile/src/hooks/useSelectionFeedback.ts` | Gói `triggerSelectionFeedback` với `useReducedMotion()`. |
| `mobile/src/features/scene3d/GalleryRoomView.tsx` | Gọi `selectionFeedback()` bên trong `commitSelection` khi `hotspot !== null && !options?.silent`. |
| `mobile/src/features/ar/ArExhibitExperienceView.tsx` | Gọi `selectionFeedback()` trong `useEffect` theo dõi `storyState.selectedId`. |
| `mobile/jest-setup.ts` | Đã mock `expo-haptics` ở mức toàn cục. |

### 1.2. Các lỗ hổng, edge cases và khoảng trống kiểm thử phát hiện khi audit từng dòng

1. **Thiếu phản hồi rung khi reselect cùng hotspot trong phòng 3D (`sameHotspot`)**:
   - Sau khi PR #234 (`MOB-E7-04`) bổ sung `sameHotspot` trong `GalleryRoomView.handleSelectHotspot`, thao tác chạm lại đúng marker authored hotspot đang active (ví dụ sau khi visitor xoay/kéo camera hoặc nhấn Đặt lại góc nhìn để lia lại vào điểm đó) đi vào nhánh `if (sameHotspot) setHotspotSelection(selection)` và bỏ qua `commitSelection(display, selection)` nhằm không nhân đôi analytics `onHotspotSelected`.
   - Hệ quả: `selectionFeedback()` nằm trong `commitSelection` cũng bị bỏ qua, khiến thao tác chạm chủ động hợp lệ để focus lại hotspot trong 3D không có phản hồi xúc giác.
2. **AR hotspot kích hoạt haptic qua `useEffect` bị trễ nhịp và chưa loại trừ synthetic default marker (`isDefault === true`)**:
   - `ArExhibitExperienceView` đặt `selectionFeedback()` trong `useEffect([storyState.selectedId, selectionFeedback])` thay vì gọi fire-and-forget trực tiếp trong event handler thao tác người dùng (`TOGGLE`, `SELECT`, `PREV`, `NEXT`).
   - Khi hiện vật không có authored hotspot, `resolveArHotspots` tạo 1 marker dự phòng `isDefault: true` (`<exhibitId>:default`); bản baseline vẫn phát rung khi chạm marker mặc định này, chưa đồng nhất với `GalleryRoomView` (nơi `isDefault: true` không phát rung hotspot).
3. **Race condition bất đồng bộ trong `useReducedMotion`**:
   - `AccessibilityInfo.isReduceMotionEnabled()` chạy song song với `addEventListener('reduceMotionChanged', setReduced)`. Nếu sự kiện `reduceMotionChanged` phát sinh ở runtime trước khi Promise `isReduceMotionEnabled()` ban đầu settle, kết quả cũ trong `.then(...)` sẽ ghi đè giá trị mới hơn từ OS.
   - Chưa phòng vệ trường hợp `AccessibilityInfo.isReduceMotionEnabled` hoặc `addEventListener` vắng mặt / ném lỗi đồng bộ trong môi trường runtime tối giản hoặc partial mock.
   - Chưa có file unit test riêng `useReducedMotion.test.tsx`.
4. **Tham chiếu callback `useSelectionFeedback` thay đổi khi OS resolve/toggle Reduce Motion**:
   - `useCallback(..., [reducedMotion])` tạo hàm mới mỗi lần `isReduceMotionEnabled()` resolve khi mount hoặc khi `reduceMotionChanged` đổi trạng thái, kéo theo `commitSelection` và `handleTourSelect` trong `GalleryRoomView` đổi tham chiếu không cần thiết. Đồng bộ qua `useRef` giữ tham chiếu hàm ổn định tuyệt đối trong suốt vòng đời component mà vẫn đọc tức thời giá trị `reducedMotion` mới nhất.
5. **Platform & non-thenable guard trong `triggerSelectionFeedback`**:
   - Bản hiện tại chỉ chặn `Platform.OS === 'web'` thay vì chỉ cho phép hai nền tảng native hỗ trợ `expo-haptics` (`ios` và `android`), và gọi thẳng `.catch(...)` trên kết quả trả về từ `Haptics.selectionAsync()` nên nếu mock hoặc bridge trả về `undefined`/non-thenable sẽ rơi vào `catch` và báo `false` sai lệch.
6. **Vệ sinh môi trường Jest (`jest.config.js` & `jest-setup.ts`)**:
   - `jest-setup.ts` chưa tự động `mockClear()` và khôi phục `() => Promise.resolve()` sau mỗi test (`afterEach`), dễ rò rỉ số lần gọi hoặc mock lỗi sang test kế tiếp.
   - `jest.config.js` chưa loại trừ `<rootDir>/.expo/` khỏi `testPathIgnorePatterns` / `modulePathIgnorePatterns`, gây va chạm khi máy dev có bản sao QA cục bộ dưới `.expo/`.
7. **Khoảng trống kiểm thử tích hợp & tài liệu kế hoạch**:
   - Chưa có test kiểm chứng `initialHotspotId` (deep link / khôi phục từ AR `MOB-E9-04`), Guided Tour tự chạy (`MOB-E8-04`), đóng panel, chạm trượt / hotspot không hợp lệ, lỗi `selectionAsync` reject trong `GalleryRoomView` & `ArExhibitExperienceView`, cũng như đổi `reduceMotionChanged` ở runtime đồng bộ cả haptic lẫn camera focus.
   - Chưa có hồ sơ `docs/plans/261208-mob-e7-05-hotspot-haptics/`.

---

## 2. Kiến trúc tầng Haptic & Hợp đồng an toàn lỗi

1. **Core helper (`mobile/src/core/haptics/haptics.ts`)**:
   - Sử dụng duy nhất `Haptics.selectionAsync()` (selection tick nhẹ, phù hợp nhịp duyệt nhiều điểm thuyết minh liên tiếp trong không gian bảo tàng).
   - `SelectionFeedbackOptions`: `{ reducedMotion: boolean; enabled?: boolean }`.
   - Điều kiện chặn cứng (trả `false`, không chạm native bridge):
     - `enabled === false`
     - `reducedMotion === true`
     - `Platform.OS !== 'ios' && Platform.OS !== 'android'` (bao gồm `web`, `windows`, `macos`)
     - `typeof Haptics.selectionAsync !== 'function'`
   - Cô lập lỗi hai tầng:
     - `try / catch` bọc lời gọi đồng bộ `Haptics.selectionAsync()`.
     - Kiểm tra kết quả trả về có `.catch` (`typeof pending?.catch === 'function'`) rồi gắn `void pending.catch(() => undefined)` để triệt tiêu hoàn toàn unhandled promise rejection khi simulator/thiết bị không có motor rung hoặc driver từ chối.
2. **Reduced-motion hook (`mobile/src/hooks/useReducedMotion.ts`)**:
   - Đánh dấu cờ `hasLiveUpdate` ngay khi `reduceMotionChanged` bắn sự kiện, ngăn Promise `isReduceMotionEnabled()` hoàn tất muộn ghi đè trạng thái mới.
   - Dọn cờ `mounted = false` và `subscription.remove()` khi unmount.
3. **Selection feedback hook (`mobile/src/hooks/useSelectionFeedback.ts`)**:
   - Kết nối trực tiếp `const reducedMotion = useReducedMotion()`.
   - Lưu `reducedMotionRef.current = reducedMotion` ở mỗi lần render và trả về `useCallback(() => { triggerSelectionFeedback({ reducedMotion: reducedMotionRef.current }); }, [])` có tham chiếu cố định suốt vòng đời component.

---

## 3. Chính sách kích hoạt Haptic chính xác (Trigger Policy)

| Bề mặt / Tình huống | Phát Haptic (`reducedMotion = false`) | Analytics `onHotspotSelected` | Ghi chú kỹ thuật |
| --- | --- | --- | --- |
| Chạm authored hotspot marker 3D (điểm mới) | **CÓ (1 lần)** | Phát 1 lần | Qua `handleViewportTap` → `handleSelectHotspot` → `commitSelection`. |
| Chạm lại cùng authored hotspot 3D (`sameHotspot`) để focus lại camera | **CÓ (1 lần)** | **KHÔNG bắn trùng** | Gọi `selectionFeedback()` trong nhánh `sameHotspot` khi `sceneActive && viewMode === '3d'`. |
| Nhấn **Điểm tiếp theo** / **Điểm trước** trong `HotspotStoryPanel` | **CÓ (1 lần)** | Phát 1 lần | Qua `onSelect` → `handleSelectHotspot` cho điểm lân cận hợp lệ. |
| Nhấn nút Previous/Next đang `disabled` ở đầu/cuối danh sách | **KHÔNG (0 lần)** | Không | `Button` disabled chặn `onPress`. |
| Chọn authored hotspot khác trong danh sách 2D | **CÓ (1 lần)** | Phát 1 lần | Qua `handleSelectHotspot` (`!sameHotspot`). |
| Bấm lại nút hotspot 2D vốn đang `selected: true` (no-op) | **KHÔNG (0 lần)** | Không | Chế độ 2D không có camera focus lại, không đổi state. |
| Chạm authored hotspot trong AR (marker 3D, Trước/Tiếp, chip HUD) | **CÓ (1 lần)** | N/A (màn AR) | Gọi trực tiếp trong handler tương tác khi chuyển sang điểm authored (`!isDefault`). |
| Chạm lại marker AR đang mở (`TOGGLE` đóng thẻ) hoặc bấm **Đóng** AR | **KHÔNG (0 lần)** | N/A | `nextSelectedId === null`. |
| Chạm synthetic default marker (`isDefault === true`) ở 3D hoặc AR | **KHÔNG (0 lần)** | Không | 3D chỉ chọn hiện vật; AR mở thẻ mô tả mặc định nhưng không rung hotspot authored. |
| Mount phòng với `initialExhibitId` + `initialHotspotId` (deep link / AR exit) | **KHÔNG (0 lần)** | Không | Khởi tạo trong `useState`, không gọi `selectionFeedback`. |
| Guided Tour tự động chuyển bước (`handleTourSelect`, `{ silent: true }`) | **KHÔNG (0 lần)** | Không | `hotspot = null` và `silent: true`. |
| Đóng `HotspotStoryPanel` (**Thông tin hiện vật**) | **KHÔNG (0 lần)** | Không | `handleCloseStory` chỉ xóa focus & selection. |
| Tap khoảng trống, chạm thân hiện vật, hoặc `hotspotId` không hợp lệ | **KHÔNG (0 lần)** | Không | Early return hoặc `handleSelectById`. |
| Refetch dữ liệu phòng, GLB tải xong/lỗi, đổi ngôn ngữ, chuyển 3D ↔ 2D, `RECONCILE` AR | **KHÔNG (0 lần)** | Không | Không đi qua handler tương tác chọn hotspot của người dùng. |

---

## 4. Tuân thủ Reduced Motion đầu-cuối (Haptics + Camera + UI)

1. **Xúc giác**: Khi `reducedMotion === true`, `triggerSelectionFeedback` trả `false` ngay lập tức trên cả 3D, 2D, `HotspotStoryPanel` và `ArExhibitExperienceView`.
2. **Camera focus (`TouchCameraController`)**: Nhận cùng state `reducedMotion` từ `GalleryRoomView`. Khi `reducedMotion === true`, việc chọn hotspot bỏ qua toàn bộ nội suy đa khung hình qua các waypoint trung gian (`progress = 1`), đặt trực tiếp camera tới `view.position` hợp lệ và hướng thẳng vào `view.target`, đồng thời vẫn hỗ trợ reframe 1 lần nếu `HotspotStoryPanel` làm thay đổi tỷ lệ khung nhìn Canvas sau layout đầu tiên (`MOB-E7-04`).
3. **Hiển thị & Trợ năng (WCAG)**:
   - `ArtifactHotspot3D` phân biệt điểm đang chọn bằng tỷ lệ tĩnh (`scale = 1.2` so với `1`) và màu thương hiệu tĩnh (`palette.teal600` so với `#F7F3EA`), không dùng hiệu ứng nhấp nháy/pulse.
   - `HotspotStoryPanel` hiển thị tức thời không dùng slide/bounce animation, giữ nguyên thông báo đọc màn hình (`AccessibilityInfo.announceForAccessibilityWithOptions` trên iOS và `accessibilityLiveRegion="polite"` trên Android).
4. **Đồng bộ Runtime (`reduceMotionChanged`)**: Bật/tắt Giảm chuyển động trong Cài đặt hệ điều hành khi phòng 3D hoặc màn AR đang mở có hiệu lực ngay ở thao tác kế tiếp mà không cần khởi động lại ứng dụng hay mount lại `Canvas` / tải lại GLB.

---

## 5. Rủi ro & Giới hạn môi trường

- **Phần cứng motor rung**: Android Emulator (LDPlayer / AVD) trên máy Windows không có bộ rung tuyến tính vật lý (Taptic Engine / linear actuator) và máy phát triển Windows không có Xcode / thiết bị iOS thật. Cần kiểm chứng đầy đủ qua unit/integration tests, kiểm tra runtime Android nếu thiết bị/emulator sẵn sàng, và báo cáo trung thực trạng thái phần cứng cho từng nền tảng trong `verification.md`.
- **Ngân sách bundle Hermes**: `expo-haptics` đã có trong `package.json`; các bản sửa chỉ thêm logic điều kiện nhỏ gọn, đảm bảo nằm dưới ngưỡng `4.194.304` byte cho cả Android và iOS.
