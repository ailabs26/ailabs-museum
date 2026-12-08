# MOB-E8-01 — Port `guidedCameraPath` + `buildGuidedPath` & Collision-Safe Motion Parity

- **Task ID:** `MOB-E8-01`
- **Epic:** `E8 — Guided Tour` (Phase P4, Story Points: 5, Owner: TV5 — Interaction, A11y & Testing)
- **Task branch:** `feat/mob-e8-01-guided-camera-path` (1 nhánh độc lập, 1 Pull Request độc lập vào `dev`)
- **Base branch:** `origin/dev` tại commit `072e426014a4344cedccdcd06d98551f98aa9c9d`
- **Acceptance Criteria (WBS):** *Test path an toàn như web.* ([WBS](../261118-mobile-expo-visitor-app/task-breakdown.md))

---

## 1. Kiểm toán baseline trên `origin/dev` & Đối chiếu dòng-đối-dòng với Web

Trên `origin/dev` (`072e426014a4344cedccdcd06d98551f98aa9c9d`), một bản port nền ban đầu của hệ thống camera và quỹ đạo dẫn hướng đã có mặt từ chuỗi PR nền (`4322ac97`, `cf70a508`, `0edc0013`) và PR #234 (`MOB-E7-04`, `5922a297`). Thực hiện đối chiếu từng dòng (line-by-line parity audit) giữa nguồn sự thật trên web (`front-end/src/helpers/{guidedCameraPath,museumCamera,museumNavigation,gallerySlots}.ts`, `MuseumControls.tsx`) và bản hiện hành trên mobile (`mobile/src/features/scene3d/{guidedCameraPath,guidedCameraView,museumCamera,museumCollision,museumNavigation,TouchCameraController}.ts*`):

### 1.1. Bảng đối chiếu parity Web ↔ Mobile hiện tại

