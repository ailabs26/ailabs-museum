# Ma trận Kiểm thử — MOB-E8-02 (`useGuidedCameraTour` & Guided Tour State Machine)

- **Task ID:** `MOB-E8-02`
- **Task branch:** `feat/mob-e8-02-guided-tour-hook`
- **Base commit (`origin/dev`):** `66f65b21f5122152c549303fad3df3e3efffb136`
- **Công cụ kiểm thử:** Jest `29.7.0`, `@testing-library/react-native` (`renderHook`, `render`, `act`), `jest.useFakeTimers()`.

---

## 1. Thứ tự Tour & Tạo bước (`tourOrder.test.ts`, `buildGuidedTourSteps.test.ts`, `publicRoomApi.test.ts`, `gallerySlots.test.ts`)

| Mã TC | Kịch bản kiểm thử | Kỳ vọng / Bất biến | Tệp test |
| --- | --- | --- | --- |
| `TO-01` | Sắp xếp `displayOrder` hữu hạn tăng dần (số âm, `0`, số dương) | Thứ tự đúng giá trị số học `-5 < 0 < 1 < 10`, không phải thứ tự chuỗi. | `tourOrder.test.ts` |
| `TO-02` | Tie-breaker khi `displayOrder` bằng nhau | Sắp xếp theo mã `id` tăng dần (`'a' < 'b' < 'c'`), khớp 100% web. | `tourOrder.test.ts` |
| `TO-03` | Xử lý `displayOrder` không hữu hạn (`undefined`, `NaN`, `Infinity`, `-Infinity`) | Mọi mục hữu hạn luôn đứng trước; nhóm không hữu hạn đứng sau ổn định, thỏa bắc cầu (strict weak ordering). | `tourOrder.test.ts` |
| `TO-04` | Tính bất biến mảng đầu vào & danh sách rỗng/1 phần tử | Không mutate mảng gốc; luôn trả mảng mới. | `tourOrder.test.ts` |
| `TO-05` | Parity helpers `moveItem` & `isOrderChanged` | Di chuyển xuôi/ngược, chỉ số ngoài biên trả bản sao không đổi, phát hiện đúng thay đổi trình tự. | `tourOrder.test.ts` |
| `BS-01` | Phòng rỗng (`exhibits = []`) | `buildGuidedTourSteps` trả `[]`. | `buildGuidedTourSteps.test.ts` |
| `BS-02` | Phòng có `displayOrder` chưa sort + trùng `displayOrder` + không hữu hạn | Trả mảng `{ roomId, exhibitId }[]` đúng thứ tự CMS, không mutate `room.exhibits`. | `buildGuidedTourSteps.test.ts` |
| `BS-03` | Đổi bản dịch tên/mô tả theo locale hoặc cờ `isOutsideRoom` | Danh sách `GuidedTourStep` giữ nguyên ID ổn định; hiện vật `isOutsideRoom` vẫn có bước để 3D báo `'blocked'` đồng bộ với 2D. | `buildGuidedTourSteps.test.ts` |
| `BS-04` | Chuỗi `PublicRoomPayload` $\to$ `publicRoomApi.detail` $\to$ `mapRoomDisplays` | Giữ nguyên `displayOrder` gốc từ CMS trên từng `MuseumDisplay` ngay cả khi payload không tuần tự (`20, 5, 10`). | `publicRoomApi.test.ts`, `gallerySlots.test.ts` |

---

## 2. Máy trạng thái thuần & Selectors (`guidedTourReducer.test.ts`, `guidedTourSelectors.test.ts`)

