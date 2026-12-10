# Mobile: review bottom navigation và tương thích Expo SDK

Issue: #270 · WBS: MOB-E1-03, E2-04, E1-02 · Nhánh: `fix/mob-expo-sdk-compat` · Baseline: `dev@fe51b8b`
(đã gồm PR #261, merge 10/12/2026)

## Review #261 (`app/(tabs)/_layout.tsx`)

| Hạng mục | Kết quả review | Xử lý |
|----------|----------------|-------|
| 4 route `index/rooms/search/settings`, tên không đổi | OK | Test khóa thứ tự + tên route |
| Selected state (nền `sand`, chữ đậm, màu `action`) | OK | — |
| Icon font (`VisitorIcon`, có test fallback lỗi font) | OK | — |
| Back: web dùng `backBehavior='history'`, native mặc định | OK | — |
| Notch/home indicator: chiều cao cộng `insets.bottom` | OK | — |
| Font scale 1/1.3/2: chiều cao tính theo `fontScale` nhưng chỉ đủ **1 dòng** nhãn; "Paramètres" (fr) ở scale 2 xuống dòng và bị cắt trên máy hẹp | **Lỗi** | `numberOfLines={1}` + `adjustsFontSizeToFit` (`minimumFontScale` 0.7) |
| Keyboard: tab bar Android bị đẩy lên trên bàn phím ở tab Tìm kiếm | **Lỗi** | `tabBarHideOnKeyboard: true` |
| 6 locale: nhãn lấy từ `ui.mobile.tabs.*` (đủ 6 locale trong seed) | OK | — |
| Light/dark: màu từ `useCatalogueTheme` | OK | — |

## Tương thích SDK

`expo install --check` exit 1 vì `eslint-config-expo@9.2.0` (SDK 52 đề xuất `~8.0.1`). Bản 8.0.1 không có
`flat.js` mà `eslint.config.mjs` (ESLint 9 flat config) cần → hạ version làm hỏng lint. Giữ 9.2.0 và thêm
`expo.install.exclude: ["eslint-config-expo"]`. Lockfile không đổi.

## Kiểm thử

| Kiểm tra | Kết quả |
|----------|---------|
| `npx expo install --check` | PASS (exit 0, "Dependencies are up to date") |
| `npm run typecheck`, `npm run lint` | PASS |
| `visitor-tabs.test.tsx` (route, nhãn 1 dòng, ẩn khi có bàn phím) | PASS 3/3 |
| `npm run perf:bundle` | PASS trên nhánh #268 (cùng code tab); nhánh này chưa có bản sửa script Windows |
| Native: 4 tab, Back cứng Android, notch, font scale 1/1.3/2, 6 locale, light/dark trên máy thật | **PENDING_DEVICE**: cần build #268 |
