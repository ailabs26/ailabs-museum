# MOB-E7-03 — Kiểm chứng và bàn giao

Base `90d047f6a2b0bcf844d9a74387fc0c014992e45f`. PR #229, #231 và #232 đã merge vào `dev` theo GitHub và merge history. [Audit phụ thuộc](plan.md)

## Kiểm chứng tự động

Windows, Node `24.8.0`, npm `11.6.0`, Expo SDK 52 và React Native `0.76.9`. Chạy lệnh từ `mobile/`. Jest dùng `--roots src app` để giới hạn discovery vào checkout đang kiểm chứng. Một bản sao Android QA cũ trong `.expo/native-qa/app` xuất hiện trong discovery toàn thư mục và báo lỗi mock React Native. Full Jest và loader integration chạy với quyền loopback để các HTTP server fixture lắng nghe.

| Lệnh / suite | SUITE PASS / FAIL / SKIP | TEST PASS / FAIL / SKIP | Kết quả |
| --- | --- | --- | --- |
| `npm ci --no-audit --no-fund` | — | — | PASS, cài 1.420 package theo lockfile. Có cảnh báo peer/deprecation của dependency base. |
| Baseline `npm test -- --ci --runInBand --roots src app` trước khi sửa source | 60 / 0 / 1 | 267 / 0 / 2 | PASS |
| `npm run typecheck`, `npm run lint` | — | — | PASS |
| `hotspotStory.test` | 1 / 0 / 0 | 2 / 0 / 0 | PASS |
| `artifactHotspots.test` | 1 / 0 / 0 | 7 / 0 / 0 | PASS |
| `HotspotStoryPanel.test` | 1 / 0 / 0 | 10 / 0 / 0 | PASS |
| `GalleryRoomView.test` | 1 / 0 / 0 | 11 / 0 / 0 | PASS |
| `galleryPicking.test` | 1 / 0 / 0 | 3 / 0 / 0 | PASS |
| HUD, navigation, camera, mapper, marker, GLB loader và AR placement | 6 / 0 / 1 | 30 / 0 / 1 | PASS, một skip fixture đã có trên base |
| Gallery, HUD và panel sau sửa bố cục hẹp | 3 / 0 / 0 | 27 / 0 / 0 | PASS |
| Final `npm test -- --ci --runInBand --roots src app` | 61 / 0 / 1 | 280 / 0 / 2 | PASS |

Hai skip giữ nguyên từ baseline. `glbValidation.test.ts` và `ArArtifactPlacementView.test.tsx` cần fixture `.glb` dưới `back-end/public/media/uploads/models`. Các cảnh báo `act(...)` của offline/catalogue xuất hiện ở cả baseline và lượt cuối.

`npm run perf:bundle` báo `spawnSync npx ENOENT` trên Windows kể cả ở baseline. Lượt cuối tại `688af703` đặt `EXPO_OFFLINE=1`, `EXPO_NO_TELEMETRY=1` và chạy `node node_modules/expo/bin/cli export --platform android --platform ios --dump-sourcemap --output-dir <temp-dir> --max-workers 2`. Phép đo so tổng byte `.hbc` mỗi nền tảng với `scripts/bundle-budget.json`.

| Nền tảng | Tổng byte Hermes | Budget (byte) | Kết quả |
| --- | ---: | ---: | --- |
| Android | 3.657.524 | 4.194.304 | PASS |
| iOS | 3.658.876 | 4.194.304 | PASS |

## Điều kiện nghiệm thu

| Điều kiện | Kết quả tự động | Bằng chứng |
| --- | --- | --- |
| Duyệt điểm authored | PASS | Marker 3D, nút 2D, Previous/Next đi qua cùng handler. Test cover ID trùng giữa exhibit, thứ tự CMS, hai biên, điểm duy nhất và default marker. |
| Đọc tiến độ và nội dung | PASS | Vị trí `index + 1` trên tổng số điểm hiện tại, heading, body nguyên văn hoặc fallback, heading fallback về tên hiện vật. |
| Nhận thông báo accessibility | PASS cho hợp đồng JS | Một live region Android, native queue iOS, nút độc lập và trạng thái disabled. Rerender body/model và thao tác disabled không lặp thông báo. |
| Vòng đời selection và hồi quy | PASS | Dữ liệu mới cập nhật label/body, thứ tự và tổng. Đổi phòng, xóa dữ liệu hoặc chọn hiện vật đóng story. Chuyển mode giữ điểm hợp lệ. Canvas và object GLB giữ identity khi duyệt. |