| Mã TC | Kịch bản kiểm thử | Kỳ vọng / Bất biến | Tệp test |
| --- | --- | --- | --- |
| `RD-01` | `START` mặc định và với `initialExhibitId` hợp lệ | `status: 'running'`, `currentIndex` = `0` hoặc vị trí `initialExhibitId`. | `guidedTourReducer.test.ts` |
| `RD-02` | `START` với phòng rỗng, `initialExhibitId` lạ, bước khác `roomId` hoặc trùng `exhibitId` | Trả nguyên tham chiếu `state` (no-op), không tạo phiên rỗng/lỗi. | `guidedTourReducer.test.ts` |
| `RD-03` | `START` đè lên phiên đang chạy & cô lập mảng `steps` đầu vào | Tạo phiên mới sạch; mutate mảng truyền vào từ bên ngoài không ảnh hưởng `session.steps`. | `guidedTourReducer.test.ts` |
| `RD-04` | `PAUSE` & `RESUME` hợp lệ và lặp/vô hiệu ở `idle`/`completed` | Giữ nguyên `currentIndex` và `steps`; lệnh vô hiệu trả đúng tham chiếu `state` cũ. | `guidedTourReducer.test.ts` |
| `RD-05` | Chuỗi `NEXT` qua từng bước tới biên cuối (`running` & `paused`, phòng 1 & N bước) | Tăng `currentIndex` từng bước; tại bước cuối chuyển `status: 'completed'`, giữ `currentIndex` cuối, `NEXT` tiếp là no-op. | `guidedTourReducer.test.ts` |
| `RD-06` | `PREVIOUS` từ giữa danh sách, tại `index = 0`, khi `paused` và khi `completed` | Giảm `currentIndex` không lùi quá `0`; từ `completed` quay về `'paused'` ở bước áp chót; phòng 1 bước đã `completed` giữ nguyên. | `guidedTourReducer.test.ts` |
| `RD-07` | `GO_TO` tới `exhibitId` khác, trùng bước hiện tại, không tồn tại hoặc từ `completed` | Nhảy đúng đích; từ `completed` chuyển sang `'paused'`; trùng bước/không tồn tại/`idle` là no-op. | `guidedTourReducer.test.ts` |
| `RD-08` | `RECONCILE_ROOM` khi thêm hiện vật lên trước hoặc đổi `displayOrder` / `roomSlug` | Cập nhật `currentIndex` để giữ đúng `exhibitId` đang xem và giữ nguyên `status`. | `guidedTourReducer.test.ts` |
| `RD-09` | `RECONCILE_ROOM` khi hiện vật đang xem bị gỡ, toàn bộ phòng bị xóa, hoặc khác `roomId` | Mất bước hiện tại $\to$ chọn bước kế còn lại theo thứ tự cũ (hoặc bước trước) + `status: 'paused'`; phòng rỗng $\to$ `'idle'`; khác `roomId` $\to$ no-op. | `guidedTourReducer.test.ts` |
| `RD-10` | `INVALIDATE_ROOM` & `EXIT` | `INVALIDATE_ROOM` chỉ xóa khi trùng `roomId`; `EXIT` reset idempotent về `INITIAL_GUIDED_TOUR_STATE`. | `guidedTourReducer.test.ts` |
| `SL-01` | `selectGuidedTour` & `selectGuidedTourMeta` trên đủ 4 trạng thái (`idle`, `running`, `paused`, `completed`) | Khớp tuyệt đối `currentStep` (`null` khi `idle`, không `undefined`), `progress`, `canNext`, `canPrevious`, `roomId`, `roomSlug`, `totalSteps`, `hasNext`, `hasPrevious`, `isActive`, `isRunning`, `isPaused`, `isCompleted`. | `guidedTourSelectors.test.ts` |

---

## 3. Đồng hồ ngắm tất định & Provider (`guidedDwellClock.test.ts`, `GuidedTourProvider.test.tsx`)

| Mã TC | Kịch bản kiểm thử | Kỳ vọng / Bất biến | Tệp test |
| --- | --- | --- | --- |
| `DC-01` | Đếm ngược mặc định `15.000 ms` chính xác tới từng `1 ms` | Tại `14.999 ms` chưa gọi; đúng `15.000 ms` gọi `onElapsed` đúng 1 lần. | `guidedDwellClock.test.ts` |
| `DC-02` | `pause()` giữa chừng (`6.000 ms`) rồi `start()` lại cùng `stepKey` (nhiều chu kỳ pause/resume) | Chờ `30.000 ms` lúc pause không bắn; khi resume bắn đúng sau phần `9.000 ms` còn lại. | `guidedDwellClock.test.ts` |
| `DC-03` | Đạt `0 ms` ngay trước `pause()` (cận biên 0ms) | Trong lúc pause không bắn; chỉ bắn ngay khi `start()` lại trên cùng `stepKey`. | `guidedDwellClock.test.ts` |
| `DC-04` | Đổi sang `stepKey` khác, `reset(null)` và `dispose()` | Hủy hoàn toàn callback cũ, đặt lại đủ `15.000 ms` cho bước mới; sau `dispose()` không bao giờ gọi callback. | `guidedDwellClock.test.ts` |
| `DC-05` | Gọi lặp `start(sameKey, newCallback)` khi đang đếm & fallback nguồn thời gian monotonic | Giữ nguyên deadline đang đếm nhưng cập nhật sang `newCallback`; fallback sạch về `Date.now()` khi thiếu `performance.now`. | `guidedDwellClock.test.ts` |
| `PR-01` | Gọi `useGuidedTour()` ngoài `GuidedTourProvider` | Ném lỗi mô tả rõ ràng `useGuidedTour must be used within a GuidedTourProvider`. | `GuidedTourProvider.test.tsx` |
| `PR-02` | Bảo toàn `remainingMs` qua `pause()` / `resume()` và `reconcileRoom` đổi thứ tự cùng `currentStep` | Thời gian ngắm còn lại được giữ nguyên, không bị reset về `15.000 ms`. | `GuidedTourProvider.test.tsx` |
| `PR-03` | Lệnh no-op (`goTo` trùng bước/ID lạ, `previous` ở bước 0, `start` phòng rỗng) khi đang đếm dwell | Không làm hủy timer đang chạy hoặc đánh mất `remainingMs` đã pause. | `GuidedTourProvider.test.tsx` |
| `PR-04` | Guard `startDwell` & hủy đồng bộ khi `invalidateRoom` / `exit` / `reconcileRoom` gỡ bước | `startDwell` từ chối bước lệch hoặc trạng thái khác `'running'`; timer bị hủy đồng bộ ngay trong tick gọi lệnh. | `GuidedTourProvider.test.tsx` |

