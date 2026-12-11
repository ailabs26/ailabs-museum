# Aura Museum — Mobile (React Native + Expo)

Ứng dụng di động cho **visitor**. Plan chi tiết: [`docs/plans/261118-mobile-expo-visitor-app/`](../docs/plans/261118-mobile-expo-visitor-app/).

## Quyết định kiến trúc (MOB-E1-01)

Repo **không có root `package.json`** (back-end/front-end là project npm độc lập). Để giữ KISS và không phá CI hiện tại, `mobile/` được scaffold **độc lập** (có `package-lock.json` riêng), đúng theo pattern sẵn có — **không** ép npm workspaces ở giai đoạn này.

> Việc tách package `shared/` (helper + schema + i18n dùng chung web/mobile) để lại cho sau; trước mắt port trực tiếp helper thuần khi cần (xem `architecture.md`). Nâng lên workspaces có thể làm sau nếu nhu cầu chia sẻ code tăng.

## Yêu cầu

- Node 18+ (đã test với 18.20.x)
- Expo SDK 52, CLI qua `npx expo` / `npx eas`
- iOS: Xcode + simulator · Android: Android Studio + emulator

## Cài đặt & chạy

```bash
cd mobile
npm install
npm start          # mở Expo dev server
npm run ios        # chạy iOS simulator
npm run android    # chạy Android emulator
npm run typecheck  # kiểm tra kiểu
npm run lint       # ESLint
npm test           # Jest + RNTL
```

### Tương thích Expo SDK

`npx expo install --check` phải exit 0. `eslint-config-expo` được loại khỏi kiểm tra (`expo.install.exclude`
trong `package.json`): bản SDK 52 đề xuất (`~8.0.1`) không có flat config (`flat.js`) mà `eslint.config.mjs`
cần cho ESLint 9, nên giữ `9.2.0`. Chỉ bỏ exclude khi nâng SDK lên bản có `eslint-config-expo` hỗ trợ flat config.

## Biến môi trường

Không commit `.env`. Các biến (tạo file `.env` cục bộ hoặc đặt qua EAS):

| Biến | Giá trị | Ý nghĩa |
| --- | --- | --- |
| `APP_ENV` | `development` \| `staging` \| `production` | Chọn môi trường; quyết định API mặc định |
| `EXPO_PUBLIC_API_URL` | URL | API base URL. **Bắt buộc ở mọi `APP_ENV`**, staging/production phải `https://`; build EAS đặt qua EAS environment variables. Xem `.env.example` |
| `EAS_PROJECT_ID`, `EAS_OWNER` | chuỗi | Gắn `extra.eas.projectId`/`owner` cho EAS Build/Update; thiếu thì CLI hỏi khi build |
| `RCT_METRO_PORT` | số | Cổng Metro dev server (mặc định 8081) |
| `EXPO_PUBLIC_SENTRY_DSN` | DSN | Bật Sentry (đặt qua EAS secret); rỗng thì không khởi tạo |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | chuỗi | Chỉ khi build EAS: tải sourcemap lên Sentry. Thiếu org/project thì bỏ qua bước này |
| `EXPO_PUBLIC_FLAG_<TÊN>` | `true` \| `false` | Ghi đè feature flag: `SCENE3D`, `AR`, `ANALYTICS`, `OFFLINE_PREFETCH` (mặc định theo `APP_ENV`, xem `src/config/feature-flags.ts`) |

`app.config.ts` đọc các biến này và đưa vào `extra`; code đọc qua `src/config/env.ts`.

## Liên kết vào ứng dụng

Dev build của Aura Museum đăng ký scheme `auramuseum`. Dùng slug phòng và UUID hiện vật đã xuất bản khi thử các link sau.

| Link | Đích |
| --- | --- |
| `auramuseum://catalogue/ceramics` | Catalogue 2D của phòng |
| `auramuseum://room/ceramics?exhibitId=<uuid>&hotspotId=<uuid>` | Phòng 3D với hiện vật và hotspot thuộc phòng khi tính năng 3D bật |
| `auramuseum://exhibit/<uuid>?slug=ceramics` | Chi tiết hiện vật trong phòng chỉ định |
| `auramuseum://e/<uuid>` | Chi tiết hiện vật theo ID ổn định, ứng dụng tra phòng hiện tại qua public API |

Kiểm Expo Web bằng `npm run web` rồi mở `http://localhost:8081/e/<uuid>` với API đã cấu hình. Trên dev build đã cài, thay UUID ví dụ bằng một hiện vật public trong môi trường test.

```bash
adb shell am start -W -a android.intent.action.VIEW -d 'auramuseum://e/11111111-1111-4111-8111-111111111111' com.auramuseum.mobile
xcrun simctl openurl booted 'auramuseum://e/11111111-1111-4111-8111-111111111111'
```

Thử khi app đã đóng, rồi thử lại từ Search hoặc một phòng đang mở. Kiểm Back, link sai, đổi phòng và chế độ offline với phòng đã tải. QR HTTPS hiện dẫn tới Web. Trạng thái Universal Links/App Links phụ thuộc cấu hình domain và signing của TV1. [Task Deep Link và kết quả QA](../docs/tasks/mobile-deep-link-navigation.md)

## Cấu trúc