Chi tiết các kịch bản và điều kiện thiết bị nằm trong ma trận. [Ma trận test](test-matrix.md)

## Android native

LDPlayer 9, Android 9, model GM1900, 1.080 × 1.920 px ở chế độ dọc, mật độ 280 dpi. Dùng APK RN debug ARM64 từ lượt QA E7-02 với Expo GL. Metro chạy JS từ `c7976735db74969381b45dc4377a1f7c32565409` cho lượt chức năng và `688af703` cho lượt chốt responsive. `adb reverse` kết nối Metro và API fixture cục bộ. Fixture `mask-8` dùng GLB `MASK` tám lớp từ E7-02 và ba hotspot authored. Phòng `mask-1` dùng một hotspot authored.

APK cũ báo `Cannot find native module 'ExponentAV'` khi Expo Router nạp route audio từ PR #232. Đóng LogBox cho phép route gallery chạy. Kết quả tại đây áp dụng cho gallery trên APK QA đó. Ảnh và XML UIAutomator thực tế nằm trong `mobile/.expo/native-qa/mob-e7-03-evidence/` cục bộ.

| Kịch bản | Kỳ vọng | Thực tế | Trạng thái | Bằng chứng |
| --- | --- | --- | --- | --- |
| Chạm điểm qua lỗ alpha | Mở story của hiện vật phía sau và highlight điểm | Panel `1/3`, tiêu đề và body chính xác, marker trong lỗ đổi màu | PASS | `android-mask8-story-first.png`, `.xml` |
| Previous/Next và hai nút biên | Chuyển đúng điểm và tác vụ biên giữ nguyên vị trí | `1/3 → 2/3 → 3/3 → 2/3 → 1/3`, Previous/Next bị khóa đúng biên và thao tác ở biên giữ progress | PASS | XML `android-mask8-*boundary` và `android-mask8-return-first` |
| Nội dung dài | Đọc được hết và cuộn tới các nút | Thấy dòng cuối của đoạn 16, câu kết, cả ba nút và HUD phía trên | PASS | `android-mask8-story-scrolled.png` |
| Drag, joystick, reset lúc story mở | Thay đổi góc nhìn và giữ story | Hai ảnh sau drag và joystick khác nhau. Ảnh reset trùng SHA-256 với ảnh `1/3` ban đầu | PASS | `android-mask8-story-{first,drag,joystick,reset}.png` |
| Đóng story, default marker, chạm vùng đục | Đóng giữ hiện vật. Default marker và vùng đục chọn hiện vật tiền cảnh | Đóng trả về “Hiện vật phía sau”. Cả hai thao tác còn lại trả về “Tấm chắn MASK” | PASS | XML `android-mask8-{closed,default,opaque}` |
| 3D → 2D → 3D và chuyển phòng | Giữ điểm hợp lệ khi đổi mode, bỏ story phòng cũ | Nút 2D phản ánh điểm `1/3`. Chọn Chất liệu đổi state 2D và quay lại 3D với `3/3`. Deep link phòng một lớp trở về thông tin hiện vật | PASS | XML `android-mask8-{2d-preserved,2d-selected,3d-preserved}`, `android-mask1-room` |
| Một hotspot | `1/1` và cả hai nút bị khóa | UI và XML hiển thị một điểm. Previous và Next đều có `enabled=false` | PASS | `android-mask1-single.png`, `.xml` |
| Accessibility node Android | Expose nhãn có tiến độ và tiêu đề cùng disabled state | UIAutomator đọc `1 trên 3 điểm khám phá. Điểm sau lỗ alpha` và trạng thái button disabled của hai biên | PASS | `android-mask8-story-first.xml`, `android-mask8-story-last.xml` |
| 600 × 960 px, font 150%, dark mode | Viewport và panel nằm riêng, cuộn tới các nút | Header, nút story và HUD xuống hàng. UIAutomator thấy nhãn `1/1`. Cuộn tới cả hai nút biên và nút đóng. Cần di chuyển và reset nằm trọn trong viewport | PASS sau sửa bố cục | PNG và XML `android-small-dark-150{,-actions,-previous}` |
| Smoke test ở kích thước gốc sau sửa bố cục | Chạm marker qua lỗ và nhấn Next | Điểm `1/3` mở đúng qua raycast. Next hiển thị nhãn Hoa văn và tiến độ `2/3` | PASS | `android-mask8-final-first.png`, XML `android-mask8-final-{first,next}` |