| Thành phần / Hằng số | Nguồn Web (`front-end/src/helpers/`) | Hiện trạng Mobile (`mobile/src/features/scene3d/`) | Kết quả Audit & Hành động |
| --- | --- | --- | --- |
| `GUIDED_MOTION` | `{ speed: 1.25, acceleration: 1, turnSpeed: 1.3 } as const` | `{ speed: 1.25, acceleration: 1, turnSpeed: 1.3 } as const` | Khớp hằng số vật lý. Cần đóng băng runtime (`Object.freeze`) hoặc kiểm chứng bất biến. |
| `getGuidedDuration(hDur, vDist)` | `Math.max(hDur + |v|*1.5/1.25, Math.sqrt(hDur^2 + 6*|v|/1))` | Cùng công thức toán học | **Cần gia cố số học:** Chưa kiểm tra `horizontalDuration` âm hoặc không hữu hạn (`NaN`/`Infinity`) và `verticalDistance` không hữu hạn. |
| `getOrbitLimit` / `getExhibitOrbitLimit` | `museumCamera.ts`: `getOrbitLimit(target)` với `WALL_MARGIN = 0.4`, `CAMERA_MIN_POLAR = 1.25`, trần `6m` | `museumCamera.ts`: có `getOrbitLimit(target)`, chưa export alias `getExhibitOrbitLimit` và chưa kẹp/chặn `target` không hữu hạn hoặc vượt trần âm | **Cần bổ sung & gia cố:** Export `getExhibitOrbitLimit` (đồng bộ tên contract task & giữ `getOrbitLimit` tương thích ngược), bảo vệ `target` không hữu hạn và trả `0` an toàn thay vì âm/`NaN` khi mục tiêu sát/vượt biên. |
| `getExhibitView(display, bounds?, aspect=1.7, fov=60)` | Kiểm tra `isOutsideRoom`, đóng khung theo `bounds.radius * 1.15 / sin(halfFov)` hoặc quỹ đạo primitive (`torus` +2.16, hình khác +1.73, kẹp `±4.1 × ±5.1`, `y <= 3.2`) | Tương đồng công thức, đã kiểm tra `aspect`/`fov` hữu hạn | **Cần gia cố immutability & edge cases:** Khi truyền `bounds`, bản hiện tại gán trực tiếp `target: bounds.center` (rò rỉ tham chiếu mảng đầu vào). Cần sao chép `[...target]` và kiểm chứng đủ 6 `ExhibitPlaceholderShape`, `scale`, portrait `getMuseumFov(aspect)`. |
| `getGuidedView(display, displays, bounds?, aspect=1.7, fov=60, hotspotTarget?)` | Web cho phép gọi `getGuidedView(display, displays)` với default `bounds = undefined, aspect = 1.7, fov = 60` | `guidedCameraView.ts` bắt buộc 5 tham số vị trí `(display, displays, bounds, aspect, fov)` không có giá trị mặc định `aspect = 1.7, fov = 60`, chưa re-export types `ModelFocusBounds`/`MuseumCameraView` từ `guidedCameraPath.ts`, và trả trực tiếp tham chiếu `target` | **Cần hợp nhất 100% parity:** Đặt default `bounds?: ModelFocusBounds, aspect = 1.7, fov = 60` đúng chữ ký web, clone tuple `target`/`position` để đảm bảo immutability, giữ duy nhất 1 implementation tại `guidedCameraView.ts` và re-export đầy đủ hàm + types qua `guidedCameraPath.ts`. |
| `roundGuidedPathCorners(route, room, colliders)` | Bán kính tối đa `0.55m` và `0.4 * segLen`, 8 lần giảm nửa `> 0.002m`, Bézier bậc 2 mật độ `max(4, ceil(2r / 0.005))` | Khớp thuật toán Bézier & slab check | **Cần gia cố biên & immutability:** (1) Khi đoạn kề có độ dài `0` (duplicate waypoint trong `route`), `radius = 0` không vào vòng lặp nhưng bản sao điểm trả về đang giữ nguyên object reference của `route`; (2) Nếu `route`, `room` hoặc `colliders` chứa giá trị không hữu hạn hoặc hộp suy biến (`minX >= maxX`), cần xử lý an toàn và luôn trả bản clone `{ x, y }` độc lập. |
| `buildGuidedPath(start, end, room, colliders)` | Mở rộng collider `+0.22m` (fallback gốc), greedy pruning trên `routingBoxes`, bo góc, lấy mẫu dày `<= 0.04m` (`count >= 2`), ngân sách vector `0.6` tiếp tuyến + `0.4` hướng tâm, dừng tại `turn > 0.35 rad`, tích phân thời gian hình thang | Khớp cấu trúc thuật toán | **Phát hiện 4 điểm suy biến cần gia cố:**<br>1. `room` không hữu hạn / `<= 2 * wallMargin` hoặc `colliders` chứa `NaN` / `min >= max`: trong JS `x > NaN` là `false`, nên collider chứa `NaN` sẽ âm thầm bị bỏ qua thay vì từ chối!<br>2. Immutability: `points = [start]` giữ trực tiếp tham chiếu object `start` và các nút `to` — caller mutate `start.x` sau khi build sẽ làm hỏng `path.points[0]`!<br>3. Khi hai điểm liên tiếp cực gần dưới ngưỡng chính xác dấu phẩy động (`distances[i] === distances[i - 1]` hoặc `speeds[i - 1] + speeds[i] === 0`), phép chia `2 * ds / (v0 + v1)` có thể sinh `NaN` hoặc `Infinity`.<br>4. Xác nhận `start === end`: nếu điểm nằm trong collider hoặc ngoài tường, `findNavigationPath` trả `null` → `buildGuidedPath` trả `null`; nếu an toàn, trả `length: 0, duration: 0, points: [{ x: start.x, y: start.y }]`. |
| `sampleGuidedDistance(path, distanceAlong)` | Kẹp `[0, path.length]`, binary search `upperIndex`, nội suy tuyến tính | Cùng công thức | **Phát hiện lỗi NaN & rò rỉ tham chiếu:**<br>1. Khi `!path.length`, trả thẳng `path.points[0]!` (rò rỉ tham chiếu nội bộ — khác `sampleGuidedPath` vốn spread `{ ... }`).<br>2. Khi `distanceAlong` là `NaN`, `Math.min(path.length, NaN)` trả `NaN` → `(NaN - from) / span` sinh `{ x: NaN, y: NaN }`!<br>3. Nếu `path.distances[i] === from` (đoạn suy biến 0m trên custom `GuidedPath`), chia `0 / 0 = NaN`. |
| `sampleGuidedPath(path, elapsed)` | Kẹp `elapsed >= 0`, giải phương trình gia tốc hằng trên đoạn `[i-1, i]`, tra `sampleGuidedDistance` | Cùng công thức | **Phát hiện lỗi NaN:**<br>1. Khi `elapsed` là `NaN`, `elapsed >= path.duration` là `false`, `Math.max(0, NaN)` là `NaN` → kết quả toàn `NaN`!<br>2. Nếu `dt_seg = path.times[i] - path.times[i - 1] <= 0` trên custom path, phép chia gia tốc sinh `NaN`/`Infinity`.<br>3. Cần kẹp `d` an toàn trong `[path.distances[i - 1], path.distances[i]]` trước khi gọi `sampleGuidedDistance` để loại bỏ sai số dấu phẩy động lố biên đoạn. |
| `advanceGuidedTime(elapsed, delta, running)` | Cộng `clamp(delta, 0, NAVIGATION.maxDelta)` khi `running && Number.isFinite(delta)` | Cùng công thức | **Cần gia cố:** Nếu `elapsed` truyền vào không hữu hạn hoặc âm (`NaN`, `-Infinity`, `< 0`), cần chuẩn hóa cơ sở thời gian hữu hạn không âm để bộ đếm frame không kẹt vĩnh viễn ở `NaN`. |
| `TouchCameraController` (`guidedCamera` consumer) | `MuseumControls.tsx` dùng `buildGuidedPath` + `sampleGuidedPath` + `getGuidedDuration` + `advanceGuidedTime` | `TouchCameraController.tsx` hiện đang có nhánh `guidedCamera` dùng `getGuidedView` + `planHotspotFocusRoute` (từ baseline E8-02/E8-04), với 27/27 tests xanh | **Ghi nhận kiến trúc & bảo toàn hợp đồng:** `TouchCameraController` và `useGuidedCameraTour` thuộc phạm vi `MOB-E8-02` / `MOB-E8-04`. Trong `MOB-E8-01`, giữ nguyên hành vi đã test xanh của `TouchCameraController` (không phá vỡ E7-04/E8-04), đồng thời chuẩn bị đầy đủ contract `guidedCameraPath` + `getGuidedView` single-source-of-truth để E8-02/E8-04 tiêu thụ trực tiếp. |

