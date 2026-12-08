# MOB-E8-02 — React Native `useGuidedCameraTour` Hook, Tour State Machine & Dwell Lifecycle

- **Task ID:** `MOB-E8-02`
- **Epic:** `E8 — Guided Tour` (Phase P4, Story Points: 5, Owner: TV5 — Interaction, A11y & Testing)
- **Task branch:** `feat/mob-e8-02-guided-tour-hook` (1 nhánh độc lập, 1 Pull Request độc lập vào `dev`)
- **Base branch:** `origin/dev` tại commit `66f65b21f5122152c549303fad3df3e3efffb136`
- **Dependencies:** `MOB-E8-01` (`guidedCameraPath` + `buildGuidedPath`, merged tại `66f65b21`)
- **Acceptance Criteria (WBS):** *Tour chạy qua các bước.* ([WBS](../261118-mobile-expo-visitor-app/task-breakdown.md))

---

## 1. Kiểm toán baseline trên `origin/dev` & Đối chiếu dòng-đối-dòng với Web

Trên `origin/dev` (`66f65b21f5122152c549303fad3df3e3efffb136`), thư mục `mobile/src/features/tour/` đã có bản khung ban đầu để phục vụ tích hợp thanh điều khiển `GuidedTourBar` (`MOB-E8-03`) và điều khiển chạm `TouchCameraController` (`MOB-E8-04`). Đối chiếu toàn bộ chuỗi dữ liệu và máy trạng thái với nguồn chân lý trên web (`front-end/src/{interfaces/guidedTour,helpers/tourOrder,helpers/buildGuidedTourSteps,helpers/guidedTourSelectors,helpers/guidedDwellClock,reducers/museumReducer,contexts/MuseumContext,hooks/useGuidedTour,hooks/useGuidedCameraTour}.ts*`) phát hiện **6 nhóm sai lệch & lỗ hổng vòng đời tinh vi** cần xử lý dứt điểm trong `MOB-E8-02`:

### 1.1. Bảng phát hiện kiểm toán (Audit Findings)