---

## 4. Hook `useGuidedCameraTour` & Tích hợp `GalleryRoomView` (`useGuidedCameraTour.test.tsx`, `GalleryRoomView.test.tsx`)

| Mã TC | Kịch bản kiểm thử | Kỳ vọng / Bất biến | Tệp test |
| --- | --- | --- | --- |
| `HK-01` | Readiness & Start gating (`!ready`, `!isOpen`, `exhibits = []`, `AppState !== 'active'`) | `canStart` phản ánh đúng `exhibits.length > 0`; `start()` không tạo phiên chạy khi thiếu điều kiện. | `useGuidedCameraTour.test.tsx` |
| `HK-02` | **AC E2E Hook Flow:** Hành trình tự động trọn vẹn qua 3 bước theo `displayOrder` tới `completed` | `start()` $\to$ bước 1 (`moving` $\to$ `arrived` $\to$ `onSelect` $\to$ `viewing` 15s) $\to$ bước 2 (15s) $\to$ bước 3 (15s) $\to$ `status === 'completed'`, `phase === 'completed'`, `camera.request === null`. | `useGuidedCameraTour.test.tsx` |
| `HK-03` | Pause trong lúc `moving` hoặc `viewing` (sau 6s) & Resume hoàn tất bước | `pause()` / `camera.onManual()` $\to$ `paused`, `request === null`, `isCurrent(oldReq) === false`; `resume()` + `arrived` mới đếm nốt `9.000 ms` còn lại rồi sang bước kế. | `useGuidedCameraTour.test.tsx` |
| `HK-04` | Chặn Stale Callback kể cả trong cùng tick đồng bộ (Rapid `Next` / `Previous` / `GoTo` / `Exit`) | Gọi `tour.next()` rồi gọi ngay `onResult(staleReq, 'arrived')` / `onMoving(staleReq)` trong cùng `act` bị bỏ qua 100%, không bắn `onSelect` bước cũ. | `useGuidedCameraTour.test.tsx` |
| `HK-05` | Chống lặp `onSelect` trên cùng `request` & hỗ trợ `onMoving` replan | Gọi lặp `onResult(req, 'arrived')` chỉ bắn `onSelect` 1 lần; gọi `onMoving(req)` tạm dừng dwell về `'moving'` và cho phép `arrived` lại tiếp tục phần dwell còn lại. | `useGuidedCameraTour.test.tsx` |
| `HK-06` | Xử lý đích bị chắn (`onResult(req, 'blocked')`) | `phase === 'blocked'`, gọi `onSelect(req.exhibitId)` 1 lần, **không** chạy auto-advance dwell; bấm `Next` / `Previous` / `Pause` / `Exit` hoạt động bình thường. | `useGuidedCameraTour.test.tsx` |
| `HK-07` | Vòng đời React Native `AppState` (`inactive`, `background` & hết hạn dwell dưới nền) | Chuyển sang `inactive`/`background` tạm dừng ngay; khi trở lại `active` không tự resume; nếu timer hết hạn lúc `AppState.currentState !== 'active'` thì chỉ `pause()`, không `next()`. | `useGuidedCameraTour.test.tsx` |
| `HK-08` | Chuyển `isOpen` (`true -> false`), mất `ready` (`onReady(false)`), đổi `room.id`, refetch cùng `room.id` và unmount | `!isOpen` / `onReady(false)` tự `pause()`; đổi `room.id` tự `exit()`; refetch cùng `room.id` gọi `reconcileRoom` giữ đúng hiện vật; unmount gỡ sạch listener `AppState` và timer. | `useGuidedCameraTour.test.tsx` |
| `GR-01` | Tích hợp `GalleryRoomView` với danh sách hiện vật có `displayOrder` CMS đảo thứ tự & hiện vật `isOutsideRoom` | Guided Tour trong `GalleryRoomView` đi đúng trình tự `displayOrder` tác giả cấu hình (thay vì vị trí mảng), báo trạng thái `'blocked'` an toàn cho hiện vật ngoài biên phòng và cho phép bấm `Hiện vật tiếp theo` hoàn tất tour. | `GalleryRoomView.test.tsx` |