---

## 2. Các bất biến hình học & động học (Geometric & Kinematic Invariants)

Mọi đường bay `path = buildGuidedPath(start, end, room, colliders)` khác `null` bắt buộc thỏa mãn đồng thời 8 bất biến sau:

1. **Bất biến biên phòng & va chạm (Collision-Free Envelope):**
   - Với mọi nút $i \in [0, N-1]$: `isNavigationPositionSafe(points[i].x, points[i].y, room, colliders) === true`.
   - Với mọi dây cung $i \in [1, N-1]$: `isNavigationSegmentSafe(points[i-1], points[i], room, colliders) === true`.
   - Vì polyline đã lấy mẫu chính là quỹ đạo nội suy tuyến tính từng đoạn khi render (`sampleGuidedDistance`), không tồn tại spline bậc cao vọt ra ngoài bao lồi đã kiểm chứng (zero spline overshoot).
2. **Bất biến biên mở rộng ưu tiên (`+0.22 m` Clearance Preference):**
   - Ưu tiên tìm đường quanh `expanded` (`box ± 0.22 m`). Chỉ khi mọi nút của `route` đều an toàn với `expanded`, bộ cắt tỉa tầm nhìn (`pruned`) mới kiểm tra qua `expanded`; nếu hành lang hẹp buộc fallback về `colliders` gốc, quá trình cắt tỉa cũng dùng `colliders` gốc để không cắt góc vật cản.
3. **Bất biến bo góc Bézier có giới hạn (`roundGuidedPathCorners`):**
   - Bán kính tiếp tuyến ban đầu: $r_0 = \min(0.55,\ 0.4 \cdot \|P_{i-1}P_i\|,\ 0.4 \cdot \|P_iP_{i+1}\|)$.
   - Giảm nửa tối đa 8 lần khi $r > 0.002\text{ m}$. Số đoạn chia dây cung Bézier bậc hai $B(t) = (1-t)^2 A + 2(1-t)t C + t^2 B$ là $\max(4, \lceil 2r / 0.005 \rceil)$, giới hạn bước đổi hướng rời rạc ngay cả ở tần số lấy mẫu 120 Hz. Nếu cả 8 bán kính đều vướng vật cản, giữ nguyên đỉnh gấp khúc $C$ ban đầu.
