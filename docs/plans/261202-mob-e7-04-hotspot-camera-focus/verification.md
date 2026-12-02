# Kiểm chứng và bàn giao MOB-E7-04

Nhánh `feat/mob-e7-04-hotspot-camera-focus`, PR đích `dev`. Base `65d45d01837a99475bb3419945529d90900751b1`. Commit mã cuối là `84a8dfeeee5a2da17aa6ef91d99d92df8c6ccd79`.

## Kiểm tra tự động

Windows, Node 24.8.0, npm 11.6.0, Expo SDK 52, React Native 0.76.9. Lệnh chạy từ `mobile/`. Jest giới hạn discovery trong `src app` vì máy có bản sao Android QA cục bộ dưới `.expo`. Full Jest dùng loopback cho server fixture của GLB loader.

| Lệnh | Kết quả |
| --- | --- |
| `npm ci --no-audit --no-fund --prefer-offline` | PASS. Cài 1.420 package từ lockfile trong thư mục cục bộ riêng. Cả 1.420 mục version và integrity khớp với bộ dependencies đã chạy Jest. Cảnh báo peer dependency và deprecation của base. |
| Baseline `npm test -- --ci --runInBand --roots src app` | 61 suite PASS, 1 suite SKIP. 280 test PASS, 0 FAIL, 2 SKIP. |
| Targeted Jest trong `src app` | 13 suite PASS. 113 test PASS, 0 FAIL, 0 SKIP. |
| Final `npm test -- --ci --runInBand --roots src app` | 62 suite PASS, 1 suite SKIP. 333 test PASS, 0 FAIL, 2 SKIP. |
| `npm run typecheck`, `npm run lint` | PASS. |
| Staged diff và diff với base | `git diff --check` PASS. |

Targeted filter là `hotspot|guidedCameraView|museumCollision|museumNavigation|TouchCameraController|TouchNavigationHud|GalleryRoomView|galleryPicking|roomModelManager`. Hai skip giống baseline, ở `glbValidation.test.ts` và `ArArtifactPlacementView.test.tsx` do thiếu fixture GLB từ `back-end/public/media/uploads/models`. Cảnh báo React `act(...)` của offline và catalogue xuất hiện ở cả baseline lẫn lượt cuối.

### Hermes bundle

