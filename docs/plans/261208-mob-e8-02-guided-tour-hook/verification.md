# Kiểm chứng & Bàn giao — MOB-E8-02 (`useGuidedCameraTour` Hook & Guided Tour State Machine)

- **Task ID:** `MOB-E8-02`
- **Epic:** `E8 — Guided Tour` (Phase P4, Story Points: 5, Owner: TV5 — Interaction, A11y & Testing)
- **Task branch:** `feat/mob-e8-02-guided-tour-hook`
- **Base commit (`origin/dev`):** `66f65b21f5122152c549303fad3df3e3efffb136`
- **PR đích:** `dev` (1 nhánh độc lập, 1 Pull Request riêng cho `MOB-E8-02`)
- **Acceptance Criteria (WBS):** *Tour chạy qua các bước.*

---

## 1. Kết quả cổng chất lượng tự động

Môi trường chạy: Windows, Node.js `v24.8.0`, Expo SDK `52.0.0`, React Native `0.76.9`, React `18.3.1`, TypeScript `5.7.3`, Jest `29.7.0`.

### 1.1. So sánh số lượng test trước và sau `MOB-E8-02`

| Thời điểm | Tổng Test Suites | Suites PASS / FAIL / SKIP | Tổng Tests | Tests PASS / FAIL / SKIP | Ghi chú |
| --- | ---: | --- | ---: | --- | --- |
| **Baseline (`66f65b21`)** | 87 | `86 PASS / 0 FAIL / 1 SKIP` | 517 | `515 PASS / 0 FAIL / 2 SKIP` | Đo trực tiếp trên `origin/dev` (5 suites trong `features/tour` với 29 tests). |
| **Sau `MOB-E8-02`** | 90 | `89 PASS / 0 FAIL / 1 SKIP` | 546 | `544 PASS / 0 FAIL / 2 SKIP` | **+3 suites mới, +29 tests mới PASS** (`8` suites trong `features/tour` với `55` tests + mở rộng `publicRoomApi`, `gallerySlots`, `GalleryRoomView`). |

> Hai test `SKIP` giữ nguyên từ baseline (`glbValidation.test.ts` và `ArArtifactPlacementView.test.tsx`), chỉ chạy khi có tệp mẫu GLB cục bộ tại `back-end/public/media/uploads/models`. Jest thoát hoàn toàn sạch sẽ sau lượt chạy, **0** cảnh báo `Jest did not exit one second after the test run has completed` (không rò rỉ `setTimeout` hay `AppState` subscription).

### 1.2. Kết quả chi tiết từng lệnh kiểm chứng

