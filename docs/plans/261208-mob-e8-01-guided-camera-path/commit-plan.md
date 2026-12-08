# Kế hoạch Atomic Commits — MOB-E8-01

- **Task ID:** `MOB-E8-01`
- **Task branch:** `feat/mob-e8-01-guided-camera-path`
- **Base commit (`origin/dev`):** `072e426014a4344cedccdcd06d98551f98aa9c9d`
- **PR đích:** `dev` (1 nhánh độc lập, 1 Pull Request riêng cho `MOB-E8-01`)
- **Giới hạn:** Tối đa 30 atomic commits; mỗi commit giải quyết đúng một đơn vị thay đổi độc lập, biên dịch sạch (`tsc --noEmit`), sạch ESLint và PASS toàn bộ targeted Jest tests trước khi commit.

---

## Lộ trình Atomic Commits dự kiến

| No. | Loại | Thông điệp dự kiến | Mục đích & Tệp thay đổi | Kiểm chứng trước commit |
| --- | --- | --- | --- | --- |
| 1 | `docs(mob)` | `docs(mob): audit web-to-mobile guidedCameraPath parity and invariants [MOB-E8-01]` | Báo cáo audit dòng-đối-dòng giữa web và mobile, bất biến hình học/động học và đặc tả xử lý suy biến (`plan.md`). | `git diff --cached --check` |
| 2 | `docs(mob)` | `docs(mob): define guided camera path test matrix and atomic commit plan [MOB-E8-01]` | Xác lập ma trận kiểm thử parity web + mobile (`test-matrix.md`) và lộ trình chia nhỏ atomic commits (`commit-plan.md`). | `git diff --cached --check` |
| 3 | `fix(mob)` | `fix(mob): harden museumCamera framing immutability and export getExhibitOrbitLimit [MOB-E8-01]` | Bổ sung `getExhibitOrbitLimit` đồng bộ contract, bảo vệ `getOrbitLimit`/`getCameraFramingDistance` trước tham số không hữu hạn và clone `bounds.center` tránh rò rỉ tham chiếu trong `museumCamera.ts`. | `typecheck`, `lint`, `jest museumCamera` |
| 4 | `test(mob)` | `test(mob): expand museumCamera framing and orbit limit edge-case tests [MOB-E8-01]` | Kiểm thử đủ 6 `ExhibitPlaceholderShape`, custom `scale`, portrait FOV, biên tường/trần, immutability và đầu vào không hữu hạn trong `museumCamera.test.ts`. | `typecheck`, `lint`, `jest museumCamera` |
| 5 | `refactor(mob)` | `refactor(mob): unify single-source getGuidedView defaults and re-exports [MOB-E8-01]` | Chuẩn hóa chữ ký `getGuidedView` với default `aspect = 1.7, fov = 60` khớp 1:1 với web, clone tuple kết quả và re-export đầy đủ hàm + types từ `guidedCameraPath.ts`. | `typecheck`, `lint`, `jest guidedCameraView guidedCameraPath` |
| 6 | `test(mob)` | `test(mob): cover portrait mobile aspect, single-source parity, and empty-pedestal occlusion in getGuidedView [MOB-E8-01]` | Kiểm chứng đồng nhất nguồn chân lý `getGuidedView`, gọi default 2 tham số, tỷ lệ màn dọc `0.45`/`0.5625`/`0.75` với `getMuseumFov`, che khuất bởi bục trống và immutability trong `guidedCameraView.test.ts`. | `typecheck`, `lint`, `jest guidedCameraView` |
| 7 | `fix(mob)` | `fix(mob): guard room/collider validity and input immutability in roundGuidedPathCorners and buildGuidedPath [MOB-E8-01]` | Xác thực `room` và `colliders` hữu hạn/hợp lệ (chặn hộp `NaN` hoặc đảo cận), bảo vệ đoạn 0m / tốc độ 0 và tách rời hoàn toàn tham chiếu điểm đầu vào trong `guidedCameraPath.ts`. | `typecheck`, `lint`, `jest guidedCameraPath` |
| 8 | `fix(mob)` | `fix(mob): harden guided path sampling, duration, and time advancement against non-finite inputs [MOB-E8-01]` | Chống `NaN`/`Infinity`/chia 0 và rò rỉ tham chiếu trong `getGuidedDuration`, `sampleGuidedDistance`, `sampleGuidedPath` và `advanceGuidedTime`. | `typecheck`, `lint`, `jest guidedCameraPath` |
| 9 | `test(mob)` | `test(mob): achieve 100% web parity and coincident unsafe endpoint coverage in guidedCameraPath [MOB-E8-01]` | Nâng cấp `assertSafe` lên 120 Hz + kiểm tra đầu mút tốc độ `0`, bổ sung test phục hồi pose gián đoạn, vector acceleration 3D ở 30/60/120 FPS và từ chối `start === end` nằm trong vật cản / ngoài tường. | `typecheck`, `lint`, `jest guidedCameraPath` |
| 10 | `test(mob)` | `test(mob): verify corner rounding fallback, U-turn hairpin stops, and degenerate input immutability [MOB-E8-01]` | Kiểm thử hành lang chữ U/Z có góc cua gắt `> 0.35 rad` bắt buộc dừng về `0`, biên `sampleGuidedDistance`/`sampleGuidedPath`/`advanceGuidedTime`/`getGuidedDuration` và tính bất biến tham chiếu. | `typecheck`, `lint`, `jest guidedCameraPath` |
| 11 | `test(mob)` | `test(mob): verify multi-step collision-safe tours and 3D speed bounds across 5-slot portrait rooms [MOB-E8-01]` | Kiểm chứng hành trình đi vòng liên hoàn `S01 -> S02 -> S03 -> S04 -> S05` trên màn hình dọc điện thoại (cả phòng đủ 5 hiện vật lẫn phòng thưa có bục trống) và giới hạn vận tốc tổng hợp 3D. | `typecheck`, `lint`, `jest guidedCameraPath` |
| 12 | `docs(mob)` | `docs(mob): record MOB-E8-01 parity verification evidence and commit ledger [MOB-E8-01]` | Chạy toàn bộ cổng chất lượng (`typecheck`, `lint`, full Jest, Hermes bundle size) và ghi hồ sơ `verification.md` kèm bảng Commit Ledger SHA thực tế. | Full quality gates + `git diff --check` |

> Lộ trình có thể tách thêm commit nhỏ hơn nếu phát hiện bước sửa độc lập trong quá trình thực thi, luôn đảm bảo tổng số commit `<= 30`. Bảng Commit Ledger chính thức với SHA thực tế được ghi tại [`verification.md`](./verification.md).
