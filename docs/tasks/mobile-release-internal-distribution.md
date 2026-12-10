# Mobile: phân phối nội bộ và chuẩn bị phát hành store

Issue: #272 · WBS: MOB-E1-06, E15-01/02/03/04 · Nhánh: `feat/mob-release-prep` (dựa trên #271 → #268)
· Baseline: `dev@fe51b8b`

Phạm vi chỉ là **internal** (TestFlight, Play Internal testing). Không phát hành public.

## Thay đổi trong repo

| Phần | Trước | Sau |
|------|-------|-----|
| iOS `infoPlist.ITSAppUsesNonExemptEncryption` | Không khai báo → TestFlight hỏi export compliance mỗi lần upload | `false` (chỉ HTTPS chuẩn của OS) |
| iOS privacy manifest | Không có | `ios.privacyManifests`: không tracking; API lý do bắt buộc (UserDefaults CA92.1, FileTimestamp C617.1, SystemBootTime 35F9.1, DiskSpace E174.1); dữ liệu: Crash data, Other user content — không liên kết danh tính |
| Android quyền | `expo-av` tự thêm `RECORD_AUDIO` | `blockedPermissions: RECORD_AUDIO` (app chỉ phát audio) |
| `eas.json` submit iOS | Placeholder `<apple-id-email>`… làm submit lỗi | Bỏ; dùng App Store Connect API key lưu ở EAS credentials |
| `mobile/.gitignore` | `secrets/` (nơi đặt key Play) không bị ignore | Ignore `secrets/` |

## Khai báo quyền riêng tư (đối chiếu code)

| Dữ liệu | Nguồn trong code | Gửi đi | Liên kết danh tính | Ghi chú cho App Privacy / Data safety |
|---------|------------------|--------|--------------------|---------------------------------------|
| Crash/lỗi | `core/observability/sentry.ts` (chỉ khi có DSN) | Sentry | Không (`sendDefaultPii: false`, scrub event/breadcrumb, không screenshot) | Crash logs, mục đích: App functionality |
| Báo cáo nội dung | `ContentReportForm` (text tự do + danh mục) | API bảo tàng | Không (không đăng nhập visitor) | Other user content, tùy chọn |
| Analytics | `core/observability/analytics.ts` | **Không** (chỉ bộ nhớ/console) | — | Không khai báo; cập nhật nếu thêm sink |
| Camera | AR (`@reactvision/react-viro`) | Không | — | Chỉ xử lý trên máy; có usage description |
| Bộ nhớ đệm offline | AsyncStorage, file GLB | Không | — | Lưu trên máy |

Không quảng cáo, không tracking, không vị trí, không danh bạ, không ghi âm.

## Checklist phát hành internal

| # | Mục | Trạng thái |
|---|-----|-----------|
| 1 | Build preview/production đạt #268 (asset, URL API https, EAS project) | PENDING_ENV (#268) |
| 2 | OTA channel/rollback đã thử (#271) | PENDING_ENV (#271) |
| 3 | Nghiệm thu QA thiết bị #284 | PENDING_DEVICE |
| 4 | Apple: app record trên App Store Connect (`com.auramuseum.mobile`), ASC API key lưu ở EAS (`eas credentials`) | PENDING_ENV: cần Apple Developer + quyền App Manager |
| 5 | Google: app trên Play Console (`com.auramuseum.mobile`), service account có quyền release, key đặt ở `mobile/secrets/` hoặc EAS | PENDING_ENV: cần Play Console |
| 6 | Bản đầu Android: upload AAB **thủ công** một lần (Play API không cho tạo app qua upload đầu) | PENDING_ENV |
| 7 | Metadata: tên, mô tả ngắn/dài (vi/en), danh mục Education, liên hệ hỗ trợ, URL chính sách quyền riêng tư | PENDING: cần nội dung PO |
| 8 | Screenshot: iPhone 6.7"/6.5", iPad 12.9" (vì `supportsTablet`), Android phone; dùng dữ liệu demo | PENDING_DEVICE |
| 9 | App Privacy (Apple) và Data safety (Google) theo bảng trên | PENDING_ENV |
| 10 | Icon/splash được designer/PO duyệt (hiện là bộ tạm, xem #268) | PENDING |
| 11 | Submit: `npx eas submit --profile production --platform ios` (TestFlight) / `--platform android` (track internal) | PENDING_ENV |
| 12 | Mời tester (TestFlight internal group, Play internal testers list); tester cài, mở, vào đúng API môi trường | PENDING_DEVICE |
| 13 | Ký duyệt: PO, QA, TV phụ trách | PENDING |

## Rollback

- Lỗi JS: rollback/republish OTA theo [mobile-eas-ota-updates.md](mobile-eas-ota-updates.md#rollback).
- Lỗi native: TestFlight → hết hạn/expire build lỗi, đưa build trước vào group; Play Internal → promote lại
  release trước trong track internal. Tăng `version` cho build sửa (runtime appVersion).

## Evidence (điền khi chạy)

| Ngày | SHA | OS | Build ID | Submission / link tester | Tester cài + mở | Môi trường API | Ký duyệt |
|------|-----|----|----------|--------------------------|-----------------|----------------|----------|
| | | iOS (TestFlight) | | | | | |
| | | Android (Play Internal) | | | | | |

## Blocker

- Tài khoản Apple Developer Program, Google Play Console, Expo org chưa được cấp cho người làm task.
- Nội dung metadata và URL chính sách quyền riêng tư cần PO cung cấp.
