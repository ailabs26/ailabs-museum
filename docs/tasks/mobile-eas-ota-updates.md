# Mobile: EAS Update (OTA)

Issue: #271 · WBS: MOB-E1-07 · Nhánh: `feat/mob-eas-ota-updates` (dựa trên #268) · Baseline: `dev@fe51b8b`

## Cấu hình

| Phần | Giá trị | Lý do |
|------|---------|-------|
| `expo-updates` | `~0.27.5` (theo `expo install`, SDK 52) | Module native: chỉ có hiệu lực từ build EAS tiếp theo |
| `runtimeVersion` | `{ policy: 'appVersion' }` | Update chỉ đến build cùng `version`. **Đổi native (thêm module, nâng SDK, đổi plugin) phải tăng `version`** |
| `updates.url` | `https://u.expo.dev/$EAS_PROJECT_ID` | Thiếu `EAS_PROJECT_ID` → `updates.enabled=false` |
| `updates.checkAutomatically` / `fallbackToCacheTimeout` | `ON_LOAD` / `0` | Không chặn khởi động; update tải nền, áp dụng ở lần mở sau |
| Channel | Build profile `preview` → `preview`, `production` → `production` (`eas.json`) | Build chỉ nhận update của channel mình |
| Cài đặt → Giới thiệu | Hiện `channel · runtime · updateId(8)` khi đang chạy bản OTA | QA đọc update ID trên máy để ghi evidence |

Không có secret trong repo: `EAS_PROJECT_ID`, `EXPO_PUBLIC_API_URL` nằm trong EAS environment variables.

## Runbook phát hành thử (preview)

```bash
cd mobile
# 1. Build preview đã có expo-updates (một lần, sau khi merge #268/#271):
npx eas build --profile preview --platform all
# 2. Sửa JS-only (ví dụ đổi chuỗi), rồi phát hành tới channel preview với env của preview:
npx eas update --channel preview --environment preview --message "OTA smoke <SHA>"
# 3. Trên máy: mở app (tải nền) → đóng hẳn → mở lại → Cài đặt > Giới thiệu hiện "preview · 0.1.0 · <id>".
```

## Rollback

```bash
npx eas update:list --branch preview                     # tìm group ID của bản tốt trước đó
npx eas update:republish --group <good-group-id>         # phát hành lại bản tốt lên đầu branch
# hoặc quay về bundle nhúng trong build:
npx eas update:rollback                                  # chọn branch preview → embedded
```

Máy nhận bản rollback ở lần mở kế tiếp (cùng cơ chế ON_LOAD).

## Kiểm thử

| Kiểm tra | Kết quả |
|----------|---------|
| `app-config.test.ts`: bật OTA theo project, runtime appVersion, tắt khi không có project | PASS 8/8 |
| `update-info.test.ts`, `AboutSettings.test.tsx` | PASS |
| `typecheck`, `lint` | PASS |
| `expo install --check` | Chỉ còn `eslint-config-expo` (đã loại trừ ở #270; hết sau khi merge #270) |
| Phát hành JS-only update tới preview build, nhận và khởi động lại | **PENDING_ENV**: cần EAS project + preview build (#268) |
| Không đến nhầm channel (production build không nhận update preview) / runtime khác | **PENDING_ENV** |
| Rollback thực tế | **PENDING_ENV** |

## Evidence (điền khi chạy)

| Ngày | SHA | Build ID | Channel | Runtime | Update ID | OS | Nhận sau restart | Kênh khác không nhận | Rollback |
|------|-----|----------|---------|---------|-----------|----|------------------|----------------------|----------|
| | | | preview | 0.1.0 | | Android | | | |
| | | | preview | 0.1.0 | | iOS | | | |
