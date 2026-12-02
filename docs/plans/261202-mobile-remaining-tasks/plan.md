# Plan — Mobile: các task còn lại sau phiên 02/12/2026

> Ngày lập: 2026-12-02 · Phạm vi: `mobile/` · Nguồn task: `docs/plans/261118-mobile-expo-visitor-app/task-breakdown.md`
> Quy ước: mỗi task 1 branch từ `dev` (`feat/mob-<task>-<slug>`), commit nhỏ `feat(mob): … [MOB-Ex-yy]`, PR vào `dev`.
> Mỗi task xong phải: `npm run typecheck && npm run lint && npm test -- <thư mục liên quan>` xanh.

## 0. Trạng thái hiện tại

### Đã xong ở phiên 02/12 (local, CHƯA push)

| Branch | Task | Commit |
| --- | --- | --- |
| `feat/mob-e8-01-guided-camera-path` | E8-01 port `museumCamera` + `guidedCameraPath` | 3 |
| `feat/mob-e7-05-hotspot-haptics` | E7-05 haptic + reduced motion | 6 |
| `feat/mob-e5-03-image-viewer` | E5-03 `ImageViewerModal` pinch-zoom + alt | 5 |
| `feat/mob-e10-i18n` | E10-01/02/03 locale, loader CMS, provider, format | 8 |

### Việc tồn đọng ngay (Bước 1)

1. **Hoàn tất E10** trên `feat/mob-e10-i18n`:
   - Bọc `I18nProvider` trong `app/_layout.tsx` (bên trong `QueryProvider`, vì dùng `useQuery`).
   - `src/features/settings/LanguageSettings.tsx`: danh sách 6 `LOCALES`, `accessibilityRole="radio"` + `accessibilityState.checked`, gọi `setLocale`; gắn vào `app/(tabs)/settings.tsx`. Test RNTL: chọn `en` → `useI18n().locale === 'en'`.
   - Đổi vài chuỗi tab/header sang `t('ui.mobile.tabs.rooms', 'Phòng')` làm mẫu (không cần dịch toàn app trong task này).
   - Chạy full `typecheck/lint/test`.
2. **Push 4 branch + mở 4 PR vào `dev`** (chờ người dùng xác nhận trước khi push).
   - Thứ tự merge đề xuất: E8-01 → E7-05 → E5-03 → E10 (E8-01 là nền cho E7-04/E8-02).

## 1. Task code được — làm theo thứ tự

Thứ tự theo phụ thuộc: **E7-04 → E8-02 → E8-03 → E8-04 → E6-07 → E9-04**, rồi kiểm lại E4-05/E6-03.

### 1.1 MOB-E7-04 — Camera focus tới hotspot (est 3–4h)

Branch: `feat/mob-e7-04-hotspot-camera-focus` (từ `dev` sau khi merge E8-01).

Hiện trạng: `TouchCameraController` nhận `focusRequest: FocusExhibitRequest` và bay theo `planExhibitFocusRoute` (chỉ khung cả hiện vật). Chọn hotspot chưa lia camera.

Các bước / commit:
1. `focusTarget.ts`: hàm `resolveHotspotFocus(display, displays, hotspotTarget, bounds, aspect, fov)` → gọi `getGuidedView(..., hotspotTarget)`; `null` thì fallback `getGuidedView` không hotspot. Test: hotspot mặt sau → camera đứng phía sau; hotspot bị chắn → fallback.
2. Mở rộng `FocusExhibitRequest` thêm `view?: MuseumCameraView`; `TouchCameraController` dùng `buildGuidedPath` + `sampleGuidedPath` + `getGuidedDuration` khi có `view` (giữ đường cũ khi không có). `reducedMotion` → nhảy thẳng tới đích (đã có nhánh `if (reducedMotion)`).
3. `GalleryRoomView.handleSelectHotspot` phát `setFocusRequest({ exhibit, displays, view, issuedAt })`; lấy `hotspotTarget` từ `getHotspotWorldTarget`, bounds từ `getArtifactFocusBounds`.
4. Test `GalleryRoomView.test.tsx`: chạm marker → `TouchCameraController` nhận `focusRequest.view.target` = world target của hotspot.

DoD: "Camera lia tới điểm, không chắn" — test đường bay không cắt collider (tái dùng `assertSafe` style).

### 1.2 MOB-E8-02 — `useGuidedCameraTour` (est 1 ngày)

Branch: `feat/mob-e8-02-guided-tour-hook`.

Nguồn web: `front-end/src/reducers/museumReducer.ts` (phần guided tour), `interfaces/guidedTour.ts`, `helpers/guidedTourSelectors.ts`, `helpers/guidedDwellClock.ts`, `helpers/tourOrder.ts`, `helpers/buildGuidedTourSteps.ts`, `hooks/useGuidedCameraTour.ts`.

