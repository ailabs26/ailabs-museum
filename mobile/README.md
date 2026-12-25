# Aura Museum — Mobile (React Native + Expo)

Ứng dụng di động cho **visitor**. Plan chi tiết: [`docs/plans/261118-mobile-expo-visitor-app/`](../docs/plans/261118-mobile-expo-visitor-app/).

## Quyết định kiến trúc (MOB-E1-01)

Repo **không có root `package.json`** (back-end/front-end là project npm độc lập). Để giữ KISS và không phá CI hiện tại, `mobile/` được scaffold **độc lập** (có `package-lock.json` riêng), đúng theo pattern sẵn có — **không** ép npm workspaces ở giai đoạn này.

> Việc tách package `shared/` (helper + schema + i18n dùng chung web/mobile) để lại cho sau; trước mắt port trực tiếp helper thuần khi cần (xem `architecture.md`). Nâng lên workspaces có thể làm sau nếu nhu cầu chia sẻ code tăng.

## Yêu cầu

- Node 18+ (CI chạy Node 24)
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

## Maestro smoke test

Luồng [visitor smoke](maestro/smoke.yaml) mở app, kiểm tra năm tab, vào Catalogue và chi tiết hiện vật qua nút của phòng, rồi mở Tìm kiếm và Cài đặt. [Luồng phòng 3D](maestro/scene3d.yaml) dùng cùng API fixture trên localhost, nên có thể chạy độc lập với CMS và EAS. Chạy trên emulator/simulator dành cho test vì `launchApp` xóa dữ liệu của app trên thiết bị được chọn.