```
mobile/
  app/                       expo-router (file-based)
    _layout.tsx              Stack gốc + providers
    (tabs)/                  Trang chủ · Phòng · Tìm kiếm · Cài đặt
    room/[slug].tsx          nested stack (deep link /room/:slug) — phòng 3D
    ar-exhibit.tsx           xem 1 hiện vật trong AR (?roomSlug&exhibitId)
    glb-preview.tsx          xem thử 1 GLB
    spike-3d.tsx, spike-ar.tsx  màn spike E6-01 / E9-01
    +not-found.tsx
  src/
    features/scene3d/        3D engine: GLB pipeline, phòng 5 bục, điều hướng, va chạm, tầng chất lượng
    features/ar/             AR: kiểm tra thiết bị, cầu nối Viro, đặt hiện vật, hotspot
    theme/                   design tokens + ThemeProvider (dark mode)
    components/layout/        Screen (SafeArea), AppHeader
    hooks/                   useReducedMotion
    config/                  env runtime + feature flags (isFeatureEnabled)
  app.config.ts              cấu hình động theo APP_ENV
  eas.json                   build/submit profiles
```

## Build & phát hành (EAS) — runbook

> Các bước này **cần tài khoản Expo + Apple Developer + Google Play Console** nên chưa chạy trong môi trường dev hiện tại.

```bash
npx eas login
npx eas init                         # tạo/gắn project → lấy projectId, đặt EAS_PROJECT_ID (không sửa app.config)
# Đặt biến cho từng EAS environment (development/preview/production) — không ghi vào eas.json, không commit:
npx eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://<staging-api>/api --visibility plaintext
npx eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<prod-api>/api --visibility plaintext
npx eas build --profile development --platform all   # dev client (MOB-E1-05)
npx eas build --profile preview --platform all       # internal test
npx eas build --profile production --platform all    # store build
npx eas submit --profile production --platform ios    # TestFlight (MOB-E1-06)
npx eas submit --profile production --platform android# Play internal (MOB-E1-06)
npx eas update --channel preview --environment preview --message "..."  # OTA (MOB-E1-07), rollback: docs/tasks/mobile-eas-ota-updates.md
```

## Trạng thái task TV1

| Task | Mô tả | Trạng thái |
| --- | --- | --- |
| MOB-E1-01 | Scaffold Expo app + chốt monorepo | ✅ Code xong (cần `npm install` để chạy) |
| MOB-E1-02 | ESLint + Prettier | ✅ |
| MOB-E1-03 | expo-router skeleton (tabs + stack) | ✅ |
| MOB-E1-04 | app.config env + icon/splash | ✅ Config + asset tạm theo brand · ⚠️ chờ designer duyệt asset |
| MOB-E2-01 | Theme tokens | ✅ |
| MOB-E2-04 | Layout (SafeArea/Header) | ✅ |
| MOB-E2-05 | Dark mode + reduced motion tokens | ✅ |
| MOB-E11-04 | Reduced motion toàn app | ✅ (hook sẵn sàng) |
| MOB-E14-01 | Jest + RNTL + test mẫu | ✅ |
| MOB-E1-05/06/07 | EAS Build/Submit/OTA | ⚙️ Config `eas.json` xong · ⏳ cần tài khoản để chạy |
| MOB-E15-01..04 | Release & store | ⚙️ Privacy manifest, quyền, submit profile xong · ⏳ cần tài khoản + build thật — checklist: `docs/tasks/mobile-release-internal-distribution.md` |
| MOB-E6-07 | 2D fallback | ⏳ chờ 3D engine (TV4, MOB-E6) |
| MOB-E9-04 | Thoát AR | ⏳ chờ AR (TV4, MOB-E9) |

## Trạng thái task TV4 (3D & AR Engine)

Tài liệu kỹ thuật: [`docs/architecture/mobile/`](../docs/architecture/mobile/README.md).

| Task | Mô tả | Trạng thái |
| --- | --- | --- |
| MOB-E6-01 | Spike r3f/native + expo-gl, đo FPS | ✅ Merged · ⏳ đo 60 FPS trên máy thật |
| MOB-E6-02 | Tải GLB + kiểm tra nhị phân + cache LRU | ✅ Merged |
| MOB-E6-04 | Phòng 5 bục + nhiều hiện vật | ✅ Merged |
| MOB-E6-05 | Camera cảm ứng | ✅ Merged |
| MOB-E6-06 | Va chạm + tìm đường | ✅ Merged |
| MOB-E6-08 | Tầng chất lượng theo thiết bị | Đã áp dụng profile vào đèn, texture và cache GLB · chờ số đo máy thật |
| MOB-E9-01 | Spike AR (Viro, ARKit/ARCore) | ✅ Merged · ⏳ cần EAS dev build trên máy thật |
| MOB-E9-02 | Đặt hiện vật lên mặt phẳng + xoay/zoom | ✅ Merged · ⏳ kiểm chứng trên máy thật |
| MOB-E9-03 | Hotspot overlay trong AR | ✅ Merged · ⏳ kiểm chứng chạm marker trên máy thật |

Engine 3D/AR đã có trên `dev`, nên MOB-E6-07 và MOB-E9-04 của TV1 có thể bắt đầu — xem
[hướng dẫn tích hợp](../docs/architecture/mobile/08-integration-guide.md).

## Chưa kiểm chứng (DoD gap)

Môi trường hiện tại **chưa chạy `npm install`/build/device** nên chưa xác minh được app khởi động trên iOS/Android. Người làm cần:
`npm install` → `npx expo install --fix` (đồng bộ version theo SDK) → `npm run typecheck && npm run lint && npm test` → `npm run ios/android`.