4. **Bất biến mật độ lấy mẫu quãng đường (`<= 0.04 m` & Sub-centimetre Interior Node):**
   - Mọi đoạn thẳng có độ dài $L > 0$ được chia thành $\text{count} = \max(2, \lceil L / 0.04 \rceil)$ đoạn con, bảo đảm ngay cả quãng đường $L = 0.01\text{ m}$ hay $10^{-4}\text{ m}$ vẫn có tối thiểu 1 nút nội bộ để tăng tốc rồi giảm tốc về $0$ trong thời gian hữu hạn.
5. **Bất biến đơn điệu nghiêm ngặt (Strict Monotonicity):**
   - Khi `path.length > 0`: $0 = d_0 < d_1 < \dots < d_{N-1} = \text{length}$ và $0 = t_0 < t_1 < \dots < t_{N-1} = \text{duration}$, với mọi giá trị hữu hạn.
   - Khi `start` và `end` trùng nhau (và an toàn): $N = 1$, `distances = [0]`, `speeds = [0]`, `times = [0]`, `length = 0`, `duration = 0`.
6. **Bất biến vận tốc & phân bổ ngân sách gia tốc vector ($1.0\text{ m/s}^2$):**
   - $v_0 = 0$, $v_{N-1} = 0$, và $0 \le v_i \le 1.25\text{ m/s}$ tại mọi nút.
   - Ngân sách gia tốc tổng $a_{\max} = 1.0\text{ m/s}^2$ được tách bảo toàn thành $a_t = 0.6\text{ m/s}^2$ (tiếp tuyến) và $a_n = 0.4\text{ m/s}^2$ (hướng tâm: $v_i \le \sqrt{a_n / \kappa_i}$ khi góc rẽ $\theta_i \le 0.35\text{ rad}$, và $v_i = 0$ dừng hẳn tại đỉnh nhọn $\theta_i > 0.35\text{ rad}$).
   - Lan truyền xuôi $v_i \le \sqrt{v_{i-1}^2 + 2 a_t \Delta d_i}$ và ngược $v_i \le \sqrt{v_{i+1}^2 + 2 a_t \Delta d_{i+1}}$ đảm bảo $\frac{|v_i^2 - v_{i-1}^2|}{2 \Delta d_i} \le a_t + \varepsilon \le a_{\max}$.
7. **Bất biến vận tốc tổng hợp 3D (`getGuidedDuration`):**
   - Nội suy độ cao $y(p) = y_0 + \Delta y \cdot p^2(3 - 2p)$ với $p = t / T$ có vận tốc dọc cực đại $|y'(t)|_{\max} = \frac{1.5 |\Delta y|}{T}$ (tại $p = 0.5$) và gia tốc dọc cực đại $|y''(t)|_{\max} = \frac{6 |\Delta y|}{T^2}$.
   - Công thức $T = \max\left(T_h + \frac{1.5 |\Delta y|}{v_{\max}},\ \sqrt{T_h^2 + \frac{6 |\Delta y|}{a_{\max}}}\right)$ đảm bảo vận tốc tổng hợp 3D $\sqrt{v_{xz}^2 + v_y^2} \le v_{\max} = 1.25\text{ m/s}$ trên toàn hành trình.
8. **Bất biến độc lập tốc độ khung hình & an toàn nền (`advanceGuidedTime`):**
   - Tích phân thời gian thực với tìm kiếm nhị phân $O(\log N)$ cho vị trí trùng khớp tới $10^{-8}\text{ m}$ giữa 30, 60 và 120 FPS; đóng băng tuyệt đối khi `running === false`; kẹp bước thời gian $\Delta t \in [0, 0.05\text{ s}]$ khi ứng dụng resume từ background.

---

## 3. Xử lý suy biến số học & Immutability (Hardening Specification)

1. **Xác thực hình học phòng & hộp va chạm (`isValidRoom`, `isValidColliders`):**
   - Phòng hợp lệ phải có `width`, `depth`, `height` hữu hạn và lớn hơn `2 * NAVIGATION.wallMargin` (`width > 0.9`, `depth > 0.9`, `height > 0.9`).
   - Mọi hộp collider trong mảng phải có `minX`, `maxX`, `minZ`, `maxZ` hữu hạn và `minX <= maxX`, `minZ <= maxZ`. Nếu bất kỳ collider nào chứa `NaN`/`Infinity` hoặc đảo cận `min > max`, `buildGuidedPath` lập tức trả `null` (không để phép so sánh `NaN` làm lọt vật cản).
