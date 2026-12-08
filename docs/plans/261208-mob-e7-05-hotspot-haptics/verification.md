# Kiểm chứng & Bàn giao — MOB-E7-05

- **Task ID:** `MOB-E7-05`
- **Task branch:** `feat/mob-e7-05-hotspot-haptics`
- **Base commit (`origin/dev`):** `bc66876138d2ece9a64ed37d743f4d8e874014ac`
- **PR đích:** `dev` (1 nhánh độc lập, 1 Pull Request riêng cho `MOB-E7-05`)
- **Acceptance Criteria (WBS):** *Rung nhẹ; tôn trọng reduced motion.*

---

## 1. Kết quả cổng chất lượng tự động

Môi trường chạy: Windows, Node.js `v24.8.0`, Expo SDK `52.0.0`, React Native `0.76.9`, `expo-haptics` `~14.0.1`, Jest `29.7.0`.

### 1.1. So sánh số lượng test trước và sau task

| Thời điểm | Tổng Test Suites | Suites PASS / FAIL / SKIP | Tổng Tests | Tests PASS / FAIL / SKIP | Ghi chú |
| --- | ---: | --- | ---: | --- | --- |
| **Baseline (`bc668761`)** | 81 | `80 PASS / 0 FAIL / 1 SKIP` | 422 | `420 PASS / 0 FAIL / 2 SKIP` | Đo trực tiếp trên `origin/dev` sau `npm ci`. |
| **Sau `MOB-E7-05`** | 82 | `81 PASS / 0 FAIL / 1 SKIP` | 447 | `445 PASS / 0 FAIL / 2 SKIP` | **+1 suite mới (`useReducedMotion.test.tsx`), +25 test mới PASS**. |

> Hai test `SKIP` không đổi so với baseline (`glbValidation.test.ts` và `ArArtifactPlacementView.test.tsx`), do chỉ kích hoạt khi máy có thư mục mẫu cục bộ `back-end/public/media/uploads/models`. Không xóa test cũ, không thêm `.skip` mới.

### 1.2. Kết quả từng lệnh kiểm chứng

