# Danh sách công việc — Mobile Homepage Redesign (TV3)

- **Trạng thái:** Đã triển khai trong project ở ổ D. Còn nghiệm thu thiết bị và CMS staging.
- **Nhánh:** `feat/mob-homepage-redesign` → `dev`.
- **Baseline khảo sát:** `1344c177a123333401c4d69ebe80402e52280975` (#256, ngày 09/12/2026). Đã fetch lúc bắt đầu và kiểm lại ở bước bàn giao.
- **Plan:** [mobile-homepage-redesign-plan.md](../plans/mobile-homepage-redesign-plan.md).
- **Đặc tả:** [PUBLIC_PORTAL_DESIGN.md](../architecture/fe/PUBLIC_PORTAL_DESIGN.md) §4, §6, §11–14; [Mobile Catalogue](mobile-catalogue-redesign.md); [Mobile i18n](mobile-visitor-i18n.md).
- **WBS:** TV3, liên quan MOB-E2-02/03, E4-01/02/03, E10-01/02/03; Home là phần nội dung thực được giao trong comment route. Không tính lại SP hay đánh dấu task mới của người khác.

## 1. Mục tiêu và phạm vi

Thay Home placeholder bằng màn editorial native với Hero ảnh 2D, preview phòng, hiện vật nổi bật, giới thiệu 3D/audio. Dùng lại palette, component và contract của #256; kế thừa i18n #248. Không tạo thêm data layer hoặc phát sinh tải nhiều phòng lúc mở app.

**Trong phạm vi:** `mobile/app/(tabs)/index.tsx`, feature `mobile/src/features/home/`, prop optional `show3d` cho RoomCard (default giữ nguyên), UI translation seeds/test guard, regression và visual QA.

**Ngoài phạm vi:** Web/Homepage Web, 3D/AR engine, carousel tự chạy, WebGL/GLB ở Home, Detail redesign, deep link mới, offline audio cache, OfflineRoomButton/OfflineAware localization của TV2, search, native tab bar toàn app, API/DB/env/CI infra, Maestro harness/E14-03. Không dùng ảnh mock như dữ liệu CMS. Không tạo PR/push/merge khi chưa có yêu cầu.

## 2. Bảng checkpoint và commit

| ID | Nội dung | Commit đề xuất | Trạng thái |
|---|---|---|---|
| MH-01 | Baseline và inventory | `docs(mob): plan visitor homepage redesign` | PASS |
| MH-02 | Selector dữ liệu giới hạn | `feat(mob): select bounded published homepage content` | PASS |
| MH-03 | Room queries/cache | `feat(mob): reuse room queries for homepage content` | PASS |
| MH-04 | Hero và route Home | `feat(mob): replace homepage placeholder with editorial hero` | PASS |
| MH-05 | Room preview | `feat(mob): introduce published room previews on homepage` | PASS |
| MH-06 | Featured exhibits | `feat(mob): present featured exhibits from the first published room` | PASS |
| MH-07 | 3D và Audio Guide | `feat(mob): introduce guided exploration and audio experiences` | PASS |
| MH-08 | Poster fallback/lifecycle | `fix(mob): isolate homepage poster failures by exhibit identity` | PASS |
| MH-09 | Responsive, dark, a11y | `fix(mob): improve homepage layout and accessibility` | PASS Web / PENDING_DEVICE |
| MH-10 | i18n và navigation regression | `test(mob): verify homepage localization and visitor navigation` | PASS local |
| MH-11 | Regression/performance budget | `test(mob): enforce homepage request and regression budgets` | PASS local / PENDING_DEVICE |
| MH-12 | Visual QA/handoff | `docs(mob): record homepage redesign verification evidence` | PASS Web / PENDING_DEVICE / PENDING_ENV |

Có thể gộp slice phụ thuộc để code, caller, seed và test đi cùng một commit buildable. Nếu MH-08 chỉ thêm test, dùng `test(mob): cover homepage poster failure lifecycle`; MH-11 nếu chỉ evidence gộp MH-12. Ghi SHA thật/lý do; không tạo commit rỗng. Các ID nội bộ chỉ để theo dõi, không dùng số PR trong tên file/branch/title.

## 3. Checklist triển khai

### MH-01 — Baseline và inventory

- [x] Fetch lại `origin/dev` và kiểm tra nhánh xuất phát từ `1344c17` trong checkout ở ổ D.
- [x] Đối chiếu route, query keys, translation seed và component Catalogue dùng lại.
- [x] Typecheck và lint mobile pass. Jest 554 pass, 2 skip. Backend seed 16/16. [CI baseline](https://github.com/ailabs26/ailabs-museum/actions/runs/48235641690) pass.
- [x] Chụp Home placeholder Expo Web Chromium 390×844 tại `%TEMP%/aura-mobile-home-baseline-1344c17/home-390-light.png`. Một lượt tải ghi nhận 2.731 ms đến nội dung đầu tiên và một request dịch UI. Home cũ không tải danh sách hoặc chi tiết phòng.

### MH-02 — Selection dữ liệu giới hạn

- [x] Viết unit test list B,A,C và exhibits order 2,1,1,3; output rooms B,A, featured a,c,b, hero/audio đúng item, input freeze không mutate.
- [x] Test list chưa có/rỗng, detail sai id/slug, ảnh null/blank, audio VI-only/EN-only/none; không chọn phòng khác để bù dữ liệu.
- [x] Tạo `HomeExhibit`, `HomeSelection`, `selectHomeContent` đúng Plan §3.2; type-only import. Locale không làm thay đổi selection.
- [x] RED/GREEN `src/features/home/homeContent.test.ts`, typecheck; commit và ghi SHA.

### MH-03 — Room queries/cache

- [x] Test mock 9 phòng: một list, một detail cho first room, detail disabled khi không có slug; query retry/focus theo client hiện tại.
- [x] Test IsRestoringProvider, offline paused chưa cache, cached stale refetch fail, empty, retry đúng query, list B→A và detail B trả muộn.
- [x] Implement `useHomeContent` theo §3.3, không tạo query key mới/locale key, không cancel query dùng chung; detail mismatch không render dữ liệu cũ.
- [x] RED/GREEN `useHomeContent.test.tsx` + `room-queries.test.tsx`, typecheck; commit.

### MH-04 — Hero và route Home

- [x] Test Hero brand/heading, poster đúng tên và href, CTA `/rooms` luôn có, 3D chỉ có phòng + flag, không fake Detail link khi không có ảnh/hiện vật.
- [x] Tạo `HomeHero` charcoal, serif, motif trang trí, poster 4:3 contain, fallback, hai CTA thật; xóa appEnv/copy placeholder.
- [x] Thay Home route bằng CatalogueSurface + ScrollView, feedback list; không thêm tab, timer, canvas hoặc scene import. Cùng commit bổ sung seed key, guard file chứa literal và test route.
- [x] RED/GREEN `HomeHero.test.tsx`, `home-route.test.tsx`; backend seed test, typecheck; commit.

### MH-05 — Room preview

- [x] Test tối đa 2 phòng, API order, hai phòng trùng tên vẫn đi đúng slug, description null không filler, tất cả phòng → `/rooms`.
- [x] Test `RoomCard.show3d=false` ẩn 3D; default prop giữ hai CTA và offline slot cũ. Home không mount OfflineRoomButton/prefetch.
- [x] Tạo `HomeRoomsSection`, dùng localizeRoom + RoomCard; chuyển list feedback vào section, không lặp; thêm seed key/caller.
- [x] RED/GREEN section test + RoomCard test + `visitor-routes-i18n.test.tsx` + route test; commit.

### MH-06 — Featured exhibits

- [x] Test 3 card theo CMS order/id; ảnh null/lỗi vẫn mở đúng Detail; room CTA đúng slug; localized text và không mutate cache.
- [x] Test first room empty/error/loading/offline, stale content giữ nguyên; retry detail không gọi list, list undefined/empty không mount section lỗi lặp.
- [x] Tạo `HomeFeaturedSection`, dùng ExhibitCatalogueCard một cột và feedback chung, không lồng FlatList; không thêm metadata giả. Điều hướng `{ exhibitId, slug }` giữ contract.
- [x] RED/GREEN section + card + route tests, seed/typecheck; commit.

### MH-07 — 3D và Audio Guide

- [x] Test 3D flag bật/tắt, no room, VI/EN track thật, none; CTA audio chỉ điều hướng tới Detail có track hoặc link chung bộ sưu tập, không play audio.
- [x] Tạo `HomeExperienceSection`, panel paper, copy localized; không ảnh phòng giả, không import loader/player, không CTA chết.
- [x] RED/GREEN `HomeExperienceSection.test.tsx`, `home-route.test.tsx`, seed/typecheck; commit.

### MH-08 — Poster fallback/lifecycle

- [x] Test onError giữ aspect ratio, CTA Detail thật; ảnh missing chỉ brand/motif; không loop retry.
- [x] Test đổi locale không reset error, đổi roomSlug/exhibit ID/URL reset media; callback cũ không ảnh hưởng poster mới; recyclingKey đúng.
- [x] Hoàn thiện lifecycle nếu cần, không sửa URL/media service; chỉ test nếu đã đạt. Giữ không preload nhiều ảnh và không render GLB.
- [x] RED/GREEN `HomeHero.test.tsx`, route test; ghi quyết định cache; commit hoặc gộp theo ledger.

### MH-09 — Responsive, dark, a11y

- [ ] Kiểm touch 48dp, serif glyph VI/CJK, heading/labels, link role, focus rõ, text wrap; motif ẩn a11y và không nhận touch.
- [ ] Kiểm contrast light/dark theo cặp token thực: chữ thường >=4.5:1, chữ lớn/control/focus >=3:1; 320–768dp, fontScale 1/1.3/2, safe area không đệm kép.
- [ ] Không khóa font scaling, không thay global theme/tab bar. Không thêm animation; kiểm keyboard Tab/Enter/Back Expo Web, native screen reader chờ máy thật nếu cần.
- [ ] Test Home + Catalogue theme/surface; ghi visual evidence; commit.

### MH-10 — i18n và navigation regression

- [x] Mounted route đổi 6 locale; test heading, room name, featured name, CTA/feedback đổi theo fixture, hero identity và room query count không đổi. Thiếu/blank CMS key dùng VI fallback, cached locale offline giữ bản dịch.
- [x] Test list reorder, cached detail mismatch, stale/refetch và restoration; bảo đảm caption/link/ảnh cùng hiện vật. Không duplicate fetch vì đổi locale.
- [x] Test điều hướng Home→Rooms→Catalogue→Detail và Home→Detail/3D đúng params; Expo Web kiểm Back thật, không coi router mock là E2E.
- [x] Seed guard đủ 6 locale, VI/placeholder parity, không duplicate, Admin preservation; thêm caller thật có literal `t`, giữ Web test. Chạy nhóm home/i18n/catalogue + test:seed; commit.

### MH-11 — Regression/performance budget

- [ ] Fixture 9 phòng × 150 hiện vật; verify 1 list + tối đa 1 detail khi success/no retry, 2 RoomCard, 3 featured và tối đa 1 Hero; không fan-out, không GLB/audio requests trước click.
- [ ] Mobile typecheck/lint/full Jest; backend typecheck/lint/seed; frontend public-ui-translations regression nếu seed thay đổi. Không bỏ qua lỗi baseline chưa xác minh.
- [ ] `npm run perf:bundle`, ngân sách `.hbc` Android/iOS 4.194.304 bytes mỗi nền tảng. Nếu Windows ENOENT, export trực tiếp với sourcemap và ghi số byte/exit code; không claim script pass.
- [ ] Đo runtime trước/sau cùng dataset/cache/máy/viewport/network; time to brand/poster/card, request counts, native memory/frame time nếu có. Baseline placeholder không tương đương nội dung. Không claim FPS từ fixture.
- [ ] Commit regression hoặc gộp MH-12 nếu chỉ evidence.

### MH-12 — Visual QA/handoff

- [ ] Chụp Expo Web 320/390/768 light/dark, 6 locale, lỗi/empty/offline/ảnh 404 và cache; không dùng mock làm evidence thực. CTA, Back, safe area và scroll.
- [ ] Test Android/iOS nếu có, TalkBack/VoiceOver, font scale, background/resume, cache restart; ghi PENDING_DEVICE nếu thiếu. CMS staging seed/override ghi PENDING_ENV nếu chưa xác minh, không tự seed DB.
- [ ] Review toàn diff, cập nhật origin/dev, ghi conflict/baseline drift; chạy lại gate cần thiết; `git diff --check`, `git status --short`.
- [ ] Ghi actual SHA, lệnh, pass/fail/skip, screenshot/log, blocker và lý do commit gộp. Commit docs; không push/merge nếu chưa được yêu cầu.

## 4. Ma trận nghiệm thu

| ID | Tiêu chí | Evidence / trạng thái |
|---|---|---|
| AC-01 | Home không còn placeholder/appEnv, CTA 2D dùng được | Expo Web API thật và test route. CTA /rooms luôn có. |
| AC-02 | Detail cũ hoặc mismatch không tạo hero/featured sai phòng | Test selector và hook với room đổi thứ tự, detail B trả muộn và ID lệch. |
| AC-03 | Cache restore không false empty, stale data giữ nguyên | IsRestoringProvider, refresh lỗi vẫn giữ data và reload offline cache trên Chromium. |
| AC-04 | Giới hạn 2 phòng, 3 featured, 1 detail query; không fan-out | Fixture 9 × 150, tối đa 2 phòng và 3 hiện vật. Một list, một detail. |
| AC-05 | Poster/metadata/link cùng DTO, ảnh lỗi/missing fallback | Test vòng đời theo slug/ID/URL và fixture ảnh 404. |
| AC-06 | Flag 3D tắt hoặc không phòng không có CTA sai | Test với scene3d tắt và khi chưa có phòng. |
| AC-07 | Audio CTA đúng track thật, không auto play/load | Test audio VI-only, EN-only và không có track. Link đúng Detail. |
| AC-08 | 6 locale đổi runtime, không refetch vì locale, VI fallback rõ | Mounted route đổi 6 locale từ cache. Key trống dùng fallback VI. |
| AC-09 | Route/Back đúng, RoomCard default không đổi, no offline prefetch | Expo Web Tab/Enter và Back qua Home, Rooms, Catalogue, Detail. Test contract RoomCard. |
| AC-10 | 320–768dp, font lớn, a11y, touch 48dp, contrast | Chromium 320/390/768 px, CTA ≥48 px, contrast token và focus. Native font scale chờ thiết bị. |
| AC-11 | Không GLB/audio requests/Canvas trên Home | Chromium không có Canvas và 0 request GLB/audio trước click. |
| AC-12 | Seed guard 6 locale, Admin preservation, regression/bundle | Seed guard 16/16, giữ Admin override. Xem bảng quality gates. |
| AC-13 | Expo Web/native/CMS QA có bằng chứng hoặc blocker | Có ảnh Expo Web thật và fixture riêng. Native PENDING_DEVICE. CMS staging PENDING_ENV. |

## 5. Ma trận kiểm thử thủ công

| Môi trường | Kịch bản | Bằng chứng cần ghi | Trạng thái |
|---|---|---|---|
| Expo Web Chromium | 320/390/768 px, light/dark, keyboard, 6 locale và các trạng thái | Screenshot và request counts | PASS |
| Android emulator | 360/430 dp, font scale, click/back, online/offline | ADB không có thiết bị kết nối | PENDING_DEVICE |
| Android/iOS thật | Safe area, font 2x, TalkBack/VoiceOver, restart offline, scroll/RAM | Thiết bị, OS, measurements | PENDING_DEVICE |
| CMS dev/staging được phép | Key 6 locale, source fallback và override Admin | Response đã lược bỏ dữ liệu nhạy cảm | PENDING_ENV |

## 6. Evidence ledger

CI baseline là lượt kiểm trên `dev@1344c17`. Các kết quả của Home bên dưới được chạy riêng ở checkout ổ D.

| Checkpoint | SHA thực / no-op | Lệnh + exit code / pass-fail-skip | Bằng chứng / blocker | Trạng thái |
|---|---|---|---|---|
| MH-01 | `78b6baa` | Mobile typecheck, lint và Jest 554 pass, 2 skip. Seed 16/16. | CI baseline pass. Ảnh placeholder 390×844. | PASS |
| MH-02 | `73d728a` | `homeContent.test.ts` 3/3, typecheck pass. | Chọn tối đa 2 phòng và 3 hiện vật, tie-break bằng ID. Không mutate cache. | PASS |
| MH-03 | `d04b377` | Nhóm selector, hook và room-queries 12/12, typecheck pass. | Giữ cache lỗi refresh, chống detail cũ và dùng lại query key. | PASS |
| MH-04 | `b896f4a` | Hero và route 4/4, seed 16/16, typecheck pass. | Poster từ DTO published. Hero và CTA /rooms khả dụng khi tải hoặc offline. | PASS |
| MH-05 | `aada45a` | Rooms, RoomCard và route regression 10/10. Seed 16/16. | RoomCard mặc định giữ CTA 3D. Home truyền flag và không mount control offline. | PASS |
| MH-06 | `0cbbab0` | Featured, card và route 8/8. Seed 16/16, typecheck pass. | Chi tiết và retry dùng đúng slug. Danh sách phòng vẫn hiện khi chi tiết lỗi. | PASS |
| MH-07 | `f992acc` | Test Experience và route pass. Seed 16/16, typecheck pass. | Audio VI/EN link sang Detail và không bắt đầu phát tại Home. | PASS |
| MH-08 | `b76d4e4` | Test poster giữ khung, lỗi chỉ reset khi đổi identity. | Vòng đời đã có ở MH-04 nên commit này bổ sung regression test. | PASS |
| MH-09 | `5fd8ece` | Hero, Rooms, CatalogueSurface và theme 9/9. Chromium 320–768 px light/dark. | Ảnh có alt riêng vẫn accessible, ảnh trùng caption không đọc lặp. Font hệ thống 2× và screen reader còn chờ thiết bị. | PASS Web / PENDING_DEVICE |
| MH-10 | `5fd10b5`, `a26a1a2` | Mounted route đổi 6 locale, kể cả offline cache. RED → GREEN cho mismatch paused và copy CMS web. | Tách `ui.mobile.home.badge` và `ui.mobile.home.intro` vì CMS live ghi đè nội dung web. Vẫn dùng title chung. | PASS local |
| MH-11 | `db1988d` | Fixture 9 phòng × 150 hiện vật pass. Kết quả full suite và bundle ở phần bên dưới. | Một GET list, một GET detail trước click. Không tải GLB/audio. Trace native chờ thiết bị. | PASS local / PENDING_DEVICE |
| MH-12 | Commit tài liệu bàn giao | Chromium 6 locale, 3 viewport và 8 tình huống. Review độc lập hoàn tất. | Review phát hiện đúng lỗi copy CMS đã sửa ở `a26a1a2`. Dev vẫn tại `1344c17`. Native và CMS staging còn pending. | PASS Web / PENDING_DEVICE / PENDING_ENV |

### Bằng chứng Expo Web

- Home baseline và bản mới đều được mở với Chromium 390×844, cổng 8081 và API local 3001. Baseline hiển thị placeholder ở 2.731 ms, chỉ gọi API bản dịch. Một lượt cold load bản mới nhận diện Hero ở 1.948 ms và hiện card phòng đầu ở 2.833 ms. Sau Hero, trình duyệt gọi một request danh sách và một request chi tiết phòng, ngoài request bản dịch. Hai phiên chỉ đối chiếu phạm vi request vì placeholder và Home mới có lượng nội dung khác nhau.
- Fixture tách biệt với dữ liệu thật. Chromium kiểm 6 locale tại 320, 390 và 768 px, cả light và dark, cùng khung ảnh 4:3, CTA 48 px và focus. Luồng Enter và Back đi qua Hero, Detail, Rooms và Catalogue. Tám tình huống gồm loading, lỗi danh sách, danh sách rỗng, lỗi detail, phòng không hiện vật, offline chưa cache, offline cache sau reload và ảnh trả 404. Home chưa phát sinh GLB/audio trước khi chọn.
- Ảnh thật `mobile-home-390-light.png` và `mobile-home-featured-390-light.png` cùng bộ ảnh fixture nằm trong `%TEMP%/aura-mobile-home-qa-1344c17`. Baseline ở `%TEMP%/aura-mobile-home-baseline-1344c17`.
- Hero dùng `CatalogueHero`, một ScrollView và CTA dùng lại. Nếu không có ảnh published trong ba hiện vật đầu, Hero hiển thị motif và phần giới thiệu. Card nổi bật vẫn hiển thị với fallback ảnh.
- Khi nghiệm thu staging, chạy `npm run seed:translations` từ `back-end/` bằng tài khoản được cấp quyền và kiểm tra cả 6 locale. Seed guard xác nhận bảo toàn chuỗi Admin đã sửa. Trong đợt triển khai này, kiểm chứng chạy bằng test và fixture CMS.

## 7. Quality gates và bàn giao

| Kiểm tra tại `a26a1a2` | Kết quả |
|---|---|
| Mobile typecheck và lint | Exit 0 |
| Mobile Jest toàn bộ, `--runInBand` | 581 pass, 2 skip, 0 fail |
| Backend typecheck, lint, Nest build và test seed | Exit 0, seed 16/16. Typecheck pass sau khi cập nhật dependency `sharp` có sẵn trong lockfile của dev. Nest build ghi output vào thư mục tạm. |
| Front-end `tests/public-ui-translations.spec.ts` | 22/22 pass |
| Mobile `npm run perf:bundle` trên Windows | Exit 1 với lỗi gọi `npx` (`spawnSync npx ENOENT`). |
| Expo export Hermes có sourcemap, URL API local qua biến tiến trình | Exit 0. Android 3.725.164 và iOS 3.726.432 byte, dưới ngân sách 4.194.304 byte mỗi nền tảng. |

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
cd ../front-end
npm test -- tests/public-ui-translations.spec.ts
cd ..
git diff --check
git diff origin/dev...HEAD --stat
git status --short
```

- [x] Xác minh baseline và commit riêng theo task. Kiểm phạm vi `origin/dev...HEAD` và `git diff --check`.
- [x] Ghi bằng chứng AC-01–13 và các mục chờ thiết bị hoặc CMS.
- [x] Seed guard đủ 6 locale, giữ Admin override. Ảnh và bundle QA lưu ngoài Git.

### Nội dung bàn giao cho PR

`feat(mob): redesign visitor homepage with heritage editorial layout`

Thay Trang chủ mobile bằng Hero tĩnh, hai phòng xem trước, tối đa ba hiện vật nổi bật và khối trải nghiệm 3D, thuyết minh. Dữ liệu đến từ danh sách phòng và chi tiết phòng đầu tiên, dùng query cache của Catalogue. Nhãn và lời dẫn Hero có key CMS riêng cho Mobile.

Đã kiểm 581 test Mobile, 16 test seed, 22 test dịch web, bundle Android/iOS và luồng Expo Web. Kiểm thử native và seed CMS staging vẫn chờ môi trường. Việc dịch OfflineRoomButton vẫn thuộc phần TV2. Nhánh giữ tại checkout local ở ổ D.