Commit:
1. `src/features/tour/guidedTourTypes.ts` + `guidedTourReducer.ts` (START/NEXT/PREVIOUS/PAUSE/RESUME/EXIT/RECONCILE_ROOM) — port kèm test từ `museumReducer.test.ts` (chỉ phần tour).
2. `guidedTourSelectors.ts` + `buildGuidedTourSteps.ts` (dùng `sortForTour`: `displayOrder` rồi `id`; mobile đã có `displayOrder` trong `PublicRoomExhibitPayload`) + test.
3. `guidedDwellClock.ts` (port nguyên, `now = () => Date.now()` vì RN không chắc có `performance.now`) + test fake timers.
4. `GuidedTourProvider` (context + `useReducer`) — mobile chưa có `MuseumContext`, nên tạo provider riêng bọc màn `room/[slug]`.
5. `useGuidedCameraTour(room, isOpen, onSelect)`: thay `document.visibilitychange` bằng `AppState` (`background`/`inactive` → `onManual()` = pause). Trả `{ tour, camera, phase, ready, pause, canStart, start }` y như web.
6. Test hook bằng `renderHook`: start → request exhibit 1; `onResult(arrived)` → dwell 15s → next; AppState background → paused; request cũ bị bỏ qua (`isCurrent`).

DoD: "Tour chạy qua các bước".

### 1.3 MOB-E8-03 — Guided tour bar UI (est 3–4h)

Branch: `feat/mob-e8-03-guided-tour-bar` (sau E8-02, cần E10 cho `t()`).

1. Port `GUIDED_TOUR_MESSAGES` (6 ngôn ngữ) từ `front-end/src/helpers/guidedTourMessages.ts` → `src/features/tour/guidedTourMessages.ts`; key CMS giữ nguyên `ui.guided.*`.
2. `GuidedTourBar.tsx`: idle → nút "Bắt đầu tour" (disabled khi `!ready || !canStart`, kèm chữ `empty`); đang chạy → trạng thái `accessibilityLiveRegion="polite"` + `accessibilityRole="text"`: `{i}/{total} hiện vật · {phase}`; nút Trước / Tạm dừng-Tiếp tục / Tiếp / Thoát (dùng `Button`, target ≥ 44pt, `accessibilityLabel` theo `t`).
3. Gắn vào `GalleryRoomView` (chỉ ở chế độ 3D), truyền `controller`.
4. Test RNTL: đủ nút, disabled đúng trạng thái, label đổi theo locale `en`.

DoD: "Điều khiển đầy đủ, a11y".

### 1.4 MOB-E8-04 — Đồng bộ tour ↔ chọn hiện vật/hotspot (est 3–4h)

Branch: `feat/mob-e8-04-tour-selection-sync`.

1. `camera` binding của E8-02 nối vào `TouchCameraController`: khi `request` đổi → tính `getGuidedView` và bay; tới nơi gọi `onResult(request,'arrived')`, không tìm được view → `'blocked'`; người dùng chạm/kéo camera → `onManual()`.
2. `GalleryRoomView`: người dùng tự chọn hotspot/hiện vật khi tour `running` → `tour.pause()` giữ nguyên bước hiện tại (không nhảy bước). Kết thúc story panel không tự resume.
3. Tour đến bước mới → `commitSelection(display, null)` để card/analytics đồng bộ; không rung (haptic chỉ cho thao tác của người dùng).
4. Test: tour chạy bước 2 → chạm hotspot bước 3 → status `paused`, `currentIndex` vẫn 1; resume → tiếp từ bước 2.

DoD: "Chọn hotspot tạm dừng tour đúng bước".

### 1.5 MOB-E6-07 — 2D fallback khi GLB/WebGL lỗi (est 3h)

Branch: `feat/mob-e6-07-2d-fallback`.

Hiện trạng: đã có `Scene3DErrorBoundary onFallback2D={() => setViewMode('2d')}` cho lỗi render. Thiếu:
1. Lỗi tạo GL context (`expo-gl` `onContextCreate` lỗi / `Canvas` không khởi tạo) → chuyển 2D + toast "Thiết bị không hỗ trợ 3D, đang hiển thị danh sách".
2. Mọi GLB trong phòng đều `failed` (`modelStates`) → banner gợi ý chuyển 2D (không tự chuyển nếu còn placeholder dùng được).
3. Ở chế độ 2D vẫn đọc được tên/mô tả/hotspot story (kiểm tra danh sách 2D hiện có đủ, bổ sung mô tả nếu thiếu).
4. Test: ném lỗi trong Canvas mock → thấy danh sách 2D + nội dung hiện vật; tất cả loader reject → thấy banner.

