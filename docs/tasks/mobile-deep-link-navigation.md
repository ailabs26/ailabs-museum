# Danh sách công việc — Mobile Deep Link Navigation (TV3)

**Trạng thái:** Đã triển khai và kiểm thử local ở project ổ D. Native, CMS staging và HTTPS verified links còn chờ.
**Owner:** TV3 (`dinhtienn`), MOB-E4-05 (3 SP gốc; không cộng SP cho các checkpoint kỹ thuật).
**Nhánh:** `fix/mob-deep-link-navigation` → `dev`.
**Baseline:** `fe51b8b1bcb67bc212c18330ca14c30d25381c56` (10/12/2026), #261/#285–287 đã merge, 4/4 CI xanh theo GitHub.
**Plan:** [mobile-deep-link-navigation-plan.md](../plans/mobile-deep-link-navigation-plan.md).
**Base sau rebase:** `origin/dev@9115b00e` (#288); CI của PR #288 có 4/4 job pass.
**Phụ thuộc:** #268 native build (TV1), #273 Maestro (TV5, chỉ handoff), TV2 cache/audio giữ nguyên. HTTPS verified links ngoài scope, phối hợp TV1 khi có domain/signing thật.

## 1. Phạm vi

Hoàn thiện custom scheme `auramuseum`, route room/catalogue/exhibit, alias `/e/:id` trên Mobile, lookup vị trí hiện vật, validation, loading/offline/error/404, history và selection warm link. Dùng lại endpoint hiện có, không thay QR Web hoặc tự nhận HTTPS mở app, không thêm scanner, dependency, engine, cache policy hoặc E2E harness.

## 2. Checkpoint và commit

| ID | Nội dung | Commit đề xuất | Trạng thái |
|---|---|---|---|
| DL-01 | Baseline, URL inventory | `docs(mob): plan visitor deep link navigation` | BASELINE |
| DL-02 | Parser và route contract | `feat(mob): validate visitor deep link parameters` | PASS |
| DL-03 | Public location API dùng chung | `refactor(mob): share validated public exhibit location lookup` | PASS |
| DL-04 | Resolver ID-only và offline | `feat(mob): resolve exhibit deep links with offline-aware location queries` | PASS |
| DL-05 | Exhibit Detail và query state | `fix(mob): resolve exhibit routes and distinguish public content errors` | PASS |
| DL-06 | QR alias và unknown route | `feat(mob): support stable exhibit aliases and localized link fallback` | PASS |
| DL-07 | Room, catalogue và warm selection | `fix(mob): validate room links and restore targeted exhibit selection` | PASS JEST |
| DL-08 | Cold/warm start, Back và media lifecycle | `fix(mob): preserve visitor history across cold and warm deep links` | PASS JEST |
| DL-09 | Localization, accessibility và lỗi link | `test(mob): cover localized deep link feedback and accessibility` | PASS |
| DL-10 | Regression, performance và bàn giao | `test(mob): verify visitor deep link navigation and handoff` | BÀN GIAO LOCAL |

## 3. Checklist

### DL-01 — Baseline, URL inventory

- [x] File scope: Hai tài liệu Plan/Task; `mobile/README.md` (đọc); WBS, route và ledger #261/#285–287.
- [x] Đối chiếu contract: Bảng reproduction, SHA và blocker; chưa sửa runtime.
- [ ] RED/repro: Chạy full baseline typecheck/lint/Jest; xác nhận link thiếu slug → not-found, room same-slug selection và unknown route; ghi kết quả thật, kể cả test fail/skip.
- [x] Triển khai: Fetch `origin/dev`; tạo branch nếu được giao triển khai, commit 2 docs. Không sửa lỗi nền ngoài scope.
- [ ] GREEN: `npm run typecheck && npm run lint && npm test -- --runInBand` (ghi exit code, baseline).; ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `docs(mob): plan visitor deep link navigation` hoặc ghi no-op có lý do.

### DL-02 — Parser và route contract

- [x] File scope: Tạo `mobile/src/features/navigation/deepLinkParams.ts` + `deepLinkParams.test.ts`.
- [x] Đối chiếu contract: `parseRoomSlug`, `parseExhibitId`, `parseExhibitIntent`, `parseRoomIntent` và union §3.
- [x] RED/repro: `rejects invalid and reserved slugs`: search, ../, a/b, chuỗi 121 ký tự, array đều undefined; `distinguishes absent from invalid slug`: absent lookup, empty invalid; `accepts matching aliases only`: cùng slug explicit, conflict invalid; `validates optional targets`: hotspot không exhibit invalidTarget; UUID uppercase normalize.
- [x] Triển khai: Implement pure parser, không decode lần hai/trim lỏng; phân biệt undefined với invalid present.
- [x] GREEN: `npm test -- --runInBand deepLinkParams`; ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `feat(mob): validate visitor deep link parameters` hoặc ghi no-op có lý do.

### DL-03 — Public location API dùng chung

- [x] File scope: Tạo `mobile/src/features/navigation/exhibit-location-api.ts` + `.test.ts`; sửa `mobile/src/features/search/useSearchNavigation.ts` + test.
- [x] Đối chiếu contract: `fetchExhibitLocation(id,signal): Promise<{exhibitId:string;roomSlug:string}>`.
- [x] RED/repro: `validates location identity and slug`: id khác/slug search/array → 502; `preserves 404 and abort`: 404 không fallback, signal được truyền; `search uses cached room without lookup`: 0 location call, fallback 1 khi thiếu; `late lookup cannot push`.
- [x] Triển khai: Thay schema trùng của Search bằng helper; giữ logic state và cancellation, không đổi route, query key hay Search UI.
- [x] GREEN: `npm test -- --runInBand exhibit-location-api useSearchNavigation`; ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `refactor(mob): share validated public exhibit location lookup` hoặc ghi no-op có lý do.

### DL-04 — Resolver ID-only và offline

- [x] File scope: Tạo `mobile/src/features/navigation/useExhibitDestination.ts` + `.test.tsx`.
- [x] Đối chiếu contract: `useExhibitDestination(intent,focused): DestinationState` §3.
- [x] RED/repro: `explicit and invalid never lookup`; `waits for restore`; `online lookup ignores stale cached location`; `404 never falls back`; `offline unique cached room resolves, missing or ambiguous does not`; `aborts A when B arrives`; `429 respects retry-after`; `does not persist location query`.
- [x] Triển khai: Implement query exact key, meta.persist:false, gc/stale/retry §3, offline scan cache exact keys only; không fetch list hoặc tất cả room. Gate lỗi trước cached data; khi focus lại revalidate, không reuse response từ A.
- [x] GREEN: `npm test -- --runInBand useExhibitDestination`; ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `feat(mob): resolve exhibit deep links with offline-aware location queries` hoặc ghi no-op có lý do.

### DL-05 — Exhibit Detail và query state

- [x] File scope: Sửa `mobile/app/exhibit/[exhibitId].tsx`, `mobile/src/features/catalogue/detailStatus.ts` + test, `mobile/src/features/scene3d/publicRoomApi.ts` + test; tạo `LinkFeedback.tsx` + test; seed/spec.
- [x] Đối chiếu contract: Detail ID-only/explicit, typed HTTP error, localized feedback với retry/CTA.
- [x] RED/repro: `id-only resolves then loads one room`; `explicit wrong room never looks up`; `restoring does not show not-found`; `online location 404 hides cached exhibit`; `room 404 differs from network failure`; `no stale media during identity switch`; `cached offline ready after restore`; `report revision from DTO only`.
- [x] Triển khai: Gate query theo ready; online QR revalidate target room trước hiển thị nếu stale, exact shared query; preserve active focus/foreground, media/session và report. HTTP error status qua ApiException; không sửa fetch toàn bộ. Add seed literals/guard.
- [x] GREEN: `npm test -- --runInBand detailStatus publicRoomApi LinkFeedback deep-link-routes visitor-routes-i18n`; `npm run test:seed` (Backend); ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `fix(mob): resolve exhibit routes and distinguish public content errors` hoặc ghi no-op có lý do.

### DL-06 — QR alias và unknown route

- [x] File scope: Tạo `mobile/app/e/[exhibitId].tsx`; sửa `mobile/app/+not-found.tsx`, `mobile/app/_layout.tsx`; thêm `deep-link-routes.test.tsx`, seed/spec.
- [x] Đối chiếu contract: Alias `/e/:id` thay thế bằng `/exhibit/:id`; 404 localized, Stack route khai báo.
- [x] RED/repro: `alias replaces once with only validated id`; `invalid alias never redirects or calls API`; `unknown route shows localized home action`; `ignores injected revision and redirect`.
- [x] Triển khai: Dùng Redirect/replace sau khi validate, không chuyển tiếp params không thuộc contract; không thêm global listener hoặc association HTTPS. Giữ route names khác. Seed + guard.
- [x] GREEN: `npm test -- --runInBand deep-link-routes LinkFeedback`; `npm run test:seed` (Backend); ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `feat(mob): support stable exhibit aliases and localized link fallback` hoặc ghi no-op có lý do.

### DL-07 — Room, catalogue và warm selection

- [x] File scope: Sửa `mobile/app/catalogue/[slug].tsx`, `mobile/app/room/[slug].tsx`; tạo `mobile/src/features/navigation/roomLinkTarget.ts` + test; chỉ sửa `GalleryRoomView.tsx`/test nếu boundary key không đủ; seed/spec.
- [x] Đối chiếu contract: `resolveRoomTarget(intent, room)` và route guard, normalized identity key.
- [x] RED/repro: `bad room slug never fetches`; `wrong room response never renders`; `warm same-room A to B selects B`; `cross-room id and foreign hotspot do not select`; `valid exhibit invalid hotspot keeps exhibit`; `locale/refetch preserves camera`; `AR return keeps snapshot`; `scene3d disabled never mounts Gallery`.
- [x] Triển khai: Validate params trước query, identity/membership trước Gallery; show localized invalid-target notice; scene3d flag fallback catalogue/Detail bằng replace. Preserve actual AR return semantics, không refactor engine; test direct and warm route, seed + guard.
- [x] GREEN: `npm test -- --runInBand roomLinkTarget deep-link-routes GalleryRoomView arReturnState visitor-routes-i18n`; `npm run test:seed` (Backend); ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `fix(mob): validate room links and restore targeted exhibit selection` hoặc ghi no-op có lý do.

### DL-08 — Cold/warm start, Back và media lifecycle

- [x] File scope: Sửa `mobile/app/_layout.tsx`, route integration tests; `mobile/src/features/navigation/deep-link-regression.test.tsx`.
- [x] Đối chiếu contract: Anchor `(tabs)` cho cold entry (kiểm Expo Router 4 initialRouteName trong local types); Back CTA an toàn, không reset stack warm.
- [ ] RED/repro: `cold detail has home or rooms escape`; `warm search to external detail keeps prior state`; `alias back does not revisit alias`; `A audio unloads when B opens`; `repeated same link does not issue duplicate lookup in flight`; `browser reload and Back do not go into redirect loop`.
- [x] Triển khai: Dùng navigator ownership, `unstable_settings.initialRouteName = "(tabs)"` nếu integration chứng minh hỗ trợ, không thêm Linking event handler. Nếu không có history, CTA replace về Rooms/Home. Không autoplay/audio cache regression. RNTL mocks không thay thế test native; kiểm browser direct/reload/back.
- [ ] GREEN: `npm test -- --runInBand deep-link-regression deep-link-routes VisitorTabs useAudioGuide AudioGuidePlayer`; ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `fix(mob): preserve visitor history across cold and warm deep links` hoặc ghi no-op có lý do.

### DL-09 — Localization, accessibility và lỗi link

- [x] File scope: Sửa tests navigation/LinkFeedback, seed/spec nếu thiếu keys; không đổi global theme.
- [x] Đối chiếu contract: Regression locale/theme/focus/feedback.
- [x] RED/repro: `six locales update mounted feedback`; `invalid link has reachable action at 320px`; `offline status is not endless loading`; `retry targets only failed query`; `retry-after not clickable before deadline`; `focus and 48dp controls`.
- [x] Triển khai: Đối chiếu seed literal keys, placeholder parity, Admin override; test Web keyboard và dark/light; native font 2x chờ thiết bị nếu chưa có. Không thêm chuỗi raw error.
- [x] GREEN: `npm test -- --runInBand LinkFeedback deep-link-routes deep-link-regression`; Backend `npm run test:seed`; FE `npm test -- tests/public-ui-translations.spec.ts`; ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `test(mob): cover localized deep link feedback and accessibility` hoặc ghi no-op có lý do.

### DL-10 — Regression, performance và bàn giao

- [x] File scope: Tests regression; `mobile/README.md`; hai tài liệu evidence.
- [x] Đối chiếu contract: Quality gates, request trace, manual matrix và README command.
- [ ] RED/repro: Test 0 network invalid, 0 lookup explicit, 1 lookup ID-only + 1 target room fetch khi cold; same-id concurrent dedupe; no fan-out; fixture và API local chỉ đọc; Home/Rooms/Search/Detail/Report/audio offline/tour/AR regressions.
- [x] Triển khai: Chạy full gates §8; kiểm native custom scheme cold/warm Android/iOS nếu có build; ghi lệnh/repro, log, SHA, blocker. Không đóng E14-03 hoặc claim HTTPS verified. Không tạo commit rỗng; nếu chỉ docs dùng `docs(mob): record deep link verification evidence`.
- [ ] GREEN: Full commands §8, `git diff --check`, `git status --short`; ghi exit code/pass/fail/skip và SHA thực.
- [x] Review, commit `test(mob): verify visitor deep link navigation and handoff` hoặc ghi no-op có lý do.

## 4. Ma trận nghiệm thu

| AC | Checkpoint | Điều kiện | Evidence / trạng thái |
|---|---|---|---|
| AC01 | DL-02 | Param UUID/slug/alias sai, array/conflict/reserved: không request, feedback đúng. | Jest parser và Expo Router route test; invalid/reserved/repeated không mở hiện vật. |
| AC02 | DL-03/04 | Location đúng ID/slug, 404/429/schema/abort phân biệt, không stale A→B; Search giữ behavior. | Jest location, resolver và Search; kiểm 404/429/schema/cancel và response sai ID. |
| AC03 | DL-04/05 | Detail có slug đúng mở từ shared room query; thiếu slug lookup 1 location + 1 target room khi cold; không fan-out. | Jest Detail revalidation với shared room query; Chrome fixture và API local đo 1 location + 1 phòng khi cold; slug tường minh chỉ gọi phòng. |
| AC04 | DL-04/05 | Restore không báo 404 sớm; offline duy nhất cache đúng mở được, 0/nhiều match báo offline; online 404 không dùng stale. | Jest restore/cache 0–1–2 match và 404 online; giữ query phòng đã xác minh. |
| AC05 | DL-05 | Membership/revision được kiểm từ DTO; không render sai hiện vật, report không tin revision URL; media cleanup/no autoplay. | Jest kiểm membership, DTO revision và audio theo focus; regression Media cũ trong full suite. |
| AC06 | DL-06 | Alias /e/:id replace đúng, không loop, invalid alias và unknown route có CTA thật. | Jest Expo Router kiểm replace và invalid alias; Chrome xác nhận `/e` thay route rồi reload và Back không lặp alias. |
| AC07 | DL-07 | Room/catalogue slug guard; warm A→B cùng phòng chọn đúng exhibit/hotspot; cross-room không chọn nhầm. | Jest Room/Catalogue và Gallery xác nhận slug guard, warm target và cross-room ID. |
| AC08 | DL-07/08 | Feature flag 3D off không mount renderer; AR return/Back/locale giữ state đúng. | Jest 3D off, camera/AR snapshot và locale; AR native còn chờ thiết bị. |
| AC09 | DL-08 | Cold native có đường về, warm giữ history; Web reload/Back, không listener Linking song song. | RNTL dùng Expo Router thật với anchor Tabs; Chrome reload/Back pass và cold anchor chưa mount Home; Search warm giữ input; native cold/warm/hardware Back PENDING_DEVICE. |
| AC10 | DL-09 | 6 locale, light/dark, focus/a11y, retry/offline rõ, seed guard/admin override giữ nguyên. | CMS fixture sáu locale và seed guard pass; Chrome 320/390/768 px, dark/light, keyboard vào CTA; Retry-After tắt retry trước hạn; native fontScale 2 còn chờ. |
| AC11 | DL-10 | Full quality gates, request budget, Hermes ≤4 MiB/platform, không dependency/API/schema/cache policy mới. | Local typecheck/lint/Jest, Backend, Frontend, SDK check và Hermes pass; trace kiểm đúng ngân sách request. |
| AC12 | DL-10 | Native Android/iOS custom scheme cold/warm có evidence hoặc blocker; CMS staging/HTTPS association ghi pending riêng, handoff TV5. | ADB không có thiết bị; PENDING_DEVICE (#268), PENDING_ENV, PENDING_PLATFORM. Bàn giao route/fixture cho TV5 (#273). |

## 5. Ma trận QA thực tế

| Kịch bản | Môi trường | Evidence cần ghi | Trạng thái |
|---|---|---|---|
| Parser invalid/array/conflict, 404/429, schema mismatch, stale/cancel | Jest/RNTL | Test names, RED/GREEN, exit code | PASS Jest/RNTL; cả route và parser được kiểm, ID cũ tới trễ không điều hướng. |
| Query restore, offline cache 0/1/2 match, search non-persist, room stale revalidate | Jest + Web fixture | Trace/cache snapshot đã lược dữ liệu nhạy cảm | PASS Jest; query vị trí chỉ nằm ở RAM, cache phòng phải khớp membership và slug. |
| Direct `/e`, explicit/alias slug, room warm target, unknown, Back/reload | Expo Web 320/390/768, light/dark, 6 locale | URL/DOM, screenshot, request counts | PASS Chrome direct/reload/Back, 6 locale, 320/390/768 px light/dark. RNTL kiểm warm room target và unknown route. |
| QR ID-only thật, slug hợp lệ, API 404 (read-only) | Local API được phép | Request trace, public IDs, không mutate DB | PASS API local HTTP 200/200, đúng phòng, và HTTP 404 cho UUID không tồn tại; không ghi DB. |
| Home/Rooms/Search→Detail→Report, Audio offline #287, room/AR return | Jest/Web + native khi có | Regression test/log, không gửi report thật | PASS route regression và full Mobile Jest. Native PENDING_DEVICE. |
| Custom scheme cold/warm, Android hardware Back | Android dev/internal build | adb log, OS/build/SHA, video | PENDING_DEVICE nếu chưa có #268 |
| Custom scheme cold/warm, native Back | iOS dev/internal build/simulator | simctl log hoặc device recording, build/SHA | PENDING_DEVICE nếu chưa có #268 |
| VoiceOver/TalkBack, font 2x | Native device, phối hợp TV5 | Audit evidence | PENDING_DEVICE |
| CMS 6 locale | Staging được cấp quyền | Seed/read-only response, Admin override | PENDING_ENV |
| HTTPS QR tự mở native | TV1 + domain/signing thật | AASA/assetlinks + verified link trên hai OS | PENDING_PLATFORM (ngoài scope) |

### Ngân sách

| Hạng mục | Mục tiêu | Số đo thực |
|---|---|---|
| Invalid input | 0 location/room requests | 0 location hoặc room-detail request trong Chrome, kể cả query lặp và alias mã hóa hai lần. |
| Explicit slug | 0 location requests, 1 target room cold | 0 location, 1 target room khi cold trong Chrome. |
| ID-only online cold | 1 location + 1 target room request, không fan-out (retry lỗi ghi riêng) | 1 location và 1 target room trong Chrome, cả fixture và API local; 429 retry chỉ sau hạn. |
| Offline cache | 0 remote lookup khi offline | 0 location request theo Jest; chỉ mở khi có một room cache khớp. |
| Alias | 1 replace, không history loop | Chrome reload/Back pass; Expo Router test kiểm replace một lần. |
| GLB/audio | Không auto play hoặc load sai target; 3D chỉ khi vào route và flag bật | Trace không có request GLB/audio trong luồng nghiệm thu; Jest kiểm lifecycle và AR. |
| Hermes | ≤4,194,304 bytes/platform | `npm run perf:bundle` exit 0. Android 3,67 MiB và iOS 3,67 MiB / 4,00 MiB. |

## 6. Evidence ledger

| Checkpoint | SHA / no-op | Lệnh + exit code / số test | Evidence / blocker | Trạng thái |
|---|---|---|---|---|
| DL-01 | `db3bb1ee` | Baseline npm ci, typecheck, lint exit 0. Jest báo 684 pass và 2 skip, kèm cảnh báo teardown lâu. | Checkout ổ D. Chrome tái hiện UUID chỉ-ID báo không tìm thấy và trang 404 hardcode VI. Baseline đầu fe51b8b1 có CI #261 4/4 pass. | BASELINE |
| DL-02 | `6e951af5` | Jest parser 15 pass; typecheck/lint pass. | Đối chiếu slug/UUID/alias, array, rỗng, query trùng, ký tự mã hóa, ID optional. | PASS |
| DL-03 | `5a944a0e` | Jest location và Search 10 pass; typecheck/lint pass. | Đúng ID và slug, giữ HTTP 404/AbortSignal, chặn response sai và giữ room-map fast path. | PASS |
| DL-04 | `7be95f51` | Jest resolver 6 pass; typecheck/lint pass. | Chờ restore, chỉ nhận một phòng cache đúng, cập nhật vị trí khi online, loại stale A/B, một request concurrent, meta.persist:false, Retry-After. | PASS |
| DL-05 | `7e39ed93` | Jest Detail, state, room API và feedback 35 pass; seed/typecheck/lint pass. | Revalidate phòng đích, 404 khác lỗi mạng; DTO cung cấp revision Report; audio theo focus/foreground. | PASS |
| DL-06 | `f407e92c` | Jest alias/LinkFeedback 5 pass; seed/typecheck/lint pass. | Expo Router thay route alias bằng Detail, bỏ params ngoài hợp đồng. Unknown route và CTA dùng CMS i18n. | PASS |
| DL-07 | `6f281146` | Jest Room/Catalogue/Gallery/AR/i18n 53 pass; seed/typecheck/lint pass. | Warm cùng phòng đổi target, refresh giữ camera, khôi phục snapshot AR, 3D off đi đúng đích. Native còn chờ. | PASS JEST |
| DL-08 | `ae4ba7e6` | Jest Expo Router, Gallery route và audio 46 pass; typecheck/lint pass. | RED cold Detail/alias thiếu stack Back; anchor Tabs xác minh qua renderRouter. Warm Search giữ input. | PASS JEST |
| DL-09 | `eb4ff351` | Jest 8 suite, 52 ca pass; seed/typecheck/lint pass. | RED Expo Router decode hai lần. Dùng params navigation đã decode một lần, chặn array và thêm regression Retry-After ở phòng/cấu hình i18n sáu locale. | PASS |
| DL-10 | Commit tài liệu này | Mobile typecheck/lint/SDK check exit 0; Jest cuối 766 pass/136 suite; Backend 17 seed/9 contract, Frontend 22 i18n. Hermes 3,67 MiB Android và iOS. | Chrome live + fixture, RED/GREEN cho cold Tabs anchor, review độc lập lần cuối, hướng dẫn README. Native, CMS staging và HTTPS association còn chờ. | BÀN GIAO LOCAL |

## 7. Definition of Done

- [x] Fetch dev mới nhất, baseline SHA và CI, diff scope rõ.
- [x] 12 AC có evidence hoặc blocker cụ thể, không đánh dấu PASS giả.
- [x] Full typecheck/lint/Jest, Backend typecheck/lint/build/seed, FE translation regression, bundle budget và diff check; ghi lệnh, số test và SHA.
- [x] Native link cold/warm/Back được kiểm trên build thật hoặc ghi PENDING_DEVICE với #268; không dùng Web/Jest thay native evidence.
- [x] Không sửa Web QR/HTTPS association, không thêm native config/secrets; ghi PENDING_PLATFORM nếu chưa verified HTTPS.
- [x] Giữ code #285–287, route Search #261, AR snapshot và audio focus/lifecycle; không sửa cache service/engine/CI ngoài scope.
- [x] Seed sáu locale, guard pass, CMS staging evidence hoặc PENDING_ENV.
- [x] Reviewer độc lập và PR title/description theo diff thực. Không push/merge khi chưa được giao.

**PR title:** `fix(mob): complete visitor deep link navigation and exhibit resolution`

**Sau PR:** Web–Mobile Helper Parity (E4-04/E6-03); Visitor E2E (E14-03) sau Maestro #273. Không đóng các Issue của thành viên khác chỉ vì code đã merge.

## 8. Kết quả kiểm tra local

- Nhánh được tạo từ `fe51b8b1` ngay tại project ổ D. Sau DL-09, chín commit được rebase sạch lên `9115b00e`. Kiểm tra diff giữ thay đổi tier/cache 3D từ dev. CI của base đạt 4/4 job. [CI #288](https://github.com/ailabs26/ailabs-museum/actions/runs/48575394259)
- Mobile `npm ci --no-audit --no-fund --prefer-offline`, `npm run typecheck`, `npm run lint` và `npx expo install --check` exit 0. Lượt Jest mặc định sau rebase báo 765 pass và cảnh báo teardown. Sau sửa cold Tabs anchor, `npm test -- --runInBand --forceExit` exit 0 với 136 suite, 766 test pass, không skip. `--forceExit` kết thúc tiến trình sau khi toàn bộ test chạy xong.
- Backend `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:seed` exit 0 và 17 test seed pass. Hai bộ contract Public Location/Search pass 9. Frontend `npm test -- tests/public-ui-translations.spec.ts` pass 22. Phần Backend/Frontend của dev giữ cùng nội dung qua lần rebase.
- Hermes pass theo `npm run perf:bundle` trên Windows với URL API local trong tiến trình. Hai nền tảng 3,67 MiB theo script, dưới 4 MiB. Lượt đo cuối có bản sửa cold Tabs anchor.
- Chrome dùng Expo Web tại localhost:8081. Trace `browser-deep-link-trace.zip`, `fixture-results.json`, ảnh `alias-detail-390.png` và sáu ảnh trạng thái invalid nằm trong thư mục QA `mobile-deep-link` ngoài repo. Fixture dùng phòng Home khác với phòng đích để kiểm fan-out. Cả reload, Back, CTA bàn phím, lỗi 404, Retry-After, query lặp và alias mã hóa hai lần đều pass. Light/dark và viewport 320, 390 và 768 px đã kiểm.
- API local 3001 được đọc qua link thật của `[Mẫu] Mũ bảo hộ`. App gửi một request location và một request room-detail, cả hai HTTP 200. UUID vắng đã xác minh HTTP 404 riêng. Ảnh `alias-live-390.png` là giao diện sau lookup live.
- Review độc lập xác nhận raw route params xử lý đúng một lần decode, room/catalogue giữ nút Retry chờ hạn, và cold Tabs anchor chỉ mount Home sau lần focus đầu tiên. Những tab đã mở vẫn được giữ khi mở Detail. Tự refetch phòng khi remount/window focus tiếp tục theo chính sách dùng chung của room query.
- `PENDING_DEVICE` cho Android/iOS cold/warm, hardware Back, VoiceOver/TalkBack và font scale 2. ADB trả danh sách rỗng, máy thiếu executable Android emulator. `PENDING_ENV` cho seed và override CMS staging. `PENDING_PLATFORM` cho domain/signing và HTTPS verified association của TV1.

### Mô tả PR dự kiến

- Bổ sung route `/e/:id` và Detail chỉ-ID qua public location. Kiểm slug, UUID, membership, restore/offline, lỗi địa chỉ và Retry-After.
- Hỗ trợ Back khi mở từ ngoài app và giữ state warm Search, room target, AR snapshot cùng vòng đời audio.
- Bàn giao cho TV5 các route và fixture đã xác minh ở Expo Web và Jest; kiểm custom scheme trên dev build khi có thiết bị.