Pinch đa điểm được kiểm chứng trong Jest của HUD. Lượt Android trên ADB chưa phát gesture đa điểm. AR entry được kiểm chứng qua callback trong Gallery Jest.

| Kiểm chứng thiết bị | Kết quả |
| --- | --- |
| Android native | PASS cho các kịch bản gallery trong bảng trên |
| TalkBack | **TALKBACK NOT VERIFIED**. LDPlayer không có dịch vụ TalkBack. |
| iOS native | **IOS NATIVE NOT VERIFIED**. Không có iPhone hoặc iOS Simulator trong môi trường Windows này. |
| VoiceOver | **VOICEOVER NOT VERIFIED**. Chưa có môi trường iOS để nghe thông báo thật. |

## Commit ledger

| No. | SHA | Message | Mục đích | Files | Kiểm chứng | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `b473722a` | `docs(mob): audit and design native hotspot stories [MOB-E7-03]` | Audit base và thiết kế | `plan.md` | Merge history, source contracts, staged diff | Committed |
| 2 | `269e98b4` | `docs(mob): define hotspot acceptance checks and commit plan [MOB-E7-03]` | Ma trận và kế hoạch commit | `commit-plan.md`, `test-matrix.md` | WBS, AC, CI và staged diff | Committed |
| 3 | `34766178` | `feat(mob): render and navigate native hotspot stories [MOB-E7-03]` | Nội dung, điều hướng và progress native | `HotspotStoryPanel.tsx`, `HotspotStoryPanel.test.tsx` | 8 test panel, typecheck, lint | Committed |
| 4 | `362670af` | `feat(mob): announce hotspot story progress on Android and iOS [MOB-E7-03]` | Thông báo theo nền tảng | `HotspotStoryPanel.tsx`, `HotspotStoryPanel.test.tsx` | 10 test panel, typecheck, lint | Committed |
| 5 | `f6a5ab85` | `feat(mob): connect story navigation to gallery hotspot selection [MOB-E7-03]` | Selection chung, đồng bộ marker và đóng story | `GalleryRoomView.tsx`, `GalleryRoomView.test.tsx` | 9 test gallery, typecheck, lint | Committed |
| 6 | `c7976735` | `test(mob): protect story selection across refetch and model changes [MOB-E7-03]` | Refetch, thứ tự, vòng đời model và unmount | `GalleryRoomView.test.tsx` | 11 test gallery, typecheck, lint, full Jest | Committed |
| 7 | `688af703` | `fix(mob): keep story and gallery controls usable on small screens [MOB-E7-03]` | Giữ viewport, HUD và story dùng được ở font lớn | `GalleryRoomView.tsx`, `TouchNavigationHud.tsx` | LDPlayer 600 × 960 px/font 150%, 27 test, typecheck, lint, full Jest | Committed |
| 8 | Xem báo cáo cuối | `docs(mob): record hotspot story verification and handoff [MOB-E7-03]` | Kết quả kiểm chứng và bàn giao | `plan.md`, `test-matrix.md`, `commit-plan.md`, `verification.md` | Diff check, Jest, Hermes, LDPlayer | Committed |

Các commit panel, accessibility và tích hợp được kiểm chứng độc lập. Mỗi thay đổi có test hành vi đi kèm để giữ trạng thái trung gian có thể chạy. SHA commit ghi báo cáo này nằm trong bàn giao cuối.