| # | Thành phần | Hiện trạng trên `origin/dev` (`66f65b21`) | Sai lệch / Lỗi tiềm ẩn | Giải pháp chuẩn hóa trong `MOB-E8-02` |
| --- | --- | --- | --- | --- |
| 1 | **`displayOrder` fidelity** (`museumTypes.ts`, `gallerySlots.ts`, `GalleryRoomView.tsx`) | `MuseumDisplay` không có trường `displayOrder`; `mapRoomDisplays` không lưu `source.displayOrder`; `GalleryRoomView.tsx` ghi đè `exhibits: displays.map((item, index) => ({ id: item.id, displayOrder: index }))`. | Nếu `displays` truyền vào `GalleryRoomView` chưa sắp sẵn, cập nhật từ CMS, hoặc có `displayOrder` trùng nhau cần tie-break theo `id`, việc gán `displayOrder: index` làm mất hoàn toàn thứ tự tác giả cấu hình từ CMS. | Bổ sung `displayOrder?: number` vào `MuseumDisplay`; bảo toàn `displayOrder: source.displayOrder` trong `mapRoomDisplays`; truyền đúng `displayOrder: item.displayOrder` vào `tourRoom` trong `GalleryRoomView.tsx`. Giữ nguyên hiện vật `isOutsideRoom` trong danh sách bước để 3D camera báo `'blocked'` đồng bộ số bước với 2D như web. |
| 2 | **`sortForTour` strict weak ordering** (`tourOrder.ts`) | `a.displayOrder - b.displayOrder \|\| compareId(a.id, b.id)` và thiếu helper `moveItem` / `isOrderChanged` của web. | Khi `displayOrder` là `undefined`, `NaN` hoặc `±Infinity`, phép trừ trả `NaN` (falsy) rồi rơi xuống so sánh `id`, làm phá vỡ tính bắc cầu (transitivity) của hàm so sánh `.sort()` giữa phần tử hữu hạn và không hữu hạn. | Phân nhóm nghiêm ngặt `(isFiniteOrder, finiteValue, id)`: mọi `displayOrder` hữu hạn (kể cả âm và `0`) tăng dần đứng trước, phần tử không hữu hạn (`undefined`, `NaN`, `±Infinity`) xếp sau ổn định, tie-break bằng thứ tự từ điển `id` chuẩn web; bổ sung `moveItem` & `isOrderChanged`. |
| 3 | **Reducer & Selectors strictness** (`guidedTourTypes.ts`, `guidedTourReducer.ts`, `guidedTourSelectors.ts`) | `START` và `RECONCILE_ROOM` giữ trực tiếp tham chiếu mảng `action.steps`; dưới `noUncheckedIndexedAccess: true`, `selectGuidedTour` suy diễn `currentStep` là `GuidedTourStep \| null \| undefined`. | Caller mutate mảng `steps` bên ngoài sau khi dispatch có thể làm hỏng `session.steps`; kiểu `currentStep` bị lẫn `undefined` thay vì `GuidedTourStep \| null` như web. | Đóng băng `INITIAL_GUIDED_TOUR_STATE`, sao chép phòng thủ `[...action.steps]` trong reducer, chuẩn hóa `currentStep: session ? (steps[currentIndex] ?? null) : null` khớp 100% web và export thêm `selectGuidedTourMeta` cho các cờ dẫn xuất mở rộng. |
| 4 | **`GuidedDwellClock` monotonic time & cleanup** (`guidedDwellClock.ts`) | Dùng `Date.now()` làm nguồn thời gian mặc định; không giữ/xóa tường minh tham chiếu callback `onElapsed`; không kẹp trần trên khi clock jitter. | `Date.now()` nhạy cảm với nhảy giờ hệ thống/NTP trên thiết bị di động; nếu `start(sameKey, newerCb)` được gọi lại khi timer đang chạy thì closure cũ không được cập nhật và cần giải phóng sạch tham chiếu khi `pause`/`reset`/`dispose`. | Export `DEFAULT_GUIDED_DWELL_MS = 15_000`; mặc định đọc động `globalThis.performance?.now() ?? Date.now()` (tương thích cả Hermes lẫn `jest.useFakeTimers()`); kẹp `remainingMs` trong `[0, dwellMs]`; cập nhật và giải phóng `callback = null` tại mọi điểm dừng/hủy. |
| 5 | **`GuidedTourProvider` dwell & no-op bugs** (`GuidedTourProvider.tsx`) | `start`, `previous`, `goTo` gọi `dwellClock.reset(null)` vô điều kiện trước `dispatch`; `startDwell` không kiểm tra `status === 'running'` và `currentStep`; `reconcileRoom`/`invalidateRoom` chờ `useEffect` mới reset đồng hồ. | Gọi `goTo(currentId)`, `goTo('unknown')`, `previous()` tại bước `0`, hoặc `start(emptyRoom)` là **no-op** trong reducer nhưng lại xóa mất timer đang đếm hoặc làm mất `remainingMs` đã pause! `startDwell` có thể kích hoạt nhầm timer cho bước cũ hoặc khi tour không ở `running`. | Đồng bộ chính xác điều kiện reset với `MuseumContext.tsx` của web: chỉ reset khi bước thực sự đổi/phiên thực sự đổi; bảo toàn `remainingMs` khi `reconcileRoom` đổi thứ tự nhưng giữ nguyên `currentStep`; kiểm tra `status === 'running'` & khớp `roomId`/`exhibitId` trong `startDwell`; cấp bộ đếm `GuidedTourSyncContext` đồng bộ cùng tick. |
| 6 | **`useGuidedCameraTour` synchronous stale-callback & RN lifecycle** (`useGuidedCameraTour.ts`) | `onResult` / `onMoving` chỉ so `requestRef.current === completed` (chưa cập nhật trong cùng tick đồng bộ khi gọi `tour.next()` / `previous()` / `goTo()` / `exit()`); gọi lặp `onResult(req, 'arrived')` bắn trùng `onSelect`; `start()` chưa kiểm tra `canStart` và `AppState.currentState`. | Trong cùng một tick đồng bộ ngay sau `tour.next()`, callback trễ từ camera của bước cũ vẫn lọt qua `requestRef.current` trước khi React re-render; `onSelect` có thể bị gọi >1 lần cho cùng một lần đến đích; tour có thể bị kích hoạt khi `AppState` không ở `'active'`. | Gắn mỗi `GuidedCameraRequest` với generation đồng bộ từ `GuidedTourProvider` để `isCurrent`, `onResult`, `onMoving` chặn ngay lập tức trong cùng tick; dùng `settledRequestRef` đảm bảo `onSelect` chỉ bắn đúng 1 lần mỗi lượt đến đích (reset khi `onMoving` replan); kiểm tra chặt `canStart` và `AppState` `'active'`. |

---

## 2. Kiến trúc State Machine & Sơ đồ chuyển trạng thái

### 2.1. Máy trạng thái thuần (`guidedTourReducer`)

Bất biến trạng thái (`GuidedTourState`):
- `status === 'idle'` $\iff$ `session === null`.
- `status !== 'idle'` $\implies$ `session !== null`, `session.steps.length >= 1`, `0 <= session.currentIndex < session.steps.length`, mọi `step.roomId === session.roomId` và các `step.exhibitId` là duy nhất.

