# Kế hoạch Atomic Commits — MOB-E8-02

- **Task ID:** `MOB-E8-02`
- **Task branch:** `feat/mob-e8-02-guided-tour-hook`
- **Base commit (`origin/dev`):** `66f65b21f5122152c549303fad3df3e3efffb136`
- **PR đích:** `dev` (1 nhánh độc lập, 1 Pull Request riêng cho `MOB-E8-02`, tách biệt hoàn toàn với `MOB-E7-05` và `MOB-E8-01`)
- **Nguyên tắc:** Tối đa 30 atomic commits; mỗi commit giải quyết đúng 1 đơn vị kiến trúc/logic hoặc kiểm thử độc lập, vượt qua `git diff --cached --check`, `npm run typecheck`, `npm run lint` và bộ Jest liên quan ngay tại commit đó.

---

## Lộ trình 18 Atomic Commits dự kiến

| No. | Loại | Thông điệp dự kiến | Mục đích & Tệp thay đổi |
| --- | --- | --- | --- |
| 1 | `docs(mob)` | `docs(mob): audit guided tour state machine and RN lifecycle parity [MOB-E8-02]` | Ghi báo cáo kiểm toán baseline `66f65b21`, bảng 6 sai lệch so với web và sơ đồ máy trạng thái (`plan.md`). |
| 2 | `docs(mob)` | `docs(mob): define guided tour hook and state machine test matrix [MOB-E8-02]` | Thiết lập ma trận kiểm thử toàn diện `TO`, `BS`, `RD`, `SL`, `DC`, `PR`, `HK`, `GR` (`test-matrix.md`). |
| 3 | `docs(mob)` | `docs(mob): outline atomic commit plan for MOB-E8-02 [MOB-E8-02]` | Ghi lộ trình tách nhỏ 18 atomic commits và cổng kiểm chứng (`commit-plan.md`). |
| 4 | `fix(mob)` | `fix(mob): harden sortForTour for non-finite displayOrder and full web helper parity [MOB-E8-02]` | Bảo đảm strict weak ordering cho `displayOrder` hữu hạn / không hữu hạn (`undefined`, `NaN`, `±Infinity`) và bổ sung `moveItem`, `isOrderChanged` (`tourOrder.ts`). |
| 5 | `test(mob)` | `test(mob): cover tourOrder sorting, negative/non-finite orders, tie-breakers and immutability [MOB-E8-02]` | Bộ unit tests chuyên biệt cho `sortForTour`, `moveItem`, `isOrderChanged` (`tourOrder.test.ts`). |
| 6 | `test(mob)` | `test(mob): add dedicated buildGuidedTourSteps tests for ordering, locale stability and outside-room parity [MOB-E8-02]` | Tách và mở rộng unit tests cho `buildGuidedTourSteps` (`buildGuidedTourSteps.test.ts`, `guidedTourSelectors.test.ts`). |
| 7 | `fix(mob)` | `fix(mob): preserve authored exhibit displayOrder through MuseumDisplay into GalleryRoomView tour steps [MOB-E8-02]` | Giữ `displayOrder` gốc từ `PublicRoomExhibitPayload` qua `MuseumDisplay` & `mapRoomDisplays` vào `GalleryRoomView` (`museumTypes.ts`, `gallerySlots.ts`, `GalleryRoomView.tsx`). |
| 8 | `test(mob)` | `test(mob): verify authored displayOrder preservation in publicRoomApi and mapRoomDisplays [MOB-E8-02]` | Kiểm chứng bảo toàn `displayOrder` không tuần tự qua `publicRoomApi` và `mapRoomDisplays` (`publicRoomApi.test.ts`, `gallerySlots.test.ts`). |
| 9 | `refactor(mob)` | `refactor(mob): enforce defensive step cloning and strict typing in guidedTourReducer and selectors [MOB-E8-02]` | Đóng băng `INITIAL_GUIDED_TOUR_STATE`, sao chép mảng `steps`, chuẩn hóa `currentStep` dưới `noUncheckedIndexedAccess` và export `selectGuidedTourMeta` (`guidedTourTypes.ts`, `guidedTourReducer.ts`, `guidedTourSelectors.ts`). |
| 10 | `test(mob)` | `test(mob): expand guidedTourReducer and guidedTourSelectors edge-case coverage [MOB-E8-02]` | Bổ sung test cases biên cho `guidedTourReducer` và `selectGuidedTour` / `selectGuidedTourMeta` (`guidedTourReducer.test.ts`, `guidedTourSelectors.test.ts`). |
| 11 | `refactor(mob)` | `refactor(mob): harden GuidedDwellClock with monotonic clock fallback and callback cleanup [MOB-E8-02]` | Export `DEFAULT_GUIDED_DWELL_MS`, dùng nguồn monotonic `performance.now` động kèm fallback `Date.now`, kẹp `[0, dwellMs]` và giải phóng callback (`guidedDwellClock.ts`). |
| 12 | `test(mob)` | `test(mob): expand GuidedDwellClock tests for monotonic fallback, 0ms boundary and callback disposal [MOB-E8-02]` | Mở rộng unit tests cho `GuidedDwellClock` với fake timers và biên `0 ms` / `-1 ms` (`guidedDwellClock.test.ts`). |
| 13 | `fix(mob)` | `fix(mob): synchronize GuidedTourProvider dwell lifecycle, startDwell guards and synchronous generation token [MOB-E8-02]` | Chặn lệnh no-op xóa nhầm dwell timer, thêm guard `startDwell` khớp web, xử lý đồng bộ `reconcileRoom`/`invalidateRoom` và bộ đếm generation đồng bộ (`GuidedTourProvider.tsx`). |
| 14 | `test(mob)` | `test(mob): add GuidedTourProvider tests for context guard, dwell preservation and reconciliation [MOB-E8-02]` | Kiểm thử toàn diện `GuidedTourProvider` và `useGuidedTour` (`GuidedTourProvider.test.tsx`). |
| 15 | `fix(mob)` | `fix(mob): harden useGuidedCameraTour synchronous stale-callback rejection, single-fire arrival and AppState guards [MOB-E8-02]` | Chặn stale camera callbacks ngay trong cùng tick đồng bộ, đảm bảo `onSelect` bắn 1 lần mỗi lượt đến đích và gia cố `AppState` / `canStart` (`useGuidedCameraTour.ts`). |
| 16 | `test(mob)` | `test(mob): cover full multi-step guided tour progression, pause/resume dwell and stale callbacks [MOB-E8-02]` | Kiểm chứng luồng E2E chạy tự động qua nhiều bước tới `completed`, pause/resume giữ `remainingMs`, single-fire `onSelect` và rapid navigation stale rejection (`useGuidedCameraTour.test.tsx`). |
| 17 | `test(mob)` | `test(mob): cover AppState transitions, blocked destination, room switch and GalleryRoomView displayOrder tour [MOB-E8-02]` | Kiểm chứng `'blocked'`, `AppState` `inactive`/`background`, `isOpen`, `onReady(false)`, room switch/reconcile, unmount và tích hợp `GalleryRoomView` (`useGuidedCameraTour.test.tsx`, `GalleryRoomView.test.tsx`). |
| 18 | `docs(mob)` | `docs(mob): record guided tour hook verification report and commit ledger [MOB-E8-02]` | Hoàn thiện báo cáo kiểm chứng toàn diện, dung lượng Hermes bundle và Commit Ledger kèm SHA thực tế (`verification.md`, `commit-plan.md`). |
