# Kế hoạch Atomic Commits — MOB-E8-01

- **Task ID:** `MOB-E8-01`
- **Task branch:** `feat/mob-e8-01-guided-camera-path`
- **Base commit (`origin/dev`):** `072e426014a4344cedccdcd06d98551f98aa9c9d`
- **PR đích:** `dev` (1 nhánh độc lập, 1 Pull Request riêng cho `MOB-E8-01`, tách biệt với `MOB-E7-05` và `MOB-E8-02`)
- **Giới hạn:** Tối đa 30 atomic commits; thực tế thực hiện **13 atomic commits** độc lập, mỗi commit mang đúng 1 mục đích rõ nghĩa, vượt qua `git diff --cached --check`, `typecheck`, `lint` và Jest trước khi ghi nhận.

---

## Danh sách 13 Atomic Commits thực tế

| No. | SHA | Loại | Mục đích commit | Tệp thay đổi |
| --- | --- | --- | --- | --- |
| 1 | `38fe9b89` | `docs(mob)` | Báo cáo audit dòng-đối-dòng giữa web và mobile, bất biến hình học/động học và đặc tả xử lý suy biến | `docs/plans/261208-mob-e8-01-guided-camera-path/plan.md` |
| 2 | `ffd5f42a` | `docs(mob)` | Ma trận kiểm thử parity web + mobile-specific layouts (màn dọc, 5 bục slotted, bục trống, U-turn, suy biến) | `docs/plans/261208-mob-e8-01-guided-camera-path/test-matrix.md` |
| 3 | `ffcc9fdf` | `docs(mob)` | Phác thảo lộ trình chia nhỏ atomic commits cho `MOB-E8-01` | `docs/plans/261208-mob-e8-01-guided-camera-path/commit-plan.md` |
| 4 | `81f8a563` | `fix(mob)` | Gia cố `getCameraFramingDistance`, `getOrbitLimit`, export `getExhibitOrbitLimit` và clone `bounds.center` tránh rò rỉ tham chiếu | `mobile/src/features/scene3d/museumCamera.ts` |
| 5 | `7474b021` | `test(mob)` | Mở rộng 12 unit tests cho đủ 6 `ExhibitPlaceholderShape`, custom `scale`, màn dọc, góc tường/trần, immutability và biên không hữu hạn | `mobile/src/features/scene3d/museumCamera.test.ts` |
| 6 | `df4a1a81` | `refactor(mob)` | Hợp nhất nguồn chân lý duy nhất cho `getGuidedView` (default `aspect = 1.7, fov = 60` khớp web, clone tuple, re-export types từ `guidedCameraPath.ts`) | `mobile/src/features/scene3d/{guidedCameraView,guidedCameraPath}.ts` |
| 7 | `33667bca` | `test(mob)` | Kiểm chứng đồng nhất tham chiếu `getGuidedView`, gọi default 2 tham số, màn dọc `0.45`/`0.5625`/`0.75` với `getMuseumFov` và che khuất bởi bục trống | `mobile/src/features/scene3d/guidedCameraView.test.ts` |
| 8 | `7f272fbb` | `fix(mob)` | Xác thực `room` & `colliders` hữu hạn/hợp lệ (chặn hộp `NaN`/đảo cận), bảo vệ đoạn 0m/vận tốc 0 và tách rời tham chiếu đầu vào trong `roundGuidedPathCorners` & `buildGuidedPath` | `mobile/src/features/scene3d/guidedCameraPath.ts` |
| 9 | `43efc295` | `fix(mob)` | Chống `NaN`/`Infinity`/chia 0 và rò rỉ tham chiếu trong `getGuidedDuration`, `sampleGuidedDistance`, `sampleGuidedPath` và `advanceGuidedTime` | `mobile/src/features/scene3d/guidedCameraPath.ts` |
| 10 | `2e4bca7a` | `test(mob)` | Đạt 100% parity web (kiểm tra dây cung + mẫu 60Hz/120Hz, đầu mút `speed = 0`, phục hồi pose gián đoạn, vector acceleration 3D ở 30/60/120 FPS) và từ chối `start === end` trong vật cản / ngoài tường | `mobile/src/features/scene3d/guidedCameraPath.test.ts` |
| 11 | `68b67eb0` | `test(mob)` | Kiểm chứng góc cua gắt không bo được (`turn > 0.35 rad`) bắt buộc dừng về `0`, mê cung chữ Z/U, mọi biên suy biến của hàm lấy mẫu/thời gian và tính bất biến tham chiếu | `mobile/src/features/scene3d/guidedCameraPath.test.ts` |
| 12 | `b7a1bbff` | `test(mob)` | Kiểm chứng hành trình liên hoàn qua phòng 5 bục `slotted` (`S01 -> S05` đủ hiện vật & phòng thưa có bục trống) và giới hạn vận tốc tổng hợp 3D trên màn dọc điện thoại | `mobile/src/features/scene3d/guidedCameraPath.test.ts` |
| 13 | *HEAD* | `docs(mob)` | Ghi hồ sơ kết quả kiểm chứng toàn diện, dung lượng Hermes bundle và Commit Ledger bàn giao cho `MOB-E8-02` / `MOB-E8-04` | `docs/plans/261208-mob-e8-01-guided-camera-path/{verification,commit-plan}.md` |

Xem bằng chứng kiểm chứng đầy đủ tại [`verification.md`](./verification.md).
