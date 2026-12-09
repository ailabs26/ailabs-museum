# Danh sách công việc — Mobile Catalogue Redesign (TV3)

- Trạng thái: Đã triển khai và kiểm thử local. Chờ nghiệm thu trên thiết bị, CMS và duyệt nội dung offline.
- Branch: `feat/mob-catalogue-redesign` → `dev`.
- Baseline triển khai: `origin/dev@1402423279f91b3bd0884e63eeb9452345a1efd2`, fetch ngày 09/12/2026.
- Plan: [mobile-catalogue-redesign-plan.md](../plans/mobile-catalogue-redesign-plan.md).
- WBS: MOB-E2-02/03, MOB-E4-02/03 (cải tiến, không tính lại task đã merge); phối hợp TV2 cho copy OfflineRoomButton (MOB-E12-02).
- PR title: `feat(mob): redesign room list and exhibit catalogue with editorial layout`.

## 1. Mục tiêu và giới hạn

- Room List: hero charcoal, card phòng ivory, mô tả thật, CTA Catalogue/3D độc lập, tải offline giữ nguyên.
- Catalogue: context phòng, số hiện vật thật, danh sách một cột FlatList, card ảnh 4:3 contain, fallback ảnh và điều hướng Detail.
- Dùng token scoped theo Web SDD, 6 locale, dark/light, accessibility; không sửa theme global.
- Không sửa Detail, Home/Search/Settings, API, DB, router contract, Three/AR, cache service, auth hoặc E14 Maestro. Không thêm dependency, room photo giả, metadata giả hay GLB tự tải.
- Mock là dữ liệu minh họa, cần TV3 duyệt; không dùng ảnh mock trong runtime.

## 2. Bảng checkpoint và commit

| ID | Nội dung | Commit đề xuất | Trạng thái |
|---|---|---|---|
| MC-01 | Baseline và inventory | `docs(mob): add catalogue redesign plan and task checklist` | PASS local |
| MC-02 | Token Heritage Editorial cục bộ | `feat(mob): add scoped heritage catalogue theme` | PASS local |
| MC-03 | Surface, Hero và CTA scoped | `feat(mob): add reusable catalogue presentation primitives` | PASS local |
| MC-04 | Room Card | `feat(mob): add editorial room cards` | PASS local |
| MC-05 | Room List Redesign | `feat(mob): redesign visitor room list` | PASS local |
| MC-06 | CTA và điều hướng | `test(mob): verify catalogue and 3d navigation actions` | PASS Web / PENDING_DEVICE |
| MC-07 | Exhibit Card ảnh lớn | `feat(mob): add editorial exhibit catalogue cards` | PASS local |
| MC-08 | Catalogue Layout và room header | `feat(mob): redesign exhibit catalogue with room context` | PASS local |
| MC-09 | Image fallback và cache | `fix(mob): handle catalogue image failures and recycling` | PASS local |
| MC-10 | Loading, Error, Empty, Offline UI | `feat(mob): unify catalogue feedback states` | PASS local |
| MC-11 | Offline Room UI và localization | `fix(mob): localize offline room controls in catalogue` | PENDING_TV2 |
| MC-12 | Responsive, Dark Mode, A11y | `fix(mob): improve catalogue adaptive layout and accessibility` | PASS Web / PENDING_DEVICE |
| MC-13 | Regression & Performance | `test(mob): cover catalogue localization cache and performance regressions` | PASS local / PENDING_DEVICE |
| MC-14 | Visual QA và bàn giao | `docs(mob): record catalogue redesign verification evidence` | PASS Web / PENDING_DEVICE / PENDING_ENV |

## 3. Checklist triển khai

Các checkpoint theo Plan §5. Code, regression test và seed được commit theo phần thay đổi. Các mục nghiệm thu cần thiết bị, CMS hoặc TV2 vẫn để mở.

### MC-01 — Baseline và inventory

