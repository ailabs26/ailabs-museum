# Kiểm chứng & Bàn giao — MOB-E8-01

- **Task ID:** `MOB-E8-01`
- **Epic:** `E8 — Guided Tour` (Phase P4, Story Points: 5, Owner: TV5 — Interaction, A11y & Testing)
- **Task branch:** `feat/mob-e8-01-guided-camera-path`
- **Base commit (`origin/dev`):** `072e426014a4344cedccdcd06d98551f98aa9c9d`
- **PR đích:** `dev` (1 nhánh độc lập, 1 Pull Request riêng cho `MOB-E8-01`)
- **Acceptance Criteria (WBS):** *Test path an toàn như web.*

---

## 1. Kết quả cổng chất lượng tự động

Môi trường chạy: Windows, Node.js `v24.x`, Expo SDK `52.0.0`, React Native `0.76.9`, Three.js `^0.166.1`, Jest `29.7.0`.

### 1.1. So sánh số lượng test trước và sau `MOB-E8-01`

| Thời điểm | Tổng Test Suites | Suites PASS / FAIL / SKIP | Tổng Tests | Tests PASS / FAIL / SKIP | Ghi chú |
| --- | ---: | --- | ---: | --- | --- |
| **Baseline (`072e4260`)** | 87 | `86 PASS / 0 FAIL / 1 SKIP` | 490 | `488 PASS / 0 FAIL / 2 SKIP` | Đo trực tiếp trên `origin/dev` (`museumCamera`: 5, `guidedCameraView`: 10, `guidedCameraPath`: 13). |
| **Sau `MOB-E8-01`** | 87 | `86 PASS / 0 FAIL / 1 SKIP` | 517 | `515 PASS / 0 FAIL / 2 SKIP` | **+27 test hình học & động học mới PASS** (`museumCamera`: 12, `guidedCameraView`: 14, `guidedCameraPath`: 29). |

> Hai test `SKIP` giữ nguyên từ baseline (`glbValidation.test.ts` và `ArArtifactPlacementView.test.tsx`), chỉ kích hoạt khi máy có tệp mẫu GLB cục bộ tại `back-end/public/media/uploads/models`. Không xóa test cũ, không thêm `.skip` mới.

### 1.2. Kết quả chi tiết từng lệnh kiểm chứng