DoD: "Lỗi 3D vẫn đọc nội dung".

### 1.6 MOB-E9-04 — Thoát AR + khôi phục trạng thái (est 3h)

Branch: `feat/mob-e9-04-ar-exit-restore`.

Hiện trạng: `app/ar-exhibit.tsx` — `onExit={() => router.back()}` (giữ màn phòng nếu nó còn trên stack), nhưng `onFallback3D` dùng `router.replace` → mất trạng thái; vào thẳng AR qua deep link thì `back()` không có màn trước.
1. `src/features/ar/arReturnState.ts`: lưu `{ roomSlug, exhibitId, hotspotId?, viewMode }` (module-level store hoặc query param) trước khi mở AR từ `GalleryRoomView.onOpenAr`.
2. `onExit`/`onFallback3D`: `router.canGoBack()` → `back()`; không thì `replace('/room/[slug]', { slug, exhibitId, hotspotId })`.
3. `room/[slug].tsx` + `GalleryRoomView` nhận `initialExhibitId`/`initialHotspotId` để chọn lại hiện vật/hotspot.
4. Dừng phiên AR sạch (Viro unmount) — kiểm không còn listener; Android back button (`BackHandler`) cũng đi cùng luồng.
5. Test: mở AR từ phòng → thoát → card hiện vật + hotspot story đúng như trước.

DoD: "Về màn trước nguyên trạng".

### 1.7 Kiểm lại task "nghi đã xong"

- **E4-05 Deep link**: `app.config.ts` có `scheme: 'auramuseum'`. Kiểm `auramuseum://room/<slug>` và `auramuseum://exhibit/<id>?roomSlug=` mở đúng màn (test bằng `expo-router/testing-library` `renderRouter` + `npx uri-scheme open` trên máy). Thiếu thì bổ sung `+native-intent.tsx` hoặc params.
- **E6-03 Normalize model**: `normalizeModel` có trong `glbValidation.ts`; đối chiếu test với `front-end/src/helpers/modelNormalization*.test.ts` — thiếu case nào thì port thêm, cập nhật README.

## 2. Task cần máy thật / tài khoản / công cụ ngoài

| Task | Phần AI làm được trước | Phần cần người |
| --- | --- | --- |
| E11-01 A11y audit | Rà code: label, role, target ≥ 44pt, contrast token; báo cáo `docs/plans/reports/` | Đo contrast/focus trên máy |
| E11-02 Screen reader | Thêm `accessibilityLanguage` từ `toBcp47(locale)`, thứ tự focus, live region | Chạy VoiceOver/TalkBack toàn luồng |
| E14-02 Maestro harness | `mobile/.maestro/` + `smoke.yaml` (mở app → tab Phòng → vào phòng), script `npm run e2e` | Cài Maestro CLI, emulator |
| E14-03 E2E catalogue→detail→audio | Flow yaml + `testID` còn thiếu | Chạy trên emulator |
| E14-04 E2E 3D→hotspot→tour | Flow yaml (sau E8-04) | Chạy trên máy có GL |
| E14-05 Device matrix | Template bảng trong `docs/` | Thiết bị iOS/Android thật |
| E1-05/06/07 EAS | `eas.json` đã có | Tài khoản Expo/Apple/Google |
| E15-01..04 Release | Viết privacy manifest, checklist release/rollback | Ảnh store, build, nộp |

## 3. Ước lượng

| Nhóm | Thời gian |
| --- | --- |
| Hoàn tất E10 + push/PR | 0.5–1h |
| E7-04, E8-02, E8-03, E8-04 | ~2 ngày công |
| E6-07, E9-04, kiểm E4-05/E6-03 | ~1 ngày công |
| Phần chuẩn bị cho nhóm cần thiết bị | ~0.5–1 ngày |

## 4. Rủi ro

- Port reducer tour phải khớp hành vi web (test web là nguồn chân lý) — chép test trước, code sau.
- `TouchCameraController` đã phức tạp; E7-04/E8-04 cùng sửa → làm tuần tự, không song song.
- Test jest dùng react-query: luôn `gcTime: Infinity` + `waitFor` (notifyManager dùng `setTimeout`).
- Hermes Intl có thể thiếu dữ liệu một số locale → `format.ts` đã có fallback; kiểm trên máy thật.

## Câu hỏi mở

- Có push 4 branch hiện tại và mở PR ngay không, hay gộp?
- E8-03: thanh tour có cần nút "Tiếp tục ở 2D" như web (`guided2d`) không? (web có `useGuidedTour2D`, mobile chưa có task riêng).
- E7-05: hiện tắt rung khi OS bật giảm chuyển động — có muốn thêm công tắc rung riêng trong Cài đặt không?