1. Cài dependency bằng `npm ci` trong `mobile/`. Cài [Maestro CLI 2.13.0](https://github.com/mobile-dev-inc/Maestro/releases/tag/cli-2.13.0) và Java 17. Khởi động Android emulator hoặc iOS simulator (macOS + Xcode).
2. Mở một terminal trong `mobile/` và chạy `node maestro/fixture.mjs`. Để tiến trình này chạy trong lúc test.
3. Trong terminal build, đặt biến môi trường cho debug build và Metro như sau.

   | Biến | Giá trị |
   | --- | --- |
   | `APP_ENV` | `development` |
   | `EXPO_PUBLIC_API_URL` | `http://127.0.0.1:8765/api` |
   | `MAESTRO_2D_SMOKE` | `1` |
   | `EXPO_PUBLIC_FLAG_SCENE3D` | `true` |
   | `EXPO_PUBLIC_FLAG_AR`, `EXPO_PUBLIC_FLAG_ANALYTICS`, `EXPO_PUBLIC_FLAG_OFFLINE_PREFETCH` | `false` |

   Đặt `MAESTRO_2D_SMOKE=1` trước khi Expo tạo thư mục native của debug build để bỏ plugin AR Viro trên Android x86_64 và iOS simulator. Phòng 3D vẫn dùng Expo GL và React Three Fiber. Với Android, chạy `adb reverse tcp:8765 tcp:8765` rồi `npx expo run:android`. Với iOS, chạy `npx expo run:ios`. Giữ Metro chạy và chọn đúng thiết bị nếu có nhiều emulator/simulator đang mở.
4. Trong terminal khác, chạy lệnh sau từ `mobile/`.

   ```bash
   mkdir -p maestro-results
   git rev-parse HEAD > maestro-results/checkout-sha.txt
   maestro test -e MOTION=full --debug-output maestro-results/debug --format junit \
     --test-output-dir maestro-results/artifacts --output maestro-results/junit.xml maestro/
   ```

   Lặp lại với giảm chuyển động bật trong hệ điều hành và `-e MOTION=reduced`, dùng thư mục kết quả khác để giữ bằng chứng. Biến này chỉ khai báo kết quả mong đợi. CI chạy Android tắt animation và iOS mặc định. Để chạy riêng một luồng, thay `maestro/` ở cuối lệnh bằng tên file YAML.

Trong `smoke-gallery`, chờ camera báo đã đến từng hiện vật, kiểm tra tạm dừng, chuyển bước, tiếp tục và đưa app ra nền. Chọn điểm trên bình qua danh sách của phòng, duyệt hai đoạn rồi quay lại 3D để kiểm tra lựa chọn. Trong `missing-model`, API trả 404 khi tải GLB. Phải có nút chuyển về danh sách 2D và đường quay lại Rooms. Đối chiếu ảnh camera, story, lỗi GLB với JUnit và log fixture cùng SHA. Chạm trực tiếp marker trên mesh, AR và chất lượng hiển thị trên máy thật vẫn cần kiểm tra riêng.

Workflow [Mobile Maestro](../.github/workflows/mobile-maestro.yml) chạy debug build trên Android API 35 và iOS Simulator cho PR vào `dev` có thay đổi ở harness hoặc workflow. Artifact `maestro-<platform>-<SHA>` giữ JUnit, ảnh khi lỗi và log của build, Metro, fixture và Maestro. Khi ghi nghiệm thu, đính kèm SHA, thiết bị/OS và kết quả từ lần chạy native. Nghiệm thu bản phát hành vẫn theo [#268](https://github.com/ailabs26/ailabs-museum/issues/268).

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
| `auramuseum://posts/<slug>` | Bài viết đã xuất bản |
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
    (tabs)/                  Trang chủ · Bộ sưu tập · Tham quan · Bài viết · Của tôi
    posts/[slug].tsx         bài viết: đọc, tim, bình luận, chia sẻ
    compare.tsx              so sánh 2–3 hiện vật
    search.tsx, settings.tsx tìm kiếm và cài đặt (không còn là tab)
    room/[slug].tsx          nested stack (deep link /room/:slug) — phòng 3D
    ar-exhibit.tsx           xem 1 hiện vật trong AR (?roomSlug&exhibitId)
    +not-found.tsx
  src/
    features/scene3d/        Phòng Rotunda, GLB, sơ đồ và điều hướng 3D
    features/collection/     tab Bộ sưu tập: sân khấu hiện vật, đổi phòng, danh mục
    features/posts/          bài viết và bình luận
    features/ai/             trợ lý bảo tàng (ẩn khi API báo tắt)
    features/{notes,reading,compare}/  ghi chú, chế độ đọc, so sánh (lưu trên máy)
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

## Di chuyển trong phòng 3D

Dùng joystick bên trái để đi và vuốt bằng ngón khác để nhìn quanh. Chạm **↑** hoặc **↓** để nâng hoặc hạ một bước, giữ để di chuyển liên tục. Thả nút để giữ độ cao. Muốn xem hiện vật từ trên xuống, giữ **↑** rồi vuốt xuống trên vùng nhìn. Chụm hoặc tách hai ngón trên vùng nhìn để lùi hoặc tiến. Chọn **↺** để đặt lại góc nhìn ban đầu.

### Đối chiếu phòng 3D với web

Phòng Rotunda rộng 35 m, sâu 36 m và cao 12 m. Khi vào phòng, camera ở
`[0, 1.7, 14.4]`. Mở **Sơ đồ phòng**, chọn một hiện vật, thử **Đến gần** rồi
đổi giữa 2D và 3D. Kiểm tra cả khung tranh ở hai tường bên phòng Nghệ thuật
và khoảng trống dưới các mô hình treo trong phòng Công nghệ.

- `gallerySlots.ts` kiểm tra tọa độ CMS theo giới hạn nhập liệu 14 × 16 × 5 m.
  `presentGallery` chuyển bố cục sang tọa độ trưng bày đúng một lần cho
  cảnh, sơ đồ, điểm tương tác, va chạm và tour. Phòng theo mẫu giữ đủ năm
  bục kể cả khi có bục trống.
- `galleryCollection.ts` đối chiếu slug, ID và SHA-256 của GLB. Khi thay mô
  hình hoặc chỉnh góc xoay trong CMS, kiểm tra lại kích thước và điểm tiếp
  xúc trước khi cập nhật bố cục. Mô hình chưa khớp dùng vị trí đã xuất bản.
- Chạy `npm test -- --runInBand galleryPresentation GalleryRoomView glbLoader.integration`
  từ thư mục `mobile`. Kiểm thử dùng [số đo phòng web](../docs/tasks/grand-gallery/)
  làm mốc. Phòng có nhiều mô hình Draco có thể cần thêm thời gian giải mã
  khi mở trên giả lập. Kính dùng độ trong suốt thay cho khúc xạ trên Expo GL.
- Sau khi đổi thư viện 3D, chạy `npm run perf:bundle` để kiểm tra giới hạn
  Hermes 4 MiB trên từng nền tảng. Expo SDK 52 dùng tùy chọn tối ưu đồ thị
  và loại bỏ mã thừa khi xuất bản. Kiểm tra lại các tùy chọn Metro khi nâng SDK.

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
