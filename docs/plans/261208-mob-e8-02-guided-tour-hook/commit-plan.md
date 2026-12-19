# Kế hoạch & Sổ cái Atomic Commits — MOB-E8-02

- **Task ID:** `MOB-E8-02`
- **Task branch:** `feat/mob-e8-02-guided-tour-hook`
- **Base commit (`origin/dev`):** `66f65b21f5122152c549303fad3df3e3efffb136`
- **PR đích:** `dev` (1 nhánh độc lập, 1 Pull Request riêng cho `MOB-E8-02`, tách biệt hoàn toàn với `MOB-E7-05` và `MOB-E8-01`)
- **Giới hạn:** Tối đa 30 atomic commits; thực tế thực hiện **19 atomic commits** độc lập, mỗi commit mang đúng 1 mục đích rõ nghĩa, vượt qua `git diff --cached --check`, `typecheck`, `lint` và Jest trước khi ghi nhận.

---

## Danh sách 19 Atomic Commits thực tế

| No. | SHA | Loại | Mục đích commit | Tệp thay đổi |
| --- | --- | --- | --- | --- |
| 1 | `bca5a6e8` | `docs(mob)` | Báo cáo audit đối chiếu dòng-đối-dòng giữa web và mobile, 6 sai lệch phát hiện, bảng chuyển trạng thái `guidedTourReducer` và máy pha `GuidedTourPhase` | `docs/plans/261208-mob-e8-02-guided-tour-hook/plan.md` |
| 2 | `cb7db117` | `docs(mob)` | Thiết lập ma trận kiểm thử toàn diện `TO`, `BS`, `RD`, `SL`, `DC`, `PR`, `HK`, `GR` | `docs/plans/261208-mob-e8-02-guided-tour-hook/test-matrix.md` |
| 3 | `852f4072` | `docs(mob)` | Phác thảo lộ trình chia nhỏ atomic commits và cổng kiểm chứng cho `MOB-E8-02` | `docs/plans/261208-mob-e8-02-guided-tour-hook/commit-plan.md` |
| 4 | `41277fa2` | `fix(mob)` | Gia cố `sortForTour` bảo đảm strict weak ordering cho `displayOrder` hữu hạn / không hữu hạn (`undefined`, `NaN`, `±Infinity`) và bổ sung `moveItem`, `isOrderChanged` | `mobile/src/features/tour/tourOrder.ts` |
| 5 | `584b94ec` | `test(mob)` | Bộ unit tests chuyên biệt cho `sortForTour` (âm/0/dương, tie-break `id`, không hữu hạn, bất biến), `moveItem` và `isOrderChanged` | `mobile/src/features/tour/tourOrder.test.ts` |
| 6 | `4ffc6488` | `test(mob)` | Bộ unit tests chuyên biệt cho `buildGuidedTourSteps` (phòng rỗng, thứ tự CMS, không hữu hạn, ổn định locale và giữ `isOutsideRoom` cho parity `'blocked'`) | `mobile/src/features/tour/buildGuidedTourSteps.test.ts` |
| 7 | `01c67d60` | `fix(mob)` | Bảo toàn `displayOrder` tác giả cấu hình từ `PublicRoomExhibitPayload` qua `MuseumDisplay` & `mapRoomDisplays` vào `GalleryRoomView` thay vì ghi đè bằng `index` | `mobile/src/features/scene3d/{museumTypes,gallerySlots,GalleryRoomView}.ts*` |
| 8 | `36eaad94` | `test(mob)` | Kiểm chứng bảo toàn `displayOrder` không tuần tự qua `publicRoomApi.detail` và `mapRoomDisplays` | `mobile/src/features/scene3d/{publicRoomApi,gallerySlots}.test.ts` |
| 9 | `ebfaf189` | `refactor(mob)` | Đóng băng `INITIAL_GUIDED_TOUR_STATE`, clone phòng thủ mảng `steps` trong reducer, chuẩn hóa `currentStep` dưới `noUncheckedIndexedAccess` và export `selectGuidedTourMeta` | `mobile/src/features/tour/{guidedTourTypes,guidedTourReducer,guidedTourSelectors}.ts` |
| 10 | `f13b353d` | `test(mob)` | Mở rộng unit tests cho `guidedTourReducer` (cô lập mutation, chèn hiện vật lên trước, đổi `roomSlug`) và `selectGuidedTour` / `selectGuidedTourMeta` | `mobile/src/features/tour/{guidedTourReducer,guidedTourSelectors}.test.ts` |
| 11 | `a780caf8` | `refactor(mob)` | Gia cố `GuidedDwellClock`: export `DEFAULT_GUIDED_DWELL_MS`, đọc động monotonic `performance.now` kèm fallback `Date.now`, kẹp `[0, dwellMs]` và giải phóng callback | `mobile/src/features/tour/guidedDwellClock.ts` |
| 12 | `c846ccb1` | `test(mob)` | Mở rộng unit tests `GuidedDwellClock`: chính xác `1 ms`, đa chu kỳ pause/resume, cận biên `0 ms`, đổi `stepKey`, cập nhật callback sống và fallback clock | `mobile/src/features/tour/guidedDwellClock.test.ts` |
| 13 | `92f3f8c5` | `fix(mob)` | Đồng bộ `GuidedTourProvider`: chặn lệnh no-op xóa nhầm dwell timer, thêm guard `startDwell` khớp web, hủy/bảo toàn đồng bộ khi `reconcileRoom`/`invalidateRoom` và cấp generation token đồng bộ | `mobile/src/features/tour/GuidedTourProvider.tsx` |
| 14 | `52fba577` | `test(mob)` | Bộ unit tests chuyên biệt cho `GuidedTourProvider` và `useGuidedTour` (context guard, bảo toàn dwell khi reorder/pause, lệnh no-op, guard `startDwell`, unmount) | `mobile/src/features/tour/GuidedTourProvider.test.tsx` |
| 15 | `7d272d87` | `fix(mob)` | Gia cố `useGuidedCameraTour`: chặn stale camera callbacks ngay trong cùng tick đồng bộ, đảm bảo `onSelect` bắn đúng 1 lần mỗi lượt đến đích và kiểm tra chặt `AppState` / `canStart` | `mobile/src/features/tour/useGuidedCameraTour.ts` |
| 16 | `46aba0bc` | `test(mob)` | Kiểm chứng gating `start()`, luồng E2E chạy tự động qua đủ 3 bước tới `completed`, pause/resume giữ đúng `9.000 ms` còn lại, dedup `onResult` + `onMoving` replan và rapid navigation stale rejection | `mobile/src/features/tour/useGuidedCameraTour.test.tsx` |
| 17 | `d322a23a` | `test(mob)` | Kiểm chứng đích `'blocked'`, vòng đời `AppState` (`inactive`/`background` & hết hạn dwell dưới nền), `isOpen=false`, `onReady(false)`, refetch/đổi phòng và dọn sạch listener khi unmount | `mobile/src/features/tour/useGuidedCameraTour.test.tsx` |
| 18 | `5af28139` | `test(mob)` | Kiểm thử tích hợp hồi quy `GalleryRoomView`: chạy Guided Tour theo đúng `displayOrder` CMS trên mảng chưa sort, tự chuyển bước sau `15s` dwell và xử lý bước `'blocked'` ngoài biên phòng | `mobile/src/features/scene3d/GalleryRoomView.test.tsx` |
| 19 | *HEAD* | `docs(mob)` | Ghi hồ sơ kết quả kiểm chứng toàn diện, bảng đối chiếu parity Web ↔ Mobile, dung lượng Hermes bundle và Commit Ledger bàn giao | `docs/plans/261208-mob-e8-02-guided-tour-hook/{verification,commit-plan}.md` |

Xem bằng chứng kiểm chứng đầy đủ tại [`verification.md`](./verification.md).