| Lệnh kiểm chứng | Kết quả | Chi tiết |
| --- | --- | --- |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` lỗi kiểu (`strict: true`, `noUncheckedIndexedAccess: true`). |
| `npm run lint` (`eslint .`) | **PASS** | `0` lỗi, `0` cảnh báo trên toàn bộ `mobile/`. |
| `npm test -- --runInBand tourOrder` | **PASS** | `1/1` suite, `7/7` tests PASS (`0.70 s`). |
| `npm test -- --runInBand buildGuidedTourSteps` | **PASS** | `1/1` suite, `4/4` tests PASS (`0.72 s`). |
| `npm test -- --runInBand guidedTourReducer` | **PASS** | `1/1` suite, `18/18` tests PASS (`0.72 s`). |
| `npm test -- --runInBand guidedTourSelectors` | **PASS** | `1/1` suite, `3/3` tests PASS (`0.71 s`). |
| `npm test -- --runInBand guidedDwellClock` | **PASS** | `1/1` suite, `7/7` tests PASS (`0.72 s`). |
| `npm test -- --runInBand GuidedTourProvider` | **PASS** | `1/1` suite, `4/4` tests PASS (`0.86 s`). |
| `npm test -- --runInBand useGuidedCameraTour` | **PASS** | `1/1` suite, `8/8` tests PASS (`0.81 s`). |
| `npm test -- --runInBand GuidedTourBar` | **PASS** | `1/1` suite, `4/4` tests PASS (`1.83 s`). |
| `npm test -- --runInBand publicRoomApi` | **PASS** | `1/1` suite, `7/7` tests PASS (`0.88 s`). |
| `npm test -- --runInBand TouchCameraController` | **PASS** | `1/1` suite, `27/27` tests PASS (`1.74 s`). |
| `npm test -- --runInBand GalleryRoomView` | **PASS** | `1/1` suite, `34/34` tests PASS (`2.96 s`). |
| `npm test -- --ci --runInBand` | **PASS** | `89/90` suites PASS (`1` SKIP), `544/546` tests PASS (`2` SKIP), `0` FAIL (`16.45 s`). |

### 1.3. Ngân sách Hermes Bundle (`expo export --dump-sourcemap` / `bundle-budget.json`)

Biên dịch bytecode Hermes (`.hbc`) kèm `--dump-sourcemap` cho cả hai nền tảng và đối chiếu trực tiếp với `mobile/scripts/bundle-budget.json` (trên Windows với Node.js `v24.8.0`, `scripts/bundle-size.mjs` gọi `execFileSync('npx', ...)` không kèm hậu tố `.cmd` nên đo trực tiếp qua `npx expo export --platform <platform> --dump-sourcemap` theo đúng logic của script mà không sửa tệp ngoài scope):

| Nền tảng | Dung lượng `.hbc` đo được | Ngân sách tối đa (`bundle-budget.json`) | Dư địa còn lại | Kết quả |
| --- | ---: | ---: | ---: | --- |
| **Android** | `3.709.524` byte (`3,54 MiB`) | `4.194.304` byte (`4,00 MiB`) | `484.780` byte | **PASS** |
| **iOS** | `3.710.812` byte (`3,54 MiB`) | `4.194.304` byte (`4,00 MiB`) | `483.492` byte | **PASS** |

Không thêm bất kỳ thư viện phụ thuộc ngoài nào vào `mobile/package.json`.

---

## 2. Bảng đối chiếu Parity Web ↔ Mobile

| Hạng mục | Web (`front-end/src/`) | Mobile (`mobile/src/features/tour/` & `scene3d/`) | Trạng thái Parity |
| --- | --- | --- | --- |
| Thứ tự bước tour (`sortForTour`, `buildGuidedTourSteps`) | Sắp theo `displayOrder` tăng dần rồi `id`; giữ cả hiện vật ngoài biên phòng để 3D báo `'blocked'` đồng bộ số bước với 2D. | Cùng quy tắc `displayOrder` rồi `id`, mở rộng an toàn strict weak ordering cho giá trị không hữu hạn (`undefined`, `NaN`, `±Infinity`); bảo toàn `displayOrder` gốc từ `PublicRoomExhibitPayload` $\to$ `MuseumDisplay` $\to$ `GalleryRoomView`. | **100% Parity + Hardened** |
| Máy trạng thái thuần (`museumReducer` vs `guidedTourReducer`) | `START`, `PAUSE`, `RESUME`, `NEXT`, `PREVIOUS`, `GO_TO`, `RECONCILE_ROOM`, `INVALIDATE_ROOM`, `EXIT`. | Khớp 1:1 mọi chuyển trạng thái và fallback khi gỡ hiện vật; bổ sung sao chép phòng thủ `steps` và đóng băng `INITIAL_GUIDED_TOUR_STATE`. | **100% Parity + Hardened** |
| Selectors (`selectGuidedTour`) | `{ status, steps, currentStep, currentIndex, total, progress, canNext, canPrevious }`. | Khớp 1:1 kiểu trả về (`currentStep: GuidedTourStep \| null`), kèm `selectGuidedTourMeta` cho các cờ trạng thái/phòng dẫn xuất. | **100% Parity** |
| Đồng hồ ngắm (`GuidedDwellClock`) | `15.000 ms`, `performance.now()`, giữ `remainingMs` qua `pause`/`start(sameKey)`, tăng `generation` chặn callback cũ. | `DEFAULT_GUIDED_DWELL_MS = 15_000`, đọc động `globalThis.performance?.now() ?? Date.now()`, kẹp `[0, dwellMs]` và giải phóng tham chiếu callback khi `pause`/`reset`/`dispose`. | **100% Parity + RN/Hermes Safe** |
| Provider (`MuseumProvider` vs `GuidedTourProvider`) | Hủy/reset/pause đồng bộ theo hành động thực tế; `startDwell` kiểm tra `running` + khớp `currentStep`; giữ dwell khi reorder cùng `currentStep`. | Ánh xạ qua `guidedTourReducer(liveStateRef.current, action)`: chặn mọi lệnh no-op xóa nhầm timer, guard `startDwell` khớp web, cấp generation token đồng bộ cùng tick. | **100% Parity + Same-Tick Safe** |
| Hook camera & Vòng đời nền (`useGuidedCameraTour`) | `document.hidden` (`visibilitychange`) pause tour & chặn auto-next khi tab ẩn; `isOpen`, `ready`, `isCurrent`, `'arrived'`/`'blocked'`. | Thay `document.hidden` bằng React Native `AppState` (`'inactive'`, `'background'`), đồng bộ `sceneActive && viewMode === '3d'`, dedup `onSelect` mỗi lần đến đích và chặn stale callback ngay trong cùng tick đồng bộ. | **100% Semantic Parity for RN** |

---

## 3. Đối chiếu tiêu chí nghiệm thu (Acceptance Checklist)

- [x] Tour khởi chạy được khi phòng có hiện vật (`canStart === true`), `isOpen === true`, camera `ready === true` và `AppState` đang ở tiền cảnh.
- [x] Danh sách bước tour tuân thủ đúng `displayOrder` tác giả cấu hình từ CMS (kèm tie-breaker `id` như web), không bị `GalleryRoomView` ghi đè theo chỉ số mảng.
- [x] Tour tự động đi tuần tự qua từng bước (`moving` $\to$ `viewing` $\to$ 15s dwell $\to$ bước kế tiếp $\to \dots \to$ `completed`).
- [x] `Previous`, `Next`, `Pause`, `Resume`, `GoTo`, `Exit` chuyển trạng thái chính xác như web.
- [x] Tạm dừng trong lúc đang `viewing` bảo toàn đúng phần thời gian dwell còn lại của bước đó khi `resume` và đến đích lại.
- [x] Stale camera callbacks (`onResult`, `onMoving` của request cũ) bị loại bỏ hoàn toàn qua `isCurrent` ngay trong cùng tick đồng bộ.
- [x] Bước bị chắn (`'blocked'`) cập nhật `phase === 'blocked'`, đồng bộ `onSelect` an toàn, không tự chạy dwell auto-advance và vẫn cho phép điều hướng thủ công sang bước kế.
- [x] Đưa app xuống nền (`AppState` `inactive` / `background`), tắt 3D (`isOpen = false`) hoặc mất `ready` tự động tạm dừng tour ngay lập tức; hết hạn dwell đúng lúc ở nền chỉ `pause()` chứ không `next()`.
- [x] Đổi sang phòng khác tự động `exit()` tour cũ; refetch cùng phòng tự động `reconcileRoom` giữ đúng hiện vật đang xem.
- [x] Không rò rỉ timer hay `AppState` listener sau khi unmount.
- [x] `typecheck`, `lint`, toàn bộ `jest --ci --runInBand` (`544` PASS, `0` FAIL) và ngân sách Hermes bundle đều PASS.
- [x] 19 atomic commits độc lập, rõ nghĩa (`<= 30`) kèm Commit Ledger đầy đủ.
- [x] Nhánh `feat/mob-e8-02-guided-tour-hook` sạch, sẵn sàng mở Pull Request độc lập vào `dev`.

---

## 4. Ghi chú tích hợp cho `MOB-E8-03`, `MOB-E8-04` và `MOB-E14-04`

- **`GuidedTourBar` (`MOB-E8-03`):** Tương thích 100% với `GuidedTourController` mà không cần đổi prop hay mock nào; nhận trực tiếp `phase` (`idle` | `moving` | `viewing` | `blocked` | `paused` | `completed`), `ready`, `canStart`, `start`, `pause` và `tour`.
- **`TouchCameraController` & Đồng bộ chọn hiện vật/hotspot (`MOB-E8-04`):** `camera.isCurrent(req)` phản hồi `false` ngay trong cùng tick đồng bộ khi người dùng chạm màn hình (`onManual()`), chọn thẻ hiện vật/hotspot, hoặc bấm `Next` / `Previous` / `Exit`, ngăn chặn hoàn toàn hiện tượng frame R3F cuối ghi đè pose hoặc chọn lại hiện vật cũ.
- **Maestro E2E (`MOB-E14-04`):** Toàn bộ luồng 3D $\to$ hotspot $\to$ guided tour trong `GalleryRoomView` có trạng thái live region ổn định (`{current}/{total} hiện vật · {phase}`), không tự resume ngầm sau khi người dùng mở hotspot story hoặc quay về từ background/AR.

---

## 5. Commit Ledger

Base commit (`origin/dev`): `66f65b21f5122152c549303fad3df3e3efffb136`

| No. | SHA | Message | Purpose | Files | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `bca5a6e8` | `docs(mob): audit guided tour state machine and RN lifecycle parity [MOB-E8-02]` | Ghi báo cáo audit baseline `66f65b21`, 6 sai lệch phát hiện và thiết kế state machine/RN lifecycle | `docs/plans/261208-mob-e8-02-guided-tour-hook/plan.md` | `git diff --cached --check` | Committed |
| 2 | `cb7db117` | `docs(mob): define guided tour hook and state machine test matrix [MOB-E8-02]` | Thiết lập ma trận test cases `TO`, `BS`, `RD`, `SL`, `DC`, `PR`, `HK`, `GR` | `docs/plans/261208-mob-e8-02-guided-tour-hook/test-matrix.md` | `git diff --cached --check` | Committed |
| 3 | `852f4072` | `docs(mob): outline atomic commit plan for MOB-E8-02 [MOB-E8-02]` | Lập kế hoạch phân tách atomic commits độc lập | `docs/plans/261208-mob-e8-02-guided-tour-hook/commit-plan.md` | `git diff --cached --check` | Committed |
| 4 | `41277fa2` | `fix(mob): harden sortForTour for non-finite displayOrder and full web helper parity [MOB-E8-02]` | Bảo đảm strict weak ordering cho `displayOrder` hữu hạn / không hữu hạn và bổ sung `moveItem`, `isOrderChanged` | `mobile/src/features/tour/tourOrder.ts` | `typecheck`, `lint`, `3/3` Jest PASS | Committed |
| 5 | `584b94ec` | `test(mob): cover tourOrder sorting, negative/non-finite orders, tie-breakers and immutability [MOB-E8-02]` | Kiểm thử `sortForTour`, `moveItem`, `isOrderChanged` | `mobile/src/features/tour/tourOrder.test.ts` | `typecheck`, `lint`, `7/7` `tourOrder` PASS | Committed |
| 6 | `4ffc6488` | `test(mob): add dedicated buildGuidedTourSteps tests for ordering, locale stability and outside-room parity [MOB-E8-02]` | Kiểm thử `buildGuidedTourSteps` cho phòng rỗng, thứ tự CMS, locale và `isOutsideRoom` | `mobile/src/features/tour/buildGuidedTourSteps.test.ts` | `typecheck`, `lint`, `4/4` `buildGuidedTourSteps` PASS | Committed |
| 7 | `01c67d60` | `fix(mob): preserve authored exhibit displayOrder through MuseumDisplay into GalleryRoomView tour steps [MOB-E8-02]` | Bảo toàn `displayOrder` từ payload qua `MuseumDisplay` & `mapRoomDisplays` vào `GalleryRoomView` | `mobile/src/features/scene3d/{museumTypes,gallerySlots,GalleryRoomView}.ts*` | `typecheck`, `lint`, `45/45` Jest PASS | Committed |
| 8 | `36eaad94` | `test(mob): verify authored displayOrder preservation in publicRoomApi and mapRoomDisplays [MOB-E8-02]` | Kiểm chứng giữ nguyên `displayOrder` không tuần tự từ API qua `mapRoomDisplays` | `mobile/src/features/scene3d/{publicRoomApi,gallerySlots}.test.ts` | `typecheck`, `lint`, `14/14` Jest PASS | Committed |
| 9 | `ebfaf189` | `refactor(mob): enforce defensive step cloning and strict typing in guidedTourReducer and selectors [MOB-E8-02]` | Đóng băng state mặc định, clone mảng `steps`, thu hẹp `currentStep` và export `selectGuidedTourMeta` | `mobile/src/features/tour/{guidedTourTypes,guidedTourReducer,guidedTourSelectors}.ts` | `typecheck`, `lint`, `24/24` Jest PASS | Committed |
| 10 | `f13b353d` | `test(mob): expand guidedTourReducer and guidedTourSelectors edge-case coverage [MOB-E8-02]` | Kiểm thử cô lập mutation, chèn bước trước hiện vật đang xem, đổi `roomSlug` và mọi cờ selector | `mobile/src/features/tour/{guidedTourReducer,guidedTourSelectors}.test.ts` | `typecheck`, `lint`, `21/21` Jest PASS | Committed |
| 11 | `a780caf8` | `refactor(mob): harden GuidedDwellClock with monotonic clock fallback and callback cleanup [MOB-E8-02]` | Export `DEFAULT_GUIDED_DWELL_MS`, đọc động `performance.now` / `Date.now`, kẹp `[0, dwellMs]` và xóa callback | `mobile/src/features/tour/guidedDwellClock.ts` | `typecheck`, `lint`, `5/5` Jest PASS | Committed |
| 12 | `c846ccb1` | `test(mob): expand GuidedDwellClock tests for monotonic fallback, 0ms boundary and callback disposal [MOB-E8-02]` | Kiểm thử chính xác `1 ms`, đa chu kỳ pause/resume, cận biên `0 ms`, đổi `stepKey` và fallback clock | `mobile/src/features/tour/guidedDwellClock.test.ts` | `typecheck`, `lint`, `7/7` `guidedDwellClock` PASS | Committed |
| 13 | `92f3f8c5` | `fix(mob): synchronize GuidedTourProvider dwell lifecycle, startDwell guards and synchronous generation token [MOB-E8-02]` | Chặn lệnh no-op xóa nhầm timer, guard `startDwell` khớp web và cấp generation token đồng bộ | `mobile/src/features/tour/GuidedTourProvider.tsx` | `typecheck`, `lint`, `78/78` Jest PASS | Committed |
| 14 | `52fba577` | `test(mob): add GuidedTourProvider tests for context guard, dwell preservation and reconciliation [MOB-E8-02]` | Kiểm thử `GuidedTourProvider` và `useGuidedTour` | `mobile/src/features/tour/GuidedTourProvider.test.tsx` | `typecheck`, `lint`, `4/4` `GuidedTourProvider` PASS | Committed |
| 15 | `7d272d87` | `fix(mob): harden useGuidedCameraTour synchronous stale-callback rejection, single-fire arrival and AppState guards [MOB-E8-02]` | Chặn stale callbacks cùng tick, dedup `onSelect` mỗi lần đến đích và kiểm tra `AppState` / `canStart` | `mobile/src/features/tour/useGuidedCameraTour.ts` | `typecheck`, `lint`, `109/109` Jest PASS | Committed |
| 16 | `46aba0bc` | `test(mob): cover full multi-step guided tour progression, pause/resume dwell and stale callbacks [MOB-E8-02]` | Kiểm thử gating `start()`, luồng E2E 3 bước tới `completed`, pause/resume 9s còn lại và rapid navigation | `mobile/src/features/tour/useGuidedCameraTour.test.tsx` | `typecheck`, `lint`, `5/5` `useGuidedCameraTour` PASS | Committed |
| 17 | `d322a23a` | `test(mob): cover AppState transitions, blocked destination, room switch and unmount cleanup [MOB-E8-02]` | Kiểm thử `'blocked'`, `AppState` `inactive`/`background`, `!isOpen`, `onReady(false)`, đổi phòng và unmount | `mobile/src/features/tour/useGuidedCameraTour.test.tsx` | `typecheck`, `lint`, `8/8` `useGuidedCameraTour` PASS | Committed |
| 18 | `5af28139` | `test(mob): verify GalleryRoomView guided tour progression in authored displayOrder and blocked fallback [MOB-E8-02]` | Kiểm thử tích hợp `GalleryRoomView` chạy tour theo `displayOrder` CMS trên mảng chưa sort + bước `'blocked'` | `mobile/src/features/scene3d/GalleryRoomView.test.tsx` | `typecheck`, `lint`, `34/34` `GalleryRoomView` PASS | Committed |
| 19 | *HEAD* | `docs(mob): record guided tour hook verification report and commit ledger [MOB-E8-02]` | Hoàn thiện hồ sơ `verification.md` và `commit-plan.md` với toàn bộ bằng chứng kiểm chứng và SHA thực tế | `docs/plans/261208-mob-e8-02-guided-tour-hook/{verification,commit-plan}.md` | Full Jest `544` PASS, Hermes bundle PASS, `git diff --check` | Handoff |