| Lệnh kiểm chứng | Kết quả | Chi tiết |
| --- | --- | --- |
| `npm ci --no-audit --no-fund --prefer-offline` | **PASS** | Đồng bộ sạch `1.421` gói từ `mobile/package-lock.json`. |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` lỗi kiểu (`strict: true`, `noUncheckedIndexedAccess: true`). |
| `npm run lint` (`eslint .`) | **PASS** | `0` lỗi, `0` cảnh báo. |
| `npm test -- --runInBand museumCamera` | **PASS** | `1/1` suite, `12/12` tests PASS (`0.71 s`). |
| `npm test -- --runInBand guidedCameraView` | **PASS** | `1/1` suite, `14/14` tests PASS (`0.74 s`). |
| `npm test -- --runInBand guidedCameraPath` | **PASS** | `1/1` suite, `29/29` tests PASS (`1.83 s`). |
| `npm test -- --runInBand museumCollision` | **PASS** | `1/1` suite, `13/13` tests PASS (`0.81 s`). |
| `npm test -- --runInBand museumNavigation` | **PASS** | `1/1` suite, `8/8` tests PASS (`0.73 s`). |
| `npm test -- --runInBand gallerySlots` | **PASS** | `1/1` suite, `6/6` tests PASS (`0.70 s`). |
| `npm test -- --runInBand TouchCameraController` | **PASS** | `1/1` suite, `27/27` tests PASS (`1.84 s`). |
| `npm test -- --runInBand GalleryRoomView` | **PASS** | `1/1` suite, `33/33` tests PASS (`2.79 s`). |
| `npm test -- --ci --runInBand` | **PASS** | `86/87` suites PASS (`1` SKIP), `515/517` tests PASS (`2` SKIP), `0` FAIL (`16.44 s`). |

### 1.3. Ngân sách Hermes Bundle (`perf:bundle` / `bundle-budget.json`)

Biên dịch bytecode Hermes (`.hbc`) kèm `--dump-sourcemap` cho cả hai nền tảng và đối chiếu trực tiếp với `mobile/scripts/bundle-budget.json`:

| Nền tảng | Dung lượng `.hbc` đo được | Ngân sách tối đa (`bundle-budget.json`) | Dư địa còn lại | Kết quả |
| --- | ---: | ---: | ---: | --- |
| **Android** | `3.706.412` byte (`3,53 MiB`) | `4.194.304` byte (`4,00 MiB`) | `487.892` byte | **PASS** |
| **iOS** | `3.707.732` byte (`3,54 MiB`) | `4.194.304` byte (`4,00 MiB`) | `486.572` byte | **PASS** |

Không thêm bất kỳ thư viện phụ thuộc ngoài nào vào `mobile/package.json`.

---

## 2. Đối chiếu tiêu chí nghiệm thu (Acceptance Checklist)

- [x] Toàn bộ API của `guidedCameraPath` (`GUIDED_MOTION`, `getGuidedDuration`, `getGuidedView`, `roundGuidedPathCorners`, `buildGuidedPath`, `sampleGuidedDistance`, `sampleGuidedPath`, `advanceGuidedTime`) và `museumCamera` (`getExhibitView`, `getOrbitLimit`, `getExhibitOrbitLimit`, `getCameraFramingDistance`) khớp 100% ngữ nghĩa và hằng số vật lý của web.
- [x] Chỉ có một nguồn chân lý duy nhất cho `getGuidedView` giữa `MOB-E7-04` (`guidedCameraView.ts`) và `MOB-E8-01` (`guidedCameraPath.ts` re-export trực tiếp hàm và types, hỗ trợ chữ ký mặc định 2 tham số `aspect = 1.7, fov = 60` giống web).
- [x] Mọi dây cung (`points[i-1] -> points[i]`) và mọi điểm sample theo thời gian (60 Hz & 120 Hz) nằm gọn trong biên phòng và không cắt qua bất kỳ collider nào.
- [x] Bục trống trong phòng `slotted` 5 bục được tính đầy đủ cả khi tránh va chạm hành trình (`getGalleryColliders(displays)`) lẫn khi kiểm tra che khuất tầm nhìn (`getGalleryColliders(displays, display.id)`).
- [x] Vận tốc tại mọi điểm `<= GUIDED_MOTION.speed` (`1.25 m/s`), hai đầu mút có vận tốc `0`, đỉnh nhọn không bo được (`turn > 0.35 rad`) dừng hẳn về `0`, gia tốc tiếp tuyến & vector 3D nằm trong ngưỡng `GUIDED_MOTION.acceleration` (`1.0 m/s^2`).
- [x] Vận tốc tổng hợp 3D (kết hợp bay ngang + đổi cao độ Y theo smoothstep với `getGuidedDuration`) không vượt `GUIDED_MOTION.speed` trên cả màn ngang lẫn màn dọc điện thoại (`0.45`, `0.5625`, `0.75`).
- [x] Bất biến thời gian ở 30 / 60 / 120 FPS (sai số `< 10^{-8} m`), đứng yên khi `running = false`, kẹp delta lớn `<= 0.05 s` khi resume từ background.
- [x] Mọi đầu vào suy biến (`NaN`, `Infinity`, `room` hoặc `colliders` lỗi/đảo cận, `start === end` an toàn hoặc nằm trong vật cản/ngoài tường, quãng đường `1 cm` / `0.1 mm`, phòng bị chặn kín) đều xử lý an toàn, không sinh `NaN` và không rò rỉ tham chiếu mutable.
- [x] `typecheck`, `lint`, toàn bộ `jest --ci --runInBand` (`515` PASS, `0` FAIL) và ngân sách Hermes bundle đều PASS.
- [x] 13 atomic commits độc lập, rõ nghĩa (`<= 30`) kèm bảng Commit Ledger đầy đủ.
- [x] Nhánh `feat/mob-e8-01-guided-camera-path` sạch, sẵn sàng mở Pull Request độc lập vào `dev`.

---

## 3. Ghi chú bàn giao Contract cho `MOB-E8-02` và `MOB-E8-04`

1. **Import chuẩn cho Guided Tour & Camera Controller:**
   - Import toàn bộ primitives chuyển động và góc ngắm từ `mobile/src/features/scene3d/guidedCameraPath.ts`:
     `GUIDED_MOTION`, `getGuidedView`, `buildGuidedPath`, `getGuidedDuration`, `sampleGuidedPath`, `sampleGuidedDistance`, `advanceGuidedTime`, `type GuidedPath`, `type GuidedPathSample`, `type ModelFocusBounds`, `type MuseumCameraView`.
2. **Mẫu tích hợp trong `useFrame` (khi nâng cấp chuyển động quỹ đạo mượt kiểu web `MuseumControls.tsx`):**
   - Lập lộ trình **1 lần duy nhất** khi nhận request mới (`buildGuidedPath` + `getGuidedDuration(path.duration, toY - fromY)`).
   - Trong `useFrame(_, rawDelta)`: cập nhật `elapsed = advanceGuidedTime(elapsed, rawDelta, running)`, tính `progress = duration === 0 ? 1 : Math.min(1, elapsed / duration)`, tra `sample = sampleGuidedPath(path, path.duration * progress)` ($O(\log N)$) và điểm nhìn trước `ahead = sampleGuidedDistance(path, sample.distance + 0.7)` để pha trộn hướng nhìn về hiện vật trong `2 m` cuối cùng với giới hạn tốc độ quay `GUIDED_MOTION.turnSpeed` (`1.3 rad/s`).
   - Toàn bộ 27/27 tests của `TouchCameraController`, 33/33 tests của `GalleryRoomView` và `useGuidedCameraTour` hiện hành trên `dev` đều tương thích 100%.

---

## 4. Commit Ledger

Base commit (`origin/dev`): `072e426014a4344cedccdcd06d98551f98aa9c9d`

| No. | SHA | Message | Purpose | Files | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `38fe9b89` | `docs(mob): audit web-to-mobile guidedCameraPath parity and invariants [MOB-E8-01]` | Ghi kết quả đối chiếu dòng-đối-dòng web ↔ mobile, 8 bất biến hình học/động học và đặc tả xử lý suy biến | `docs/plans/261208-mob-e8-01-guided-camera-path/plan.md` | `git diff --cached --check` | Committed |
| 2 | `ffd5f42a` | `docs(mob): define guided camera path parity and mobile test matrix [MOB-E8-01]` | Thiết lập ma trận test cases parity web (`WP-01..11`) và mobile-specific (`MB-01..08`) | `docs/plans/261208-mob-e8-01-guided-camera-path/test-matrix.md` | `git diff --cached --check` | Committed |
| 3 | `ffcc9fdf` | `docs(mob): outline atomic commit plan for MOB-E8-01 [MOB-E8-01]` | Lập kế hoạch phân tách atomic commits độc lập có kiểm chứng từng bước | `docs/plans/261208-mob-e8-01-guided-camera-path/commit-plan.md` | `git diff --cached --check` | Committed |
| 4 | `81f8a563` | `fix(mob): harden museumCamera framing immutability and export getExhibitOrbitLimit [MOB-E8-01]` | Bảo vệ `getCameraFramingDistance`/`getOrbitLimit`, export `getExhibitOrbitLimit` và clone `bounds.center` | `mobile/src/features/scene3d/museumCamera.ts` | `typecheck`, `lint`, `28/28` Jest PASS | Committed |
| 5 | `7474b021` | `test(mob): expand museumCamera framing and orbit limit edge cases [MOB-E8-01]` | Kiểm thử đủ 6 placeholder shapes, `scale`, portrait `getMuseumFov`, biên góc phòng, immutability & `NaN` | `mobile/src/features/scene3d/museumCamera.test.ts` | `typecheck`, `lint`, `12/12` `museumCamera` PASS | Committed |
| 6 | `df4a1a81` | `refactor(mob): unify single-source getGuidedView defaults and re-exports [MOB-E8-01]` | Hợp nhất chữ ký `getGuidedView` default `aspect = 1.7, fov = 60`, clone tuple và re-export types qua `guidedCameraPath.ts` | `mobile/src/features/scene3d/{guidedCameraView,guidedCameraPath}.ts` | `typecheck`, `lint`, `50/50` Jest PASS | Committed |
| 7 | `33667bca` | `test(mob): cover portrait aspect, single-source parity, and empty-pedestal occlusion in getGuidedView [MOB-E8-01]` | Kiểm chứng đồng nhất tham chiếu hàm, 2-arg defaults, màn dọc `0.45`/`0.5625`/`0.75` và bục trống chắn tầm nhìn | `mobile/src/features/scene3d/guidedCameraView.test.ts` | `typecheck`, `lint`, `14/14` `guidedCameraView` PASS | Committed |
| 8 | `7f272fbb` | `fix(mob): guard room/collider validity and input immutability in buildGuidedPath [MOB-E8-01]` | Chặn `room`/`colliders` không hữu hạn hoặc đảo cận, bảo vệ đoạn 0m/vận tốc 0 và clone điểm đầu vào | `mobile/src/features/scene3d/guidedCameraPath.ts` | `typecheck`, `lint`, `13/13` `guidedCameraPath` PASS | Committed |
| 9 | `43efc295` | `fix(mob): harden guided path sampling, duration, and time advancement against non-finite inputs [MOB-E8-01]` | Chống `NaN`/`Infinity`/chia 0 và rò rỉ tham chiếu trong `getGuidedDuration`, `sampleGuidedDistance`, `sampleGuidedPath`, `advanceGuidedTime` | `mobile/src/features/scene3d/guidedCameraPath.ts` | `typecheck`, `lint`, `13/13` `guidedCameraPath` PASS | Committed |
| 10 | `2e4bca7a` | `test(mob): achieve 100% web parity and coincident unsafe endpoint coverage in guidedCameraPath [MOB-E8-01]` | Kiểm tra dây cung & mẫu 60Hz/120Hz, phục hồi pose gián đoạn, vector acceleration 3D ở 30/60/120 FPS và từ chối `start === end` trong vật cản | `mobile/src/features/scene3d/guidedCameraPath.test.ts` | `typecheck`, `lint`, `20/20` `guidedCameraPath` PASS | Committed |
| 11 | `68b67eb0` | `test(mob): verify hairpin corner stops, sampling boundaries, and immutability [MOB-E8-01]` | Kiểm thử dừng `speed = 0` tại góc nhọn `> 0.35 rad`, mê cung chữ Z/U, biên suy biến lấy mẫu/thời gian và immutability | `mobile/src/features/scene3d/guidedCameraPath.test.ts` | `typecheck`, `lint`, `24/24` `guidedCameraPath` PASS | Committed |
| 12 | `b7a1bbff` | `test(mob): verify multi-step collision-safe tours and 3D speed bounds across 5-slot portrait rooms [MOB-E8-01]` | Kiểm thử tour liên hoàn `S01 -> S05` (đủ bục & phòng thưa có bục trống) và vận tốc tổng hợp 3D trên màn dọc | `mobile/src/features/scene3d/guidedCameraPath.test.ts` | `typecheck`, `lint`, `29/29` `guidedCameraPath` PASS | Committed |
| 13 | *HEAD* | `docs(mob): record guided path parity verification and commit ledger [MOB-E8-01]` | Hoàn thiện hồ sơ `verification.md` và `commit-plan.md` với toàn bộ bằng chứng test, Hermes bundle và SHA thực tế | `docs/plans/261208-mob-e8-01-guided-camera-path/{verification,commit-plan}.md` | Full Jest `515` PASS, Hermes bundle PASS, `git diff --check` | Handoff |
