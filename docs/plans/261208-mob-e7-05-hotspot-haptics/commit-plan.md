# Kế hoạch Atomic Commits — MOB-E7-05

- **Task branch:** `feat/mob-e7-05-hotspot-haptics`
- **Base commit (`origin/dev`):** `bc66876138d2ece9a64ed37d743f4d8e874014ac`
- **PR đích:** `dev` (1 nhánh độc lập, 1 PR riêng biệt cho `MOB-E7-05`)
- **Giới hạn:** Tối đa 30 atomic commits; thực tế thực hiện **16 atomic commits** độc lập, mỗi commit mang đúng 1 mục đích rõ ràng, qua kiểm tra `git diff --cached --check`, `typecheck`, `lint` và Jest trước khi ghi nhận.

## Danh sách 16 Atomic Commits đã thực hiện

| Thứ tự | SHA | Loại | Mục đích commit | Tệp thay đổi |
| --- | --- | --- | --- | --- |
| 1 | `aba2d97d` | `docs(mob)` | Báo cáo audit baseline `origin/dev` và thiết kế kiến trúc haptic / reduced-motion | `docs/plans/261208-mob-e7-05-hotspot-haptics/plan.md` |
| 2 | `b5146770` | `docs(mob)` | Ma trận kiểm thử tự động/native và kế hoạch atomic commits | `docs/plans/261208-mob-e7-05-hotspot-haptics/{test-matrix,commit-plan}.md` |
| 3 | `fe993136` | `test(mob)` | Cách ly `.expo/` khỏi Jest discovery và tự động reset mock `expo-haptics` sau mỗi test | `mobile/jest.config.js`, `mobile/jest-setup.ts` |
| 4 | `df9f5561` | `fix(mob)` | Gia cố `triggerSelectionFeedback` cho platform guard (`ios`/`android`), cờ `enabled` và non-thenable/error safety | `mobile/src/core/haptics/haptics.ts` |
| 5 | `f08c9f3b` | `test(mob)` | Mở rộng 10 unit tests cho `triggerSelectionFeedback` trên iOS, Android, web/desktop, sync/async/non-thenable errors | `mobile/src/core/haptics/haptics.test.ts` |
| 6 | `1b7104df` | `fix(mob)` | Chặn race condition Promise cũ ghi đè `reduceMotionChanged` và triệt tiêu warning `act(...)` trong `useReducedMotion` | `mobile/src/hooks/useReducedMotion.ts` |
| 7 | `0f82a0c5` | `test(mob)` | Bộ 6 unit tests chuyên biệt cho vòng đời và race safety của `useReducedMotion` | `mobile/src/hooks/useReducedMotion.test.tsx` |
| 8 | `ca4509a2` | `fix(mob)` | Giữ ổn định tham chiếu callback của `useSelectionFeedback` qua các lần OS bật/tắt Reduce Motion | `mobile/src/hooks/useSelectionFeedback.ts` |
| 9 | `118cdaaf` | `test(mob)` | Kiểm chứng runtime `reduceMotionChanged`, tính ổn định callback và unmount an toàn cho `useSelectionFeedback` | `mobile/src/hooks/useSelectionFeedback.test.tsx` |
| 10 | `eba35a77` | `fix(mob)` | Phát haptic nhất quán khi visitor chủ động reselect cùng hotspot 3D để focus lại camera mà không lặp analytics | `mobile/src/features/scene3d/GalleryRoomView.tsx` |
| 11 | `b956e790` | `fix(mob)` | Kích hoạt haptic đồng bộ theo thao tác chọn authored hotspot trong AR và bỏ qua synthetic default marker / `RECONCILE` | `mobile/src/features/ar/ArExhibitExperienceView.tsx` |
| 12 | `cc25404b` | `test(mob)` | Kiểm thử tích hợp chính sách rung 3D, Story Previous/Next, reselect, silent restore/tour/close và cô lập lỗi haptic | `mobile/src/features/scene3d/GalleryRoomView.test.tsx` |
| 13 | `7f069987` | `test(mob)` | Kiểm thử tích hợp 2D hotspot haptics và tuân thủ Reduced Motion đầu-cuối (haptics + camera + runtime OS toggle) | `mobile/src/features/scene3d/GalleryRoomView.test.tsx` |
| 14 | `7e439dc8` | `test(mob)` | Kiểm thử tích hợp AR hotspot haptics với Reduce Motion, runtime OS toggle, default marker, đóng thẻ và lỗi native | `mobile/src/features/ar/ArExhibitExperienceView.test.tsx` |
| 15 | `e238bf9e` | `test(mob)` | Chuẩn hóa kiểu mock `AccessibilityInfo.addEventListener` tương thích TypeScript strict mode | `mobile/src/{hooks,features}/**/*.test.tsx` |
| 16 | *HEAD* | `docs(mob)` | Ghi hồ sơ kết quả kiểm chứng tự động, bundle Hermes, runtime verification và Commit Ledger bàn giao | `docs/plans/261208-mob-e7-05-hotspot-haptics/{verification,commit-plan}.md` |

Xem chi tiết bằng chứng kiểm chứng đầy đủ tại [`verification.md`](./verification.md).