Trên Windows, `npm run perf:bundle` dừng với `spawnSync npx ENOENT`. Lượt thành công dùng `EXPO_OFFLINE=1` và `node node_modules/expo/bin/cli export --platform android --platform ios --dump-sourcemap --output-dir .expo/hermes --max-workers 2` trong bản sao sạch từ `git archive` sau khi Metro chậm ở checkout có bản QA cũ. Đo tổng byte `.hbc` mỗi nền tảng, đối chiếu `mobile/scripts/bundle-budget.json`. Job Mobile trên Ubuntu chạy script CI gốc từ cùng commit mã và xác nhận 3.50 MiB cho mỗi nền tảng. [Log CI Mobile](https://github.com/ailabs26/ailabs-museum/actions/runs/46816216076/job/143238377277)

| Nền tảng | Kích thước đo được | Budget | Kết quả |
| --- | ---: | ---: | --- |
| Android | 3.664.972 byte | 4.194.304 byte | PASS |
| iOS | 3.666.324 byte | 4.194.304 byte | PASS |

## Đối chiếu hành vi

| Điều kiện | Bằng chứng |
| --- | --- |
| World target và framing | `GalleryRoomView.test.tsx` dùng mapper, raycast, snap slot và normalization thật để assert tọa độ. `guidedCameraView.test.ts` bao phủ hai nửa FOV, bán kính bounds, primitive, phía quan sát, wall margins và input không hợp lệ. |
| Đường nhìn và tuyến an toàn | Test tách collider đứng/đi từ visibility, giữ bục trống, kiểm tra góc thay thế và null. `museumCollision.test.ts` kiểm tra mọi segment theo production graph và tất cả điểm mẫu. |
| An toàn giữa hai frame | Tại `maxDelta = 0.05 s`, bản sampling ban đầu cho đoạn XZ từ `(-1.42009, -0.26418)` tới `(-1.48, -0.65291)` cắt góc bục trung tâm. Controller đi qua waypoint trước khi lấy mẫu segment tiếp theo. Test kiểm tra mọi cặp pose kề nhau ở delta tối đa và đích tại 30/60/120 FPS. |
| Vòng đời | Test bao phủ drag, pinch, joystick, command, reset, background, blur, 2D, thay thế cùng millisecond và đóng story. Manual input version được ghi lúc chọn để bắt cả input đến trước lần commit Canvas đầu tiên. |
| GLB và story | Pending đợi đúng checksum. Model lỗi, tọa độ thiếu và view không an toàn vẫn giữ story. Refetch đổi geometry context hủy intent, Previous/Next và chọn lại explicit có identity riêng. Kiểm tra không phát thêm analytics khi camera chạy, giữ Canvas và asset qua điều hướng story. |
| Reduced motion và viewport | Dùng view đã kiểm tra ở frame kế tiếp, kể cả khi hệ điều hành bật reduced motion giữa transition. Khi aspect đổi trong lúc chạy, lập lại tuyến từ pose hiện tại. Reduced motion có thể hiệu chỉnh một lần khi aspect thực đến sau frame đầu, kể cả nếu lần lập tuyến đầu trả null. Manual input, lựa chọn mới và đóng story hủy hiệu chỉnh. |
| Hồi quy | E7-01 helper, E7-02 marker và alpha picking, E7-03 panel và a11y, E6 focus hiện vật, GLB loader, AR và 2D thuộc full Jest. |

Hai helper gốc dùng mô hình visibility XZ và quyết định phía dựa trên offset hotspot. Kết quả hình học chứng minh độ an toàn đối với collider phòng và đường nhìn trong mô hình đó. Occlusion theo tam giác tự che của GLB cần quan sát trên từng fixture.

## Android native

LDPlayer 9, Android 9, GM1900, 1.080 × 1.920 px, 280 dpi, portrait. APK debug ARM64 có Expo GL từ E7-02, nạp mã `3fb945008e9fc59145ce005e99ef3ccdecd62a10` qua Metro. API fixture chạy cục bộ qua ADB reverse. Audio module của APK cũ báo `Cannot find native module 'ExponentAV'` lúc Router nạp route chi tiết 2D. Đóng LogBox để chạy gallery. Ảnh, UIAutomator XML, clip và server fixture ở `mobile/.expo/mob-e7-04-native/` cục bộ.

| Kịch bản | Quan sát | Kết quả |
| --- | --- | --- |
| `focus-primitive` · Marker mặt trước, Tiếp sang mặt sau | Phòng slotted có 2 hiện vật và 3 bục trống. Hiện vật chính từ `[0.03, 0, -2.02]` được snap về S01. Đích mặt trước dự kiến gần `[0, 2.47, 0.68]` và mặt sau gần `[0, 2.47, -4.68]`. Clip và ảnh giữa tuyến cho thấy camera đi qua hông bục. Tâm marker trên cả hai ảnh đích là khoảng `(539.5, 817.8)` px, trùng tâm Canvas. | PASS trên fixture |
| Trước, Tiếp liên tiếp | Trước đưa story về 1/3 và cho đúng ảnh góc trước. Hai lần Tiếp nhanh đưa story sang 3/3 và camera kết thúc ở mặt phải. | PASS |
| Drag và reset | Drag giữa transition giữ story ở 2/3. Hai ảnh sau drag cách nhau 2 giây có cùng SHA-256. Reset giữa request mới trở về góc ban đầu và story còn mở. | PASS |
| 2D rồi 3D | Tiếp hoạt động ở 2D. Quay lại giữ story 2/3 ở pose ban đầu của Canvas, không tự chạy request từ 2D. | PASS |
| `focus-glb` · Model GLB thật và reduced motion | GLB MASK tám lớp, SHA-256 `5aa0abb5956f13e779e52ca109eae44dd29f68691bc26b8427e741962ab7eb0d`, có authored điểm trước/sau ở local `[0.56, 1.15, ±0.42]`. Cả hai marker hiện gần tâm Canvas sau focus. Bật giảm chuyển động bằng cài đặt Android cho lượt Tiếp. Ảnh ở khoảng 250 ms và ảnh đích có cùng SHA-256. Đã khôi phục cài đặt. | PASS trên fixture |
| `focus-error` · GLB HTTP 404 | Placeholder và marker dự phòng hiển thị. Tap mở story authored 1/2, giữ khoảng nhìn xa và tiếp tục hiển thị placeholder. | PASS |
| `focus-blocked` · Legacy, góc ưu tiên bị chiếm | Bục khác tại `[0, 0, 0.8]` chiếm góc ưu tiên của hotspot mặt trước. Camera chọn vị trí gần hơn về phía hiện vật, hiện rõ marker ở tâm. Chọn điểm 3/3 nằm trong collider bục kia làm đổi story và highlight, giữ cùng góc camera. | PASS trên fixture |
| Marker mặc định, đóng story và Đến gần | Marker mặc định chỉ chọn vật cản, hiện thẻ thông tin. Đóng story giữ hiện vật đang chọn. Đến gần vẫn di chuyển camera. | PASS |
| Quality | Chuyển thủ công giữa Thấp và Cân bằng. Header và điều khiển phòng vẫn hiển thị. | PASS smoke |
| Smoke sau bản sửa viewport `84a8dfee` | Metro nạp bản sao sạch từ commit cuối. Bật reduced motion trước khi mở story. Marker mặt trước và mặt sau lần lượt được focus khi mở panel và bấm Tiếp. Ảnh chụp sau lượt đợi 250 ms và ảnh sau khi đợi thêm hai giây khớp nhau. Đã khôi phục cài đặt. | PASS smoke |

Các ca pinch đa điểm, joystick giữa transition, model tải chậm, app background/rời phòng giữa transition và thay đổi kích thước cửa sổ chính xác giữa hai frame được kiểm chứng bằng Jest. Các ca đó chưa có bằng chứng hình ảnh Android riêng. Lượt đổi cỡ chữ trên APK QA gặp lỗi lấy root UI trong lúc activity đang layout lại. Kết quả visual font scaling còn mở.

## iOS native

**IOS NATIVE NOT VERIFIED.** Host Windows không có Xcode, simulator iOS hoặc thiết bị iOS kết nối. Kiểm tra renderer, VoiceOver và occlusion trên iOS còn mở.

Điều kiện “Camera lia tới điểm, không chắn” có bằng chứng hình học tự động và hình ảnh trên các fixture Android nêu trên. DoD native hai nền tảng còn mở.

## Commit ledger

| No. | SHA | Message | Mục đích | Files | Kiểm chứng | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `fccd4c30` | `docs(mob): plan native hotspot camera focus [MOB-E7-04]` | Audit, kế hoạch và tiêu chí | `plan.md`, `commit-plan.md`, `test-matrix.md` | Baseline Jest, staged diff check | Committed |
| 2 | `5922a297` | `feat(mob): port guided hotspot camera views [MOB-E7-04]` | Framing, phía quan sát và góc thay thế | `museumCamera.ts`, `guidedCameraView.ts`, test guided view | 10 Jest PASS, lint mục tiêu | Committed |
| 3 | `6925b299` | `refactor(mob): share gallery model readiness guard [MOB-E7-04]` | Dùng chung kiểm tra asset đúng checksum | `roomModelManager.ts`, `GalleryRoomComponents.tsx` | 12 Jest PASS trên hai suite nguồn trước tích hợp | Committed |
| 4 | `19e1e3ef` | `feat(mob): route hotspot focus around gallery obstacles [MOB-E7-04]` | Tuyến và sampler trên production graph | `museumCollision.ts`, test collision | 13 Jest PASS, lint mục tiêu | Committed |
| 5 | `adbd8525` | `feat(mob): animate and cancel native hotspot focus [MOB-E7-04]` | Transition, waypoint, input version, reduced motion | `TouchCameraController.tsx`, test controller, `museumNavigation.ts` | 37 Jest PASS trên controller/HUD/navigation, typecheck, lint | Committed |
| 6 | `b48d2619` | `feat(mob): focus the camera from native hotspot stories [MOB-E7-04]` | Story, world target, readiness và supersession | `GalleryRoomView.tsx`, test gallery | 24 Jest PASS trên gallery/manager, typecheck | Committed |
| 7 | `3fb94500` | `fix(mob): stop hotspot focus when the room blurs [MOB-E7-04]` | Nối trạng thái route Expo Router | `app/room/[slug].tsx` | Full Jest, typecheck, lint, staged diff check | Committed |
| 8 | `84a8dfee` | `fix(mob): reframe reduced motion after native layout [MOB-E7-04]` | Hiệu chỉnh framing khi onLayout đến muộn | `TouchCameraController.tsx`, test controller | 3 ca hồi quy, targeted Jest 113 PASS, full Jest 333 PASS, typecheck, lint, Hermes, Android smoke | Committed |
| 9 | SHA ở báo cáo cuối | `docs(mob): record hotspot camera verification [MOB-E7-04]` | Ghi bằng chứng và ledger | `verification.md`, `commit-plan.md` | Review diff với base, kiểm tra số commit và trạng thái Git | Handoff |

Geometry, tuyến, controller, gallery, route và bản sửa viewport được tách theo điểm tích hợp có thể kiểm tra độc lập. Mỗi test đi với behavior tương ứng. Các tài liệu lập kế hoạch chung một commit để review cùng hợp đồng và ma trận. Tổng cộng chín commit, dưới giới hạn 30.

## Tích hợp tiếp

- E7-05 lấy `onHotspotSelected` cho hiệu ứng chọn story. Gallery vẫn coi tap lại cùng hotspot là yêu cầu camera mới và giữ callback chọn story ổn định.
- E8-01 có thể dùng lại `getGuidedView`, `planHotspotFocusRoute` và `sampleFocusRoute`. Lịch trình, tốc độ hành trình tour và lifecycle tour thuộc E8. [Kế hoạch](plan.md)