2. **Điểm đầu và điểm cuối trùng nhau hoặc siêu gần:**
   - Kiểm tra an toàn đầu mút qua `findNavigationPath`: nếu `start === end` nhưng nằm trong collider hoặc ngoài biên tường, `findNavigationPath` trả `null` → `buildGuidedPath` bắt buộc trả `null`.
   - Nếu `0 < distance(start, end) < 1e-9`: gom về trạng thái đứng yên an toàn (`length = 0`, `duration = 0`) để không chia `0 / 0` trong hồ sơ gia tốc, hoặc nếu `>= 1e-9` thì tạo tối thiểu 2 đoạn con với thời gian tăng nghiêm ngặt.
3. **Bảo vệ `sampleGuidedDistance`, `sampleGuidedPath`, `getGuidedDuration`, `advanceGuidedTime`:**
   - `sampleGuidedDistance`: trả bản clone `{ x, y }` mới mọi lúc; nếu `!Number.isFinite(distanceAlong)` hoặc `distanceAlong <= 0` hoặc `path.length <= 0` thì trả bản clone của `path.points[0]`; nếu `span <= 0` thì trả `path.points[i]`.
   - `sampleGuidedPath`: nếu `!Number.isFinite(elapsed)` hoặc `elapsed <= 0` (khi `path.length > 0`) thì lấy mẫu tại `t = 0`; nếu `!path.length || elapsed >= path.duration || path.duration <= 0` thì trả `{ ...last(path.points), distance: path.length }`; bảo vệ `dtSeg <= 0` và kẹp `d` trong `[d_{i-1}, d_i]`.
   - `getGuidedDuration`: nếu `!Number.isFinite(horizontalDuration) || !Number.isFinite(verticalDistance)` trả `0` (hoặc `NaN`-free fallback `0`), kẹp `h = Math.max(0, horizontalDuration)`.
   - `advanceGuidedTime`: chuẩn hóa `base = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0`; chỉ cộng delta đã kẹp `[0, NAVIGATION.maxDelta]` khi `running && Number.isFinite(delta) && delta > 0`.
4. **Bảo toàn bất biến tham chiếu (Immutability):**
   - Mọi điểm `NavigationVector` trong `roundGuidedPathCorners`, `buildGuidedPath`, `sampleGuidedDistance`, `sampleGuidedPath` và mọi tuple `Vec3Tuple` trong `getExhibitView`, `getGuidedView` đều là object/array mới, không giữ tham chiếu tới input của caller và không cho phép caller làm biến dạng trạng thái nội bộ thông qua kết quả sample.

---

## 4. Phạm vi tệp thay đổi (Strict Scope)

- **Tài liệu kế hoạch & kiểm chứng:**
  - `docs/plans/261208-mob-e8-01-guided-camera-path/plan.md`
  - `docs/plans/261208-mob-e8-01-guided-camera-path/commit-plan.md`
  - `docs/plans/261208-mob-e8-01-guided-camera-path/test-matrix.md`
  - `docs/plans/261208-mob-e8-01-guided-camera-path/verification.md`
- **Mã nguồn domain 3D (`mobile/src/features/scene3d/`):**
  - `museumCamera.ts` (`getExhibitView`, `getOrbitLimit`, `getExhibitOrbitLimit`, `getCameraFramingDistance`)
  - `guidedCameraView.ts` (nguồn chân lý duy nhất cho `getGuidedView`, default `aspect = 1.7, fov = 60`, tuple cloning)
  - `guidedCameraPath.ts` (re-export `getGuidedView` + types, `GUIDED_MOTION`, `getGuidedDuration`, `roundGuidedPathCorners`, `buildGuidedPath`, `sampleGuidedDistance`, `sampleGuidedPath`, `advanceGuidedTime`)
- **Bộ kiểm thử tự động (`mobile/src/features/scene3d/`):**
  - `museumCamera.test.ts`
  - `guidedCameraView.test.ts`
  - `guidedCameraPath.test.ts`

Không sửa `front-end/`, `back-end/`, kích thước phòng `MUSEUM_ROOM_SIZE`, kích thước bục `GALLERY_SLOTS`, UI `GuidedTourBar` hay logic `useGuidedCameraTour`.
