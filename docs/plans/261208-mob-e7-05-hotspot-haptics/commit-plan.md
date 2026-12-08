# Kế hoạch Atomic Commits — MOB-E7-05

- **Task branch:** `feat/mob-e7-05-hotspot-haptics`
- **Base commit (`origin/dev`):** `bc66876138d2ece9a64ed37d743f4d8e874014ac`
- **PR đích:** `dev` (1 nhánh độc lập, 1 PR riêng biệt cho `MOB-E7-05`)
- **Giới hạn:** Tối đa 30 atomic commits; mỗi commit mang đúng 1 mục đích độc lập, qua kiểm tra `git diff --cached --check`, `typecheck`, `lint` và Jest liên quan trước khi tạo commit.

## Danh sách nhóm thay đổi độc lập

| Thứ tự | Loại | Mục đích commit | Tệp dự kiến | Kiểm chứng trước commit |
| --- | --- | --- | --- | --- |
| 1 | `docs(mob)` | Ghi nhận báo cáo audit baseline `origin/dev` và kiến trúc haptic / reduced-motion | `docs/plans/261208-mob-e7-05-hotspot-haptics/plan.md` | `git diff --cached --check` |
| 2 | `docs(mob)` | Xác lập ma trận kiểm thử tự động/native và kế hoạch atomic commits | `docs/plans/261208-mob-e7-05-hotspot-haptics/{test-matrix,commit-plan}.md` | `git diff --cached --check` |
| 3 | `test(mob)` | Cách ly thư mục `.expo/` khỏi Jest discovery và tự động reset mock `expo-haptics` sau mỗi test | `mobile/jest.config.js`, `mobile/jest-setup.ts` | `typecheck`, `lint`, `jest haptics` |
| 4 | `fix(mob)` | Gia cố `triggerSelectionFeedback` cho platform guard (`ios`/`android`), cờ `enabled` và non-thenable/error safety | `mobile/src/core/haptics/haptics.ts` | `typecheck`, `lint`, `jest haptics` |
| 5 | `test(mob)` | Phủ kín unit tests cho `triggerSelectionFeedback` trên iOS, Android, web, desktop, sync/async/non-thenable errors | `mobile/src/core/haptics/haptics.test.ts` | `typecheck`, `lint`, `jest haptics` |
| 6 | `fix(mob)` | Chặn race condition Promise cũ ghi đè `reduceMotionChanged` và phòng vệ partial runtime trong `useReducedMotion` | `mobile/src/hooks/useReducedMotion.ts` | `typecheck`, `lint`, `jest useSelectionFeedback` |
| 7 | `test(mob)` | Bổ sung bộ unit tests chuyên biệt cho vòng đời và race safety của `useReducedMotion` | `mobile/src/hooks/useReducedMotion.test.tsx` | `typecheck`, `lint`, `jest useReducedMotion` |
| 8 | `fix(mob)` | Giữ ổn định tham chiếu callback của `useSelectionFeedback` qua các lần OS bật/tắt Reduce Motion | `mobile/src/hooks/useSelectionFeedback.ts` | `typecheck`, `lint`, `jest useSelectionFeedback` |
| 9 | `test(mob)` | Kiểm chứng runtime `reduceMotionChanged`, tính ổn định callback và unmount an toàn cho `useSelectionFeedback` | `mobile/src/hooks/useSelectionFeedback.test.tsx` | `typecheck`, `lint`, `jest useSelectionFeedback` |
| 10 | `fix(mob)` | Phát haptic nhất quán khi visitor chủ động reselect cùng hotspot 3D để focus lại camera mà không lặp analytics | `mobile/src/features/scene3d/GalleryRoomView.tsx` | `typecheck`, `lint`, `jest GalleryRoomView` |
| 11 | `fix(mob)` | Kích hoạt haptic đồng bộ theo thao tác chọn authored hotspot trong AR và bỏ qua synthetic default marker / `RECONCILE` | `mobile/src/features/ar/ArExhibitExperienceView.tsx` | `typecheck`, `lint`, `jest ArExhibitExperienceView` |
| 12 | `test(mob)` | Kiểm thử tích hợp chính sách rung 3D, Story Previous/Next, reselect, silent restore/tour/close và cô lập lỗi haptic | `mobile/src/features/scene3d/GalleryRoomView.test.tsx` | `typecheck`, `lint`, `jest GalleryRoomView` |
| 13 | `test(mob)` | Kiểm thử tích hợp 2D hotspot haptics và tuân thủ Reduced Motion đầu-cuối (haptics + camera + runtime OS toggle) | `mobile/src/features/scene3d/GalleryRoomView.test.tsx` | `typecheck`, `lint`, `jest GalleryRoomView TouchCameraController HotspotStoryPanel` |
| 14 | `test(mob)` | Kiểm thử tích hợp AR hotspot haptics với Reduce Motion, runtime OS toggle, default marker, đóng thẻ và lỗi native | `mobile/src/features/ar/ArExhibitExperienceView.test.tsx` | `typecheck`, `lint`, `jest ArExhibitExperienceView` |
| 15 | `docs(mob)` | Ghi hồ sơ kết quả kiểm chứng tự động, bundle Hermes, runtime verification và Commit Ledger bàn giao | `docs/plans/261208-mob-e7-05-hotspot-haptics/{verification,commit-plan}.md` | Full quality gates & `git diff --check` |

Bảng Commit Ledger thực tế với đầy đủ SHA được cập nhật tại [`verification.md`](./verification.md) ở bước bàn giao cuối cùng.