| Lệnh kiểm chứng | Kết quả | Chi tiết |
| --- | --- | --- |
| `npm ci --no-audit --no-fund --prefer-offline` | **PASS** | Đồng bộ đầy đủ `1.421` gói từ `mobile/package-lock.json` (gồm `expo-haptics`). |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` lỗi kiểu (`strict: true`, `noUncheckedIndexedAccess: true`). |
| `npm run lint` (`eslint .`) | **PASS** | `0` lỗi, `0` cảnh báo. |
| `npm test -- --runInBand haptics` | **PASS** | `1/1` suite, `10/10` tests PASS (`0.73 s`). |
| `npm test -- --runInBand useSelectionFeedback` | **PASS** | `1/1` suite, `4/4` tests PASS (`0.82 s`). |
| `npm test -- --runInBand useReducedMotion` | **PASS** | `1/1` suite, `6/6` tests PASS (`0.81 s`). |
| `npm test -- --runInBand HotspotStoryPanel` | **PASS** | `1/1` suite, `10/10` tests PASS (`2.95 s`), giữ nguyên iOS/Android live announcements. |
| `npm test -- --runInBand GalleryRoomView` | **PASS** | `1/1` suite, `33/33` tests PASS (`6.97 s`), không warning `act(...)`. |
| `npm test -- --runInBand TouchCameraController` | **PASS** | `1/1` suite, `27/27` tests PASS (`3.12 s`). |
| `npm test -- --runInBand ArExhibitExperienceView` | **PASS** | `1/1` suite, `5/5` tests PASS (`2.70 s`), triệt tiêu hoàn toàn warning `act(...)` cũ. |
| `npm test -- --ci --runInBand` | **PASS** | `81/82` suites PASS (`1` SKIP), `445/447` tests PASS (`2` SKIP), `0` FAIL (`57.18 s`). |

### 1.3. Ngân sách Hermes Bundle (`perf:bundle` / `bundle-budget.json`)

Trên Windows, script `mobile/scripts/bundle-size.mjs` gọi `execFileSync('npx', ...)` gặp giới hạn `spawnSync npx ENOENT` của Win32 (trên runner Ubuntu CI của `.github/workflows/ci.yml` chạy trực tiếp `npx`). Thực hiện xuất bytecode Hermes (`.hbc`) kèm `--dump-sourcemap` bằng cùng lệnh `node node_modules/expo/bin/cli export --platform <platform> --dump-sourcemap` trên cây mã sạch của nhánh hiện tại và đối chiếu `mobile/scripts/bundle-budget.json`:

| Nền tảng | Dung lượng `.hbc` đo được | Ngân sách tối đa (`bundle-budget.json`) | Dư địa còn lại | Kết quả |
| --- | ---: | ---: | ---: | --- |
| **Android** | `3.699.032` byte (`3,53 MiB`) | `4.194.304` byte (`4,00 MiB`) | `495.272` byte | **PASS** |
| **iOS** | `3.700.364` byte (`3,53 MiB`) | `4.194.304` byte (`4,00 MiB`) | `493.940` byte | **PASS** |

---

## 2. Kiểm chứng Runtime Native (Android & iOS)

- **Android Native:** **`ANDROID NATIVE NOT VERIFIED`**
  - Kiểm tra thực tế bằng `adb devices` tại thời điểm thực thi trả về danh sách rỗng (không có thiết bị vật lý Android hoặc phiên emulator đang kết nối).
  - Ngoài ra, APK debug QA cục bộ dựng từ giai đoạn `MOB-E7-02` chưa biên dịch native binary mới chứa `ExpoHaptics` (thêm ở `e32c6d2e`), và trình giả lập Android trên máy tính không có motor rung vật lý (linear actuator) để xác nhận cảm giác xúc giác thực tế. Cần kiểm chứng trên thiết bị Android thật qua bản EAS dev client mới.
- **iOS Native:** **`IOS NATIVE NOT VERIFIED`**
  - Máy phát triển chạy Windows không có macOS/Xcode, iOS Simulator hoặc iPhone thật có Taptic Engine kết nối.

Toàn bộ hợp đồng cầu nối `expo-haptics` (`Haptics.selectionAsync`), `AccessibilityInfo.isReduceMotionEnabled`, sự kiện `reduceMotionChanged` lúc runtime, chuyển động camera `TouchCameraController` và luồng chọn hotspot trên 3D / 2D / `HotspotStoryPanel` / `ArExhibitExperienceView` đã được kiểm chứng tự động đầu-cuối qua Jest + RNTL.

---

## 3. Đối chiếu tiêu chí nghiệm thu (Acceptance Checklist)

- [x] Chọn authored hotspot trong 3D phát rung nhẹ (`selectionAsync`) khi Reduce Motion tắt.
- [x] Bấm Previous / Next trong `HotspotStoryPanel` phát rung nhẹ khi Reduce Motion tắt.
- [x] Chọn authored hotspot trong 2D và AR (`ArExhibitExperienceView`) phát rung nhẹ khi Reduce Motion tắt.
- [x] Khởi tạo deep-link / khôi phục từ AR (`initialHotspotId`), Guided Tour tự chạy (`silent: true`), đóng story, chạm default marker (`isDefault`), chạm trượt, `RECONCILE` AR hoặc refetch dữ liệu KHÔNG phát rung.
- [x] Reselect cùng hotspot trong 3D sau khi hủy focus thủ công phát phản hồi rung nhất quán, lia lại camera và không bắn trùng analytics `onHotspotSelected`.
- [x] Khi OS bật Reduce Motion (`true`), tuyệt đối không phát rung ở mọi bề mặt chọn hotspot (3D, 2D, Story Panel, AR).
- [x] Thay đổi cài đặt Reduce Motion lúc runtime (`reduceMotionChanged`) có hiệu lực ngay lập tức mà không cần restart app hay reload `Canvas`/GLB.
- [x] Lỗi đồng bộ, rejected promise hoặc non-thenable từ `expo-haptics` không bao giờ làm hỏng thao tác chọn hotspot.
- [x] Camera focus (`TouchCameraController`) và UI marker (`ArtifactHotspot3D`) tôn trọng Reduce Motion đồng bộ khi chọn hotspot.
- [x] `typecheck`, `lint`, toàn bộ Jest tests và ngân sách Hermes bundle đều PASS.
- [x] Hồ sơ `docs/plans/261208-mob-e7-05-hotspot-haptics/` đầy đủ (`plan.md`, `commit-plan.md`, `test-matrix.md`, `verification.md`).
- [x] 16 atomic commits độc lập, rõ nghĩa (`≤ 30`), trên nhánh riêng `feat/mob-e7-05-hotspot-haptics` hướng vào `dev`.

---

## 4. Commit Ledger

Base commit (`origin/dev`): `bc66876138d2ece9a64ed37d743f4d8e874014ac`

| No. | SHA | Message | Purpose | Files | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `aba2d97d` | `docs(mob): add MOB-E7-05 audit and haptic architecture plan [MOB-E7-05]` | Ghi kết quả audit baseline `origin/dev`, thiết kế tầng haptic, trigger policy và reduced-motion contract | `docs/plans/261208-mob-e7-05-hotspot-haptics/plan.md` | `git diff --cached --check` | Committed |
| 2 | `b5146770` | `docs(mob): define MOB-E7-05 test matrix and atomic commit plan [MOB-E7-05]` | Xác lập ma trận kiểm thử tự động/native và lộ trình atomic commits | `docs/plans/261208-mob-e7-05-hotspot-haptics/{test-matrix,commit-plan}.md` | `git diff --cached --check` | Committed |
| 3 | `fe993136` | `test(mob): isolate .expo artifacts and auto-reset expo-haptics mock [MOB-E7-05]` | Giới hạn Jest `roots` vào `src`/`app` tránh quét `.expo/` và tự reset mock `expo-haptics` mỗi `afterEach` | `mobile/jest.config.js`, `mobile/jest-setup.ts` | `jest haptics useSelectionFeedback` PASS | Committed |
| 4 | `df9f5561` | `fix(mob): harden triggerSelectionFeedback platform and promise guards [MOB-E7-05]` | Chỉ cho phép `ios`/`android`, hỗ trợ `enabled`, chống lỗi thiếu hàm / non-thenable / sync throw / async reject | `mobile/src/core/haptics/haptics.ts` | `jest haptics` PASS | Committed |
| 5 | `f08c9f3b` | `test(mob): cover iOS/Android parity and non-thenable edge cases in haptics [MOB-E7-05]` | Mở rộng 10 unit tests phủ iOS, Android, web/desktop, `enabled: false`, sync/async/non-thenable errors | `mobile/src/core/haptics/haptics.test.ts` | `10/10` Jest PASS | Committed |
| 6 | `1b7104df` | `fix(mob): prevent stale async overwrite in useReducedMotion [MOB-E7-05]` | Chặn Promise `isReduceMotionEnabled` cũ ghi đè `reduceMotionChanged`, bailout state trùng để triệt tiêu warning `act(...)` | `mobile/src/hooks/useReducedMotion.ts` | `jest useSelectionFeedback` PASS | Committed |
| 7 | `0f82a0c5` | `test(mob): add unit tests for useReducedMotion lifecycle and race safety [MOB-E7-05]` | Tạo suite 6 unit tests cho khởi tạo, runtime toggle, out-of-order race, unmount cleanup và lỗi bridge | `mobile/src/hooks/useReducedMotion.test.tsx` | `6/6` Jest PASS | Committed |
| 8 | `ca4509a2` | `fix(mob): stabilize useSelectionFeedback callback reference across OS toggles [MOB-E7-05]` | Đồng bộ `reducedMotion` qua ref để callback `useCallback` giữ nguyên tham chiếu khi OS đổi trạng thái | `mobile/src/hooks/useSelectionFeedback.ts` | `jest useSelectionFeedback` PASS | Committed |
| 9 | `118cdaaf` | `test(mob): verify useSelectionFeedback runtime toggles and callback stability [MOB-E7-05]` | Kiểm chứng khởi tạo `true`/`false`, tính cố định tham chiếu qua `reduceMotionChanged` và unmount sớm | `mobile/src/hooks/useSelectionFeedback.test.tsx` | `4/4` Jest PASS | Committed |
| 10 | `eba35a77` | `fix(mob): trigger selection feedback on explicit 3D same-hotspot refocus [MOB-E7-05]` | Phát haptic khi visitor chạm lại marker authored hotspot 3D để focus lại camera mà không lặp analytics | `mobile/src/features/scene3d/GalleryRoomView.tsx` | `27/27` `GalleryRoomView` Jest PASS | Committed |
| 11 | `b956e790` | `fix(mob): fire AR hotspot haptics synchronously on authored user selection [MOB-E7-05]` | Gọi haptic đồng bộ trong handler thao tác AR cho authored hotspot (`!isDefault`), bỏ qua `RECONCILE`/close/default | `mobile/src/features/ar/ArExhibitExperienceView.tsx` | `ArExhibitExperienceView` Jest PASS, `0` warning `act(...)` | Committed |
| 12 | `cc25404b` | `test(mob): cover 3D, story panel, reselect, and silent hotspot haptic policies [MOB-E7-05]` | Kiểm thử tích hợp 3D tap, Previous/Next, reselect, `initialHotspotId`, Guided Tour, đóng panel và lỗi haptic | `mobile/src/features/scene3d/GalleryRoomView.test.tsx` | `30/30` `GalleryRoomView` Jest PASS | Committed |
| 13 | `7f069987` | `test(mob): verify 2D hotspot haptics and runtime reduced-motion compliance [MOB-E7-05]` | Kiểm thử tích hợp 2D hotspot haptics, `reducedMotion` 1-frame camera snap, marker tĩnh và runtime `reduceMotionChanged` | `mobile/src/features/scene3d/GalleryRoomView.test.tsx` | `33/33` `GalleryRoomView` Jest PASS | Committed |
| 14 | `7e439dc8` | `test(mob): add AR hotspot reduced-motion, close, and default-marker haptic tests [MOB-E7-05]` | Kiểm thử tích hợp AR cho toggle-off, default marker, `RECONCILE`, `reducedMotion`, runtime toggle và lỗi haptic | `mobile/src/features/ar/ArExhibitExperienceView.test.tsx` | `5/5` `ArExhibitExperienceView` Jest PASS | Committed |
| 15 | `e238bf9e` | `test(mob): tighten AccessibilityInfo listener mock typing for strict tsc [MOB-E7-05]` | Chuẩn hóa ép kiểu mock `AccessibilityInfo.addEventListener` đạt `tsc --noEmit` strict mode | `useReducedMotion.test.tsx`, `useSelectionFeedback.test.tsx`, `GalleryRoomView.test.tsx`, `ArExhibitExperienceView.test.tsx` | `typecheck`, `lint`, full Jest `445` PASS | Committed |
| 16 | *HEAD* | `docs(mob): record MOB-E7-05 verification evidence and commit ledger [MOB-E7-05]` | Lưu bằng chứng kiểm chứng, dung lượng Hermes, trạng thái native và bảng Commit Ledger đầy đủ | `docs/plans/261208-mob-e7-05-hotspot-haptics/{verification,commit-plan}.md` | `git diff --check`, commit count check | Handoff |
