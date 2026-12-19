# Mobile: asset, cấu hình môi trường và native build

Issue: #268 · WBS: MOB-E1-04/05, E2-04 · Nhánh: `feat/mob-assets-env-build` · Baseline: `dev@fe51b8b`

## Thay đổi

| Phần | Trước | Sau |
|------|-------|-----|
| `assets/` | Chỉ có README; `app.config.ts` trỏ tới icon/splash không tồn tại → prebuild/EAS build lỗi | `icon.png` 1024² RGB, `adaptive-icon.png` 1024² RGBA (vùng an toàn), `splash.png` 1284×2778; sinh lại bằng `scripts/generate_brand_assets.py` |
| URL API | staging/production mặc định `*.example` → build có thể trỏ domain giả | `EXPO_PUBLIC_API_URL` bắt buộc ở mọi `APP_ENV`, `https://` ngoài development, `APP_ENV` lạ báo lỗi ngay |
| EAS project | `projectId` là comment placeholder | `EAS_PROJECT_ID`/`EAS_OWNER` từ biến môi trường → `extra.eas.projectId`/`owner` |
| `eas.json` | Biến chỉ có `APP_ENV` | Mỗi profile gắn `environment` (development/preview/production) để nạp EAS environment variables; `cli.version >= 14` |
| `scripts/bundle-size.mjs` | `spawnSync npx ENOENT` trên Windows | Gọi `expo/bin/cli` bằng `process.execPath` |

Không commit secret: URL API, projectId, Sentry DSN/token và credentials ký app đều nằm ở EAS environment
variables / EAS credentials.

## Kiểm thử

| Kiểm tra | Kết quả |
|----------|---------|
| `npm run typecheck`, `npm run lint` | PASS |
| `npm run perf:bundle` (Hermes export, ngân sách 4 MB) | PASS: android 3.65 MB, ios 3.65 MB |
| `npx jest` toàn bộ | PASS các suite liên quan; `home-route` và `visitor-routes-i18n` timeout khi chạy song song toàn bộ trên máy dev, chạy riêng PASS 12/12 (flaky có sẵn, không do thay đổi này) |
| `src/config/app-config.test.ts` (URL theo env, https, APP_ENV lạ, EAS projectId/owner) | PASS 6/6 |
| `expo config --type public` với `APP_ENV=production` | PASS: resolve đủ icon/splash/adaptive icon, `extra.eas.projectId`, URL https |
| Icon/splash hiển thị trên Android và iOS | **PENDING_DEVICE** |
| EAS build dev/internal Android + iOS, cài và mở app, API, 4 tab, 2D, mở native 3D/AR | **PENDING_ENV**: cần quyền Expo org, Apple Developer (ký iOS), URL API staging được duyệt |
| Build ID / SHA / profile / OS / log | **PENDING_ENV**: ghi vào bảng dưới khi build |

## Evidence build (điền khi chạy)

| Ngày | SHA | Profile | OS | Build ID | Cài/mở | API | 4 tab | 2D | 3D/AR | Ghi chú |
|------|-----|---------|----|----------|--------|-----|-------|----|-------|---------|
| | | development | Android | | | | | | | |
| | | development | iOS | | | | | | | |
| | | preview | Android | | | | | | | |
| | | preview | iOS | | | | | | | |

## Blocker

- Cần tài khoản Expo (quyền tạo project trong org) để có `EAS_PROJECT_ID`.
- Cần Apple Developer Program để ký build iOS (kể cả internal/ad-hoc); cần UDID thiết bị test.
- Cần URL API staging/production chính thức (https) để đặt `EXPO_PUBLIC_API_URL`.
- Asset hiện là bộ tạm theo màu thương hiệu; cần designer/PO duyệt trước khi submit store.