| Action | Điều kiện hợp lệ | Trạng thái đích (`status`) | `currentIndex` / `session` mới | Khi không thỏa điều kiện |
| --- | --- | --- | --- | --- |
| `START` | `steps.length >= 1`, bước hợp lệ cùng `roomId`, `initialExhibitId` (nếu có) thuộc `steps` | `'running'` | Phiên mới tại `0` hoặc vị trí `initialExhibitId` (ghi đè phiên cũ có chủ đích) | Trả nguyên tham chiếu `state` (no-op) |
| `PAUSE` | `status === 'running'` | `'paused'` | Giữ nguyên `session` và `currentIndex` | Trả nguyên `state` |
| `RESUME` | `status === 'paused'` | `'running'` | Giữ nguyên `session` và `currentIndex` | Trả nguyên `state` |
| `NEXT` | `status` $\in$ `{'running', 'paused'}` và `currentIndex < steps.length - 1` | Giữ nguyên `'running'` hoặc `'paused'` | `currentIndex + 1` | Trả nguyên `state` |
| `NEXT` (biên cuối) | `status` $\in$ `{'running', 'paused'}` và `currentIndex === steps.length - 1` | `'completed'` | Giữ `currentIndex` tại bước cuối (không wrap) | Trả nguyên `state` |
| `PREVIOUS` | `session !== null` và `currentIndex > 0` | Nếu `'completed'` $\to$ `'paused'`; còn lại giữ `status` | `currentIndex - 1` | Tại `index === 0` hoặc `'idle'`: trả nguyên `state` |
| `GO_TO` | `session !== null`, `exhibitId` thuộc `steps` và khác `currentIndex` hiện tại | Nếu `'completed'` $\to$ `'paused'`; còn lại giữ `status` | Chỉ số của `exhibitId` đích | Không thuộc phòng / trùng bước / `'idle'`: trả nguyên `state` |
| `RECONCILE_ROOM` | `session?.roomId === roomId`, `steps` hợp lệ | - Rỗng $\to$ `'idle'`<br>- Còn `currentExhibitId` $\to$ giữ `status`<br>- Mất `currentExhibitId` $\to$ `'paused'` | - Rỗng $\to$ `null`<br>- Còn ID $\to$ cập nhật `currentIndex` theo thứ tự mới<br>- Mất ID $\to$ bước kế còn tồn tại theo thứ tự cũ, hoặc bước trước gần nhất | Khác `roomId` hoặc không đổi thứ tự & `roomSlug`: trả nguyên `state` |
| `INVALIDATE_ROOM` | `session?.roomId === roomId` | `'idle'` | `null` | Khác `roomId` hoặc đã `'idle'`: trả nguyên `state` |
| `EXIT` | Mọi trạng thái | `'idle'` | `null` (`INITIAL_GUIDED_TOUR_STATE`) | Idempotent (`INITIAL_GUIDED_TOUR_STATE`) |

### 2.2. Máy pha giao diện camera (`GuidedTourPhase`)

`useGuidedCameraTour` ánh xạ tổ hợp `(tour.status, running, request, result)` sang 6 pha hiển thị tất định cho `GuidedTourBar`:

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> moving: start() [ready && isOpen && AppState=active]
    moving --> viewing: onResult(req, 'arrived') -> onSelect + startDwell(15s)
    moving --> blocked: onResult(req, 'blocked') -> onSelect (no auto-dwell)
    viewing --> moving: dwell 15s elapsed -> tour.next() [has more steps]
    viewing --> moving: onMoving(req) [camera replan] / Next / Previous / GoTo
    blocked --> moving: Next / Previous / GoTo [more steps]
    viewing --> completed: dwell 15s elapsed at last step -> tour.next()
    blocked --> completed: Next at last step
    moving --> paused: pause() / onManual() / AppState!=active / !isOpen / onReady(false)
    viewing --> paused: pause() / onManual() / AppState!=active / !isOpen / onReady(false)
    blocked --> paused: pause() / onManual() / AppState!=active / !isOpen / onReady(false)
    paused --> moving: tour.resume() [ready && isOpen && AppState=active]
    completed --> paused: Previous / GoTo
    paused --> idle: tour.exit() / room switch / invalidateRoom
    moving --> idle: tour.exit() / room switch / invalidateRoom
    viewing --> idle: tour.exit() / room switch / invalidateRoom
    completed --> idle: tour.exit() / room switch / invalidateRoom