- [x] Fetch `origin/dev`, tạo nhánh từ SHA trên, kiểm hai route và cấu hình local đã có.
- [x] Mobile typecheck/lint đều exit 0; Jest 89 suite pass, 1 skip, 544 test pass, 2 skip; backend `test:seed` 16/16.
- [x] Chụp Expo Web Chromium 390×844 light của `/rooms` và Catalogue quân sự trong `%TEMP%/aura-mobile-catalogue-14024232`. Luồng thực tải 9 phòng, gọi `/rooms` và một request chi tiết sau click.
- [x] [CI Mobile baseline](https://github.com/ailabs26/ailabs-museum/actions/runs/48217967120/job/148010575404) lỗi `perf:bundle` vì CI thiếu `EXPO_PUBLIC_API_URL`. Backend, frontend và frontend E2E xanh. Native `PENDING_DEVICE`.

### MC-02 — Token Heritage Editorial cục bộ

- [x] Tạo token theo §3.1; dùng system serif với fallback. Tính contrast từ sRGB cho ink/muted trên paper/bg, CTA foreground/background, error, charcoal text, focus trên nền liên quan. Không đổi tokens.ts global.
- [x] Kiểm chứng: Test getCatalogueTheme light/dark đúng palette, contrast các cặp chữ thường >=4.5, control/focus >=3; mock theme OS; buildTheme cũ không đổi.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Token scoped, cả hai theme đạt các cặp test; ghi cặp chưa đạt và chỉnh trước commit.

### MC-03 — Surface, Hero và CTA scoped

- [x] Dùng safe edges như Screen, bỏ double padding, max width 600dp, hero charcoal, hình học trang trí pointerEvents none/hidden a11y. Dùng text/Pressable hiện có qua style cục bộ; CTA 48dp, wrap. Không override ThemeContext hoặc global Screen.
- [x] Kiểm chứng: Render hero title role header, description null không tạo khoảng trống, decorator không accessible, children render, safe edges và theme đổi.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Primitive dùng được độc lập và không thay màn khác.

### MC-04 — Room Card

- [x] Tạo card paper, name/description CMS, hai link độc lập và slot offline. CTA Catalogue chính, 3D phụ; không ảnh/count giả, title không hardcode. Cùng commit thêm seed cho label mới và allowlist nếu có t literal.
- [x] Kiểm chứng Room có hoặc thiếu mô tả, hai link dùng đúng slug khi hai phòng trùng tên. Slot offline độc lập và không kích hoạt điều hướng.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Card render với DTO hiện có, touch target >=48dp.

### MC-05 — Room List Redesign

- [x] Giữ ScrollView ổn định, key room.id; truyền localized room và OfflineRoomButton name/slug, không locale key; giữ query, trạng thái hiện tại trước MC-10. Thêm copy hero vào seed. Bảo toàn thứ tự API, không request detail mỗi card.
- [x] Kiểm chứng: RNTL room list có 2 phòng, localize name/desc, click Catalogue/3D đúng href; offline child không remount khi locale đổi; không gọi detail. Kiểm query cache và state cũ.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Route thật dùng editorial cards, download không bị abort do scroll virtualization.

### MC-06 — CTA và điều hướng

- [x] Kiểm Link asChild nếu dùng phải có một accessible target; không nested pressable; kiểm Back từ Catalogue về Room List, giữ slug, không push nhầm phòng. Không thêm deep link feature. Nếu test phát hiện lỗi sửa cùng slice.
- [x] Kiểm chứng: Test link props/press route, tên phòng trùng nhau vẫn đúng slug, target 48dp, tải offline không trigger navigation; Back thực ghi device pending nếu mock không đủ.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Hai đường đi rõ ràng, không tác dụng phụ khi tải offline.

### MC-07 — Exhibit Card ảnh lớn

- [x] Khung 4:3 contain, caption/name/body, affordance Xem chi tiết; 1 Pressable gọi onSelect(id), ảnh trang trí tránh đọc lặp; placeholder null. Không thêm taxonomy/badge giả. Cùng commit key/hint mới.
- [x] Kiểm chứng: Test image null, URL có thật fixture, onSelect đúng ID một lần, label tên localized, text dài và không nested button.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Ảnh lớn, không crop, không tự load model.

### MC-08 — Catalogue Layout và room header

- [x] Giữ props onSelect, header optional; useMemo sort bản sao theo displayOrder/id, localized projection. ListHeaderComponent hero tên/mô tả/số thật và CTA 3D. Không remount list do locale, không ScrollView lồng. Chỉ một padding. Giữ empty/error trước MC-10.
- [x] Kiểm chứng ba hiện vật, gồm hai hiện vật có cùng order. Test input freeze, count, mô tả null, header tên phòng, tham số route và giữ cache khi đổi locale.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Catalogue hoàn chỉnh, back/route giữ nguyên, không tab giả.

### MC-09 — Image fallback và cache

- [x] Thêm onError fallback, reset theo exhibit.id + URL, recyclingKey phù hợp, cachePolicy memory-disk nếu kiểm đúng policy; không retry loop, không full-size preload hàng loạt. Giữ aspectRatio và accessibility khi lỗi.
- [x] Kiểm chứng: Fire onError → placeholder cùng frame; rerender locale giữ lỗi; URL mới → image mới; missing URL không gọi Image; không thêm fetch/GLB.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Ảnh hỏng không gây layout jump hoặc hiện ảnh item khác.

### MC-10 — Loading, Error, Empty, Offline UI

- [x] Chuẩn hóa state theo §3.4, giữ header khi có room, empty catalogue vẫn có CTA 3D, stale data không bị che; error generic, refetch đúng query. Không thay OfflineAware global.
- [x] Kiểm chứng fetching, paused, retry, empty và cache stale khi refresh lỗi. Review độc lập phát hiện trạng thái rỗng trong lúc khôi phục cache. Regression test tái hiện lỗi và xác nhận cả hai màn báo đang tải.
- [x] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [x] Đạt AC: Mọi state có copy locale và hành động đúng, không crash.

### MC-11 — Offline Room UI và localization

- [ ] Giữ feature flag/filesystem/observer key/start/cancel/abort/invalidations. Dịch labels, progress {done}/{total}, partial failure {failed}/{total}, generic error; formatNumber. Lưu trạng thái lỗi dạng code/count, không lưu bản dịch cũ; không show cause.message raw. Giữ trạng thái tải khi locale đổi, không gọi start thêm. Không hứa ảnh/audio offline. Nếu TV2 không duyệt, giữ control gốc và ghi blocker UI riêng.
- [ ] Kiểm chứng: Mock deferred prefetch: đổi locale, progress tiếp tục, cancel abort, no new request; downloaded status dựa cache; unavailable web ẩn; offline disabled; partial/error toast không leak raw.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Không đổi semantics hoặc cache; review TV2, label 6 locale.

### MC-12 — Responsive, Dark Mode, A11y

- [ ] Kiểm 320/360/390/430/768dp, fontScale 1/1.3/2, portrait/landscape; CTA wrap, không fixed height cho chữ, 48dp, contrast, focus keyboard web, reduced motion (không thêm animation); role header/button/link; locale CJK/FR dài, không gắn language sai cho fallback.
- [ ] Kiểm chứng: Test props role/label/state, style minHeight, no text clipping forced; token contrast tests. Visual/manual font scale và screen reader ghi PENDING_DEVICE nếu thiếu.
- [x] Kiểm layout Chromium, role và contrast. Ghi SHA ở ledger.
- [x] Không overflow tại các viewport đã kiểm trên Chromium.

### MC-13 — Regression & Performance

- [ ] Test 6 locale mounted, cache offline, all states, identity/order, navigation, explicit offline only. Fixture 100–200 exhibits cho list virtualization (không claim FPS từ Jest); benchmark baseline/after cùng máy và dataset, đo scroll/first content, requests, memory nếu có. Mục tiêu không tăng request room/GLB/audio; không giảm mượt rõ rệt, p95 frame time so baseline trên thiết bị cùng điều kiện. Không đặt FPS tuyệt đối nếu chưa đo.
- [x] Kiểm đổi locale không refetch, chọn một hiện vật chỉ điều hướng một lần, trước khi mở Detail không tải audio/GLB. Chạy full regression và seed guard.
- [x] Ghi lệnh, kết quả, SHA, số request trước/sau và điều kiện cần thiết để đo trace thiết bị.

### MC-14 — Visual QA và bàn giao

- [x] Chụp Room List và Catalogue trên Expo Web ở 320/390/768 px, cả light và dark. Kiểm cả 6 locale, 4 trạng thái và ảnh thiếu hoặc lỗi. Chạy quality gates và kiểm diff trên nhánh.
- [x] Review độc lập cả nhánh. Sửa lỗi khôi phục cache với test RED → GREEN và chạy lại toàn bộ Jest mobile.
- [ ] Nghiệm thu font scale, screen reader và hiệu năng trên thiết bị. Xác nhận key seed trên CMS staging.

## 4. Ma trận nghiệm thu

| ID | Kịch bản | Kết quả mong đợi | Evidence |
|---|---|---|---|
| AC-01 | Room List có dữ liệu | Tên/mô tả theo CMS, đúng thứ tự, không ảnh/count giả | Playwright API thật, 9 phòng. Test Room List kiểm thứ tự và copy CMS. |
| AC-02 | Chọn CTA Catalogue / 3D | Chính xác slug và route; không kích hoạt cùng lúc | Test slug trùng tên phòng; Enter trên Expo Web. |
| AC-03 | Catalogue có dữ liệu | Header phòng, count đúng, sort order/id, ảnh contain 4:3 | Header/count từ API, tie-break bằng ID, ảnh 4:3 contain. |
| AC-04 | Ảnh thiếu/hỏng / đổi URL | Placeholder ổn định, không loop, URL mới có thể render | Test lỗi ảnh, đổi locale/URL và URL thiếu; Playwright ảnh 404. |
| AC-05 | Chạm Exhibit Card / Back | Detail nhận exhibitId + slug; Back về đúng màn | Playwright Back từ Detail → Catalogue → Phòng; test params. |
| AC-06 | Loading / error / retry / empty | Copy locale, đúng state, không raw server error | Playwright 4 trạng thái; test lỗi retry và giữ header/CTA khi rỗng. |
| AC-07 | Offline có cache / chưa cache | Giữ dữ liệu stale; chưa cache thông báo; không spinner vô hạn | Test cache khi refresh lỗi; Playwright offline chưa cache. |
| AC-08 | Offline download/cancel/partial | Explicit click; giữ progress khi locale đổi; không đổi service; flag/web giữ nguyên | Các test prefetch và kiểm không remount qua locale. Copy `PENDING_TV2`. |
| AC-09 | VI EN FR ZH KO JA | Copy và CMS fallback đúng, không refetch phòng vì locale | Test đổi locale khi đang render; Expo Web cả 6 locale qua fixture seed. |
| AC-10 | Font scale 1/1.3/2, 320–768dp | CTA wrap, touch 48dp, không overflow/truncate quan trọng | Expo Web 320/360/390/430/768 px, CTA 48 px, portrait và landscape. Font scale native `PENDING_DEVICE`. |
| AC-11 | Light/Dark, screen reader | Contrast đo thực, roles/labels/hints, thứ tự focus | Test contrast, roles/labels/hints và focus Chromium. TalkBack/VoiceOver `PENDING_DEVICE`. |
| AC-12 | Catalogue 100–200 fixtures | FlatList virtualization, order ổn định, không request GLB/audio | 150 fixtures; 4 item mount lúc đầu trong Jest, 4–10 trên Chromium lúc kiểm, không tải audio/GLB. |
| AC-13 | Translation seed | Đủ 6 locale, key/VI/placeholder parity, Admin preservation | 16/16 test seed, đủ 6 locale và bảo toàn Admin override. Staging `PENDING_ENV`. |
| AC-14 | Regression & performance | Gates pass; đo baseline/after cùng thiết bị; không claim từ mock | 554 test mobile pass, 2 skip. 22/22 Playwright web, bundle dưới ngân sách. Trace native `PENDING_DEVICE`. |

## 5. Ma trận visual QA / device

| Môi trường | Viewport / điều kiện | Bằng chứng cần ghi | Trạng thái |
|---|---|---|---|
| Expo Web Chromium | 320/360/390/430/768 px, light/dark, keyboard, 6 locale | Screenshot, route check và 4 trạng thái từ fixture | PASS |
| Android emulator | 360/430dp, 6 locale, font scale, offline/download | Video/screenshot, logs | PENDING_DEVICE |
| Android thật | FPS/scroll/RAM, TalkBack, network slow/offline | Model/OS, build, dataset, số đo | PENDING_DEVICE |
| iOS thật hoặc simulator phù hợp | Safe area, Back, font scale, VoiceOver | Model/OS, build, screenshots | PENDING_DEVICE |
| CMS dev/staging được phép | 6 locale, seed key và override | Response đã lược bỏ dữ liệu nhạy cảm | PENDING_ENV |

## 6. Evidence ledger

Ghi lệnh thật, exit code, pass/fail/skip, môi trường, SHA và lý do gộp/no-op. Không dùng kết quả PR #248 làm chứng cứ cho PR này. Không khẳng định CI pass của baseline khi chưa xem lại.

| Checkpoint | Commit SHA | Lệnh / kết quả | Blocker / evidence | Trạng thái |
|---|---|---|---|---|
| MC-01 | `7bf9250` | Typecheck/lint OK; 544 mobile pass, 2 skip; 16/16 seed | Expo Web thật 390×844; Mobile CI thiếu `EXPO_PUBLIC_API_URL` | PASS local |
| MC-02 | `e7185f1` | `catalogueTheme.test.ts` | Contrast light/dark, không thay token global | PASS |
| MC-03 | `90dea04` | `CatalogueSurface.test.tsx` | Header, motif trang trí, target 48 px | PASS |
| MC-04 | `c23ab94` | `RoomCard.test.tsx`; seed guard | Cùng Room List để seed và caller đi một commit | PASS |
| MC-05 | `c23ab94` | `visitor-routes-i18n.test.tsx`; browser API thật | 9 phòng, giữ thứ tự API và lifecycle tải offline | PASS |
| MC-06 | `c23ab94`, `5fd06e0` | Slug trùng tên, Back và Enter thực; test với slot Expo Router RED→GREEN | Hai route độc lập, 48 px, focus viền 3 px | PASS Web |
| MC-07 | `c703c03` | `ExhibitCatalogueCard.test.tsx`; seed guard | Card và seed đi cùng layout Catalogue | PASS |
| MC-08 | `c703c03` | `ExhibitCatalogueList.test.tsx`; test route, Playwright | FlatList một cột, 150 fixtures, không đổi route/query key | PASS |
| MC-09 | `c703c03` | Test reset ảnh theo id/URL, Playwright ảnh 404 | Fallback và key ảnh giữ trong component card | PASS |
| MC-10 | `c23ab94`, `c703c03`, `493c633` | Test loading/error/retry/empty/offline, cache stale và cache đang khôi phục. Ảnh Chromium cho 4 trạng thái. | Lỗi hiện empty lúc khôi phục cache được xác nhận bằng `IsRestoringProvider` trước khi sửa. | PASS |
| MC-11 | `c23ab94` | `room-prefetch.test.tsx`; test locale không remount | Wrapper thêm `containerStyle` để divider chỉ hiện cùng control. Copy giữ theo bản hiện hành, chờ TV2. | PENDING_TV2 |
| MC-12 | `5fd06e0` | 7 cấu hình Chromium ở 320–768 px, contrast và role tests | Chưa có thiết bị để kiểm font scale, TalkBack và VoiceOver | PASS Web / PENDING_DEVICE |
| MC-13 | `493c633` | 554 mobile pass, 2 skip. Backend seed 16/16, Playwright web 22/22. Typecheck và lint mobile/API đều pass. | Mỗi lượt vào Phòng/Catalogue một API call. Native frame time và RAM chờ thiết bị. | PASS local / PENDING_DEVICE |
| MC-14 | Commit tài liệu nghiệm thu | Ảnh Expo Web 320/390/768 px light/dark và các trạng thái. `git diff --check` và `git status --short`. | Native, CMS, bản dịch control offline chờ theo ma trận | PASS Web / PENDING_DEVICE / PENDING_ENV |

### Số liệu Expo Web và các quyết định triển khai

- Dữ liệu thật ở tab Phòng cổng 8081, API cổng 3001. Cùng phòng Lịch Sử Quân Sự Việt Nam ở baseline và bản mới, trình duyệt gọi một request danh sách và một request chi tiết phòng trước Detail. Bản mới ghi nhận 2,72 giây đến danh sách và 414 ms từ mở Catalogue đến card đầu trong một lượt Chromium. Baseline có ảnh và số request, thiếu mẫu timing tương đương.
- Playwright với dữ liệu kiểm thử 150 hiện vật và bộ 6 locale lấy từ seed. Ở thời điểm kiểm, 4–10 card đã mount tùy viewport. Đã kiểm ảnh hợp lệ, ảnh trả 404, ảnh thiếu, trạng thái loading/error/empty/offline, và điều hướng bằng bàn phím.
- Ảnh đối chiếu baseline ở `%TEMP%/aura-mobile-catalogue-14024232`. Ảnh mới ở thư mục visualization của chat, gồm `mobile-rooms-390-light.png`, `mobile-catalogue-390-light.png` và loạt `qa-*.png`. Ảnh kiểm thử dùng nội dung fixture; giao diện ở runtime lấy nội dung công khai qua API.
- Layout giữ hero motif hình học, CTA Catalogue chính, danh sách một cột và header/tab của bộ điều hướng hiện tại. Hai route tiếp tục dùng query cache hiện có.
- Trên Windows, `npm run perf:bundle` thoát với `spawnSync npx ENOENT`. CI Mobile của baseline thiếu `EXPO_PUBLIC_API_URL`. Export trực tiếp bằng `node node_modules/expo/bin/cli export --platform android --platform ios --source-maps` với URL API local trong tiến trình để kiểm ngân sách. Android 3.716.676 byte và iOS 3.718.040 byte, đều dưới giới hạn 4.194.304 byte.
- Copy tải offline cần TV2 duyệt. Nút giữ flag, điều kiện filesystem, start/cancel và cache hiện có. Style bổ sung chỉ tạo divider trên control đang hiển thị.
- ADB kết nối được tới daemon, danh sách thiết bị trống. Kiểm native, trace cuộn và nghiệm thu seed CMS staging vẫn chờ môi trường.

## 7. Quality gates

```bash
cd mobile
npm run typecheck
npm run lint
npm test -- --runInBand
npm run perf:bundle
cd ../back-end
npm run typecheck
npm run lint
npm run test:seed
cd ..
git diff origin/dev...HEAD --stat
git diff --check
git status --short
```

- [x] Ghi baseline và HEAD kiểm thử với số pass/skip thực tế.
- [x] Seed guard bao phủ key/caller mới. Seed CMS staging chờ môi trường.
- [x] Regression i18n, room queries, offline, Detail navigation và image/cache. Trace thiết bị chờ theo ma trận.
- [x] Đối chiếu route, roomKeys, API, engine, theme global và cấu hình env.
- [ ] Duyệt bản dịch OfflineRoomButton với TV2.
- [x] Screenshot light/dark, locale dài, ảnh thiếu và các trạng thái.
- [x] Commit theo nhóm phụ thuộc và ghi lý do ở ledger. Artifacts QA nằm ngoài Git.
- [x] Ghi tóm tắt bàn giao dùng được cho PR sau.

## 8. Bàn giao

Thiết kế lại tab Phòng với hai CTA độc lập và Catalogue với ảnh lớn 4:3, số hiện vật theo dữ liệu công khai và fallback ảnh. Giao diện light/dark và copy 6 locale áp dụng riêng cho hai màn. Cache phòng và điều hướng Detail tiếp tục dùng contract hiện tại.

Đã kiểm luồng thực trên Expo Web, 554 test mobile, 16 test seed và 22 test bản dịch web. Review độc lập đã xác nhận lỗi khôi phục cache và commit `493c633` bổ sung test hồi quy. Nhánh đang ở local để duyệt.

Android/iOS thật và CMS staging còn `PENDING_DEVICE` và `PENDING_ENV`. Copy của control tải offline chờ TV2. Thiết kế lại Exhibit Detail và cache audio offline thuộc phần công việc Mobile Exhibit Detail & Media Redesign.