```

---

## 3. Thiết kế `GuidedDwellClock` & Vòng đời React Native

1. **Bảo toàn thời gian ngắm còn lại (`GuidedDwellClock`):**
   - Mỗi bước định danh bằng khóa `stepKey = "${roomId}:${exhibitId}"`.
   - Thời lượng mặc định `DEFAULT_GUIDED_DWELL_MS = 15_000` ms, đọc đồng hồ đơn điệu `globalThis.performance?.now() ?? Date.now()` (cho phép inject `now` trong unit tests).
   - Khi `pause()`: hủy `setTimeout`, cập nhật `remainingMs = clamp(deadline - now(), 0, dwellMs)`, tăng `generation` nội bộ và xóa tham chiếu callback.
   - Khi `start(stepKey, onElapsed)`: nếu trùng `stepKey` đang tạm dừng, đặt timer mới đúng bằng `remainingMs` còn lại; nếu khác `stepKey`, `reset(stepKey)` về đủ `15_000` ms.
   - Khi `dispose()`: xóa sạch timer, khóa và tham chiếu callback, đảm bảo 0 open handles sau khi Provider unmount.
2. **Giao thức `GuidedCameraBinding` & Chống Stale Callback đồng bộ:**
   - `GuidedTourProvider` duy trì `generationRef` tăng đồng bộ ngay trước mỗi `dispatch` làm đổi bước hoặc dừng trạng thái `running` (nhưng **không** tăng khi `reconcileRoom` chỉ đổi thứ tự mà vẫn giữ nguyên `currentStep.exhibitId`).
   - `useGuidedCameraTour` gắn mỗi `GuidedCameraRequest` với generation tại thời điểm phát. Ngay trong cùng tick đồng bộ khi gọi `onManual()`, `tour.pause()`, `tour.next()`, `tour.previous()`, `tour.goTo()`, `tour.exit()`, `tour.invalidateRoom()` hoặc khi `isOpen` chuyển sang `false`, `isCurrent(oldRequest)` trả `false` tức thì và chặn tuyệt đối mọi `onResult` / `onMoving` trễ.
3. **Vòng đời React Native (`AppState`, `sceneActive`, `viewMode`, Room Refetch/Switch):**
   - `AppState.addEventListener('change', ...)`: ngay khi chuyển sang `'inactive'` hoặc `'background'`, cập nhật trạng thái nền và gọi `onManual()` để tạm dừng tour + đóng băng `remainingMs`. Khi quay lại `'active'`, tour giữ nguyên `'paused'` chờ người dùng chủ động bấm `Tiếp tục` (`Resume`).
   - Nếu đồng hồ dwell vừa chạm mốc `0` đúng lúc `AppState.currentState !== 'active'`, callback chỉ gọi `tour.pause()` chứ không tự động `tour.next()`.
   - Khi `isOpen` chuyển sang `false` (ẩn màn `sceneActive = false` khi mở AR/chi tiết, hoặc chuyển sang chế độ danh sách 2D) hay `TouchCameraController` báo `onReady(false)` (unmount/fallback), hook tự động `onManual()`.
   - Khi đổi sang phòng có `room.id` khác `currentStep.roomId`, tự động `tour.exit()`. Khi refetch cùng `room.id`, tự động `tour.reconcileRoom(room)`.

---

## 4. Phạm vi tệp thay đổi (Strict Scope)

- **Tài liệu kế hoạch & kiểm chứng:**
  - `docs/plans/261208-mob-e8-02-guided-tour-hook/plan.md`
  - `docs/plans/261208-mob-e8-02-guided-tour-hook/test-matrix.md`
  - `docs/plans/261208-mob-e8-02-guided-tour-hook/commit-plan.md`
  - `docs/plans/261208-mob-e8-02-guided-tour-hook/verification.md`
- **Lõi Guided Tour (`mobile/src/features/tour/`):**
  - `tourOrder.ts` & `tourOrder.test.ts`
  - `buildGuidedTourSteps.ts` & `buildGuidedTourSteps.test.ts`
  - `guidedTourTypes.ts`, `guidedTourReducer.ts` & `guidedTourReducer.test.ts`
  - `guidedTourSelectors.ts` & `guidedTourSelectors.test.ts`
  - `guidedDwellClock.ts` & `guidedDwellClock.test.ts`
  - `GuidedTourProvider.tsx` & `GuidedTourProvider.test.tsx`
  - `useGuidedCameraTour.ts` & `useGuidedCameraTour.test.tsx`
- **Bảo toàn `displayOrder` từ dữ liệu phòng công khai vào tour (`mobile/src/features/scene3d/`):**
  - `museumTypes.ts` (`MuseumDisplay.displayOrder?: number`)
  - `gallerySlots.ts` & `gallerySlots.test.ts` (`mapRoomDisplays` giữ `displayOrder`)
  - `publicRoomApi.test.ts` (kiểm chứng bảo toàn `displayOrder` từ API payload)
  - `GalleryRoomView.tsx` & `GalleryRoomView.test.tsx` (truyền đúng `displayOrder` tác giả cấu hình vào `tourRoom` + kiểm thử tích hợp hành trình)

Không sửa `front-end/`, `back-end/`, giao diện `GuidedTourBar.tsx` (`MOB-E8-03`) hay `TouchCameraController.tsx` (`MOB-E8-04`).
