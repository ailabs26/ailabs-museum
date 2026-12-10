# Danh sách công việc — Mobile Deep Link Navigation (TV3)

**Trạng thái:** Đang triển khai trên project ổ D.
**Owner:** TV3 (`dinhtienn`), MOB-E4-05 (3 SP gốc; không cộng SP cho các checkpoint kỹ thuật).
**Nhánh:** `fix/mob-deep-link-navigation` → `dev`.
**Baseline:** `fe51b8b1bcb67bc212c18330ca14c30d25381c56` (10/12/2026), #261/#285–287 đã merge, 4/4 CI xanh theo GitHub.
**Plan:** [mobile-deep-link-navigation-plan.md](../plans/mobile-deep-link-navigation-plan.md).
**Phụ thuộc:** #268 native build (TV1), #273 Maestro (TV5, chỉ handoff), TV2 cache/audio giữ nguyên. HTTPS verified links ngoài scope, phối hợp TV1 khi có domain/signing thật.

## 1. Phạm vi

Hoàn thiện custom scheme `auramuseum`, route room/catalogue/exhibit, alias `/e/:id` trên Mobile, lookup vị trí hiện vật, validation, loading/offline/error/404, history và selection warm link. Dùng lại endpoint hiện có, không thay QR Web hoặc tự nhận HTTPS mở app, không thêm scanner, dependency, engine, cache policy hoặc E2E harness.

## 2. Checkpoint và commit

| ID | Nội dung | Commit đề xuất | Trạng thái |
|---|---|---|---|
| DL-01 | Baseline, URL inventory | `docs(mob): plan visitor deep link navigation` | TODO |
| DL-02 | Parser và route contract | `feat(mob): validate visitor deep link parameters` | TODO |
| DL-03 | Public location API dùng chung | `refactor(mob): share validated public exhibit location lookup` | TODO |
| DL-04 | Resolver ID-only và offline | `feat(mob): resolve exhibit deep links with offline-aware location queries` | TODO |
| DL-05 | Exhibit Detail và query state | `fix(mob): resolve exhibit routes and distinguish public content errors` | TODO |
| DL-06 | QR alias và unknown route | `feat(mob): support stable exhibit aliases and localized link fallback` | TODO |
| DL-07 | Room, catalogue và warm selection | `fix(mob): validate room links and restore targeted exhibit selection` | TODO |
| DL-08 | Cold/warm start, Back và media lifecycle | `fix(mob): preserve visitor history across cold and warm deep links` | TODO |
| DL-09 | Localization, accessibility và lỗi link | `test(mob): cover localized deep link feedback and accessibility` | TODO |
| DL-10 | Regression, performance và bàn giao | `test(mob): verify visitor deep link navigation and handoff` | TODO |

## 3. Checklist

### DL-01 — Baseline, URL inventory

- [ ] File scope: Hai tài liệu Plan/Task; `mobile/README.md` (đọc); WBS, route và ledger #261/#285–287.
- [ ] Đối chiếu contract: Bảng reproduction, SHA và blocker; chưa sửa runtime.
- [ ] RED/repro: Chạy full baseline typecheck/lint/Jest; xác nhận link thiếu slug → not-found, room same-slug selection và unknown route; ghi kết quả thật, kể cả test fail/skip.
- [ ] Triển khai: Fetch `origin/dev`; tạo branch nếu được giao triển khai, commit 2 docs. Không sửa lỗi nền ngoài scope.
- [ ] GREEN: `npm run typecheck && npm run lint && npm test -- --runInBand` (ghi exit code, baseline).; ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `docs(mob): plan visitor deep link navigation` hoặc ghi no-op có lý do.

### DL-02 — Parser và route contract

- [ ] File scope: Tạo `mobile/src/features/navigation/deepLinkParams.ts` + `deepLinkParams.test.ts`.
- [ ] Đối chiếu contract: `parseRoomSlug`, `parseExhibitId`, `parseExhibitIntent`, `parseRoomIntent` và union §3.
- [ ] RED/repro: `rejects invalid and reserved slugs`: search, ../, a/b, chuỗi 121 ký tự, array đều undefined; `distinguishes absent from invalid slug`: absent lookup, empty invalid; `accepts matching aliases only`: cùng slug explicit, conflict invalid; `validates optional targets`: hotspot không exhibit invalidTarget; UUID uppercase normalize.
- [ ] Triển khai: Implement pure parser, không decode lần hai/trim lỏng; phân biệt undefined với invalid present.
- [ ] GREEN: `npm test -- --runInBand deepLinkParams`; ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `feat(mob): validate visitor deep link parameters` hoặc ghi no-op có lý do.

### DL-03 — Public location API dùng chung

- [ ] File scope: Tạo `mobile/src/features/navigation/exhibit-location-api.ts` + `.test.ts`; sửa `mobile/src/features/search/useSearchNavigation.ts` + test.
- [ ] Đối chiếu contract: `fetchExhibitLocation(id,signal): Promise<{exhibitId:string;roomSlug:string}>`.
- [ ] RED/repro: `validates location identity and slug`: id khác/slug search/array → 502; `preserves 404 and abort`: 404 không fallback, signal được truyền; `search uses cached room without lookup`: 0 location call, fallback 1 khi thiếu; `late lookup cannot push`.
- [ ] Triển khai: Thay schema trùng của Search bằng helper; giữ logic state và cancellation, không đổi route, query key hay Search UI.
- [ ] GREEN: `npm test -- --runInBand exhibit-location-api useSearchNavigation`; ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `refactor(mob): share validated public exhibit location lookup` hoặc ghi no-op có lý do.

### DL-04 — Resolver ID-only và offline

- [ ] File scope: Tạo `mobile/src/features/navigation/useExhibitDestination.ts` + `.test.tsx`.
- [ ] Đối chiếu contract: `useExhibitDestination(intent,focused): DestinationState` §3.
- [ ] RED/repro: `explicit and invalid never lookup`; `waits for restore`; `online lookup ignores stale cached location`; `404 never falls back`; `offline unique cached room resolves, missing or ambiguous does not`; `aborts A when B arrives`; `429 respects retry-after`; `does not persist location query`.
- [ ] Triển khai: Implement query exact key, meta.persist:false, gc/stale/retry §3, offline scan cache exact keys only; không fetch list hoặc tất cả room. Gate lỗi trước cached data; khi focus lại revalidate, không reuse response từ A.
- [ ] GREEN: `npm test -- --runInBand useExhibitDestination`; ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `feat(mob): resolve exhibit deep links with offline-aware location queries` hoặc ghi no-op có lý do.

### DL-05 — Exhibit Detail và query state

- [ ] File scope: Sửa `mobile/app/exhibit/[exhibitId].tsx`, `mobile/src/features/catalogue/detailStatus.ts` + test, `mobile/src/features/scene3d/publicRoomApi.ts` + test; tạo `LinkFeedback.tsx` + test; seed/spec.
- [ ] Đối chiếu contract: Detail ID-only/explicit, typed HTTP error, localized feedback với retry/CTA.
- [ ] RED/repro: `id-only resolves then loads one room`; `explicit wrong room never looks up`; `restoring does not show not-found`; `online location 404 hides cached exhibit`; `room 404 differs from network failure`; `no stale media during identity switch`; `cached offline ready after restore`; `report revision from DTO only`.
- [ ] Triển khai: Gate query theo ready; online QR revalidate target room trước hiển thị nếu stale, exact shared query; preserve active focus/foreground, media/session và report. HTTP error status qua ApiException; không sửa fetch toàn bộ. Add seed literals/guard.
- [ ] GREEN: `npm test -- --runInBand detailStatus publicRoomApi LinkFeedback deep-link-routes visitor-routes-i18n`; `npm run test:seed` (Backend); ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `fix(mob): resolve exhibit routes and distinguish public content errors` hoặc ghi no-op có lý do.

### DL-06 — QR alias và unknown route

- [ ] File scope: Tạo `mobile/app/e/[exhibitId].tsx`; sửa `mobile/app/+not-found.tsx`, `mobile/app/_layout.tsx`; thêm `deep-link-routes.test.tsx`, seed/spec.
- [ ] Đối chiếu contract: Alias `/e/:id` thay thế bằng `/exhibit/:id`; 404 localized, Stack route khai báo.
- [ ] RED/repro: `alias replaces once with only validated id`; `invalid alias never redirects or calls API`; `unknown route shows localized home action`; `ignores injected revision and redirect`.
- [ ] Triển khai: Dùng Redirect/replace sau khi validate, không chuyển tiếp params không thuộc contract; không thêm global listener hoặc association HTTPS. Giữ route names khác. Seed + guard.
- [ ] GREEN: `npm test -- --runInBand deep-link-routes LinkFeedback`; `npm run test:seed` (Backend); ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `feat(mob): support stable exhibit aliases and localized link fallback` hoặc ghi no-op có lý do.

### DL-07 — Room, catalogue và warm selection

- [ ] File scope: Sửa `mobile/app/catalogue/[slug].tsx`, `mobile/app/room/[slug].tsx`; tạo `mobile/src/features/navigation/roomLinkTarget.ts` + test; chỉ sửa `GalleryRoomView.tsx`/test nếu boundary key không đủ; seed/spec.
- [ ] Đối chiếu contract: `resolveRoomTarget(intent, room)` và route guard, normalized identity key.
- [ ] RED/repro: `bad room slug never fetches`; `wrong room response never renders`; `warm same-room A to B selects B`; `cross-room id and foreign hotspot do not select`; `valid exhibit invalid hotspot keeps exhibit`; `locale/refetch preserves camera`; `AR return keeps snapshot`; `scene3d disabled never mounts Gallery`.
- [ ] Triển khai: Validate params trước query, identity/membership trước Gallery; show localized invalid-target notice; scene3d flag fallback catalogue/Detail bằng replace. Preserve actual AR return semantics, không refactor engine; test direct and warm route, seed + guard.
- [ ] GREEN: `npm test -- --runInBand roomLinkTarget deep-link-routes GalleryRoomView arReturnState visitor-routes-i18n`; `npm run test:seed` (Backend); ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `fix(mob): validate room links and restore targeted exhibit selection` hoặc ghi no-op có lý do.

### DL-08 — Cold/warm start, Back và media lifecycle

- [ ] File scope: Sửa `mobile/app/_layout.tsx`, route integration tests; `mobile/src/features/navigation/deep-link-regression.test.tsx`.
- [ ] Đối chiếu contract: Anchor `(tabs)` cho cold entry (kiểm Expo Router 4 initialRouteName trong local types); Back CTA an toàn, không reset stack warm.
- [ ] RED/repro: `cold detail has home or rooms escape`; `warm search to external detail keeps prior state`; `alias back does not revisit alias`; `A audio unloads when B opens`; `repeated same link does not issue duplicate lookup in flight`; `browser reload and Back do not go into redirect loop`.
- [ ] Triển khai: Dùng navigator ownership, `unstable_settings.initialRouteName = "(tabs)"` nếu integration chứng minh hỗ trợ, không thêm Linking event handler. Nếu không có history, CTA replace về Rooms/Home. Không autoplay/audio cache regression. RNTL mocks không thay thế test native; kiểm browser direct/reload/back.
- [ ] GREEN: `npm test -- --runInBand deep-link-regression deep-link-routes VisitorTabs useAudioGuide AudioGuidePlayer`; ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `fix(mob): preserve visitor history across cold and warm deep links` hoặc ghi no-op có lý do.

### DL-09 — Localization, accessibility và lỗi link

- [ ] File scope: Sửa tests navigation/LinkFeedback, seed/spec nếu thiếu keys; không đổi global theme.
- [ ] Đối chiếu contract: Regression locale/theme/focus/feedback.
- [ ] RED/repro: `six locales update mounted feedback`; `invalid link has reachable action at 320px`; `offline status is not endless loading`; `retry targets only failed query`; `retry-after not clickable before deadline`; `focus and 48dp controls`.
- [ ] Triển khai: Đối chiếu seed literal keys, placeholder parity, Admin override; test Web keyboard và dark/light; native font 2x chờ thiết bị nếu chưa có. Không thêm chuỗi raw error.
- [ ] GREEN: `npm test -- --runInBand LinkFeedback deep-link-routes deep-link-regression`; Backend `npm run test:seed`; FE `npm test -- tests/public-ui-translations.spec.ts`; ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `test(mob): cover localized deep link feedback and accessibility` hoặc ghi no-op có lý do.

### DL-10 — Regression, performance và bàn giao

- [ ] File scope: Tests regression; `mobile/README.md`; hai tài liệu evidence.
- [ ] Đối chiếu contract: Quality gates, request trace, manual matrix và README command.
- [ ] RED/repro: Test 0 network invalid, 0 lookup explicit, 1 lookup ID-only + 1 target room fetch khi cold; same-id concurrent dedupe; no fan-out; fixture và API local chỉ đọc; Home/Rooms/Search/Detail/Report/audio offline/tour/AR regressions.
- [ ] Triển khai: Chạy full gates §8; kiểm native custom scheme cold/warm Android/iOS nếu có build; ghi lệnh/repro, log, SHA, blocker. Không đóng E14-03 hoặc claim HTTPS verified. Không tạo commit rỗng; nếu chỉ docs dùng `docs(mob): record deep link verification evidence`.
- [ ] GREEN: Full commands §8, `git diff --check`, `git status --short`; ghi exit code/pass/fail/skip và SHA thực.
- [ ] Review, commit `test(mob): verify visitor deep link navigation and handoff` hoặc ghi no-op có lý do.

## 4. Ma trận nghiệm thu

| AC | Checkpoint | Điều kiện | Evidence / trạng thái |
|---|---|---|---|
| AC01 | DL-02 | Param UUID/slug/alias sai, array/conflict/reserved: không request, feedback đúng. | TODO |
| AC02 | DL-03/04 | Location đúng ID/slug, 404/429/schema/abort phân biệt, không stale A→B; Search giữ behavior. | TODO |
| AC03 | DL-04/05 | Detail có slug đúng mở từ shared room query; thiếu slug lookup 1 location + 1 target room khi cold; không fan-out. | TODO |
| AC04 | DL-04/05 | Restore không báo 404 sớm; offline duy nhất cache đúng mở được, 0/nhiều match báo offline; online 404 không dùng stale. | TODO |
| AC05 | DL-05 | Membership/revision được kiểm từ DTO; không render sai hiện vật, report không tin revision URL; media cleanup/no autoplay. | TODO |
| AC06 | DL-06 | Alias /e/:id replace đúng, không loop, invalid alias và unknown route có CTA thật. | TODO |
| AC07 | DL-07 | Room/catalogue slug guard; warm A→B cùng phòng chọn đúng exhibit/hotspot; cross-room không chọn nhầm. | TODO |
| AC08 | DL-07/08 | Feature flag 3D off không mount renderer; AR return/Back/locale giữ state đúng. | TODO |
| AC09 | DL-08 | Cold native có đường về, warm giữ history; Web reload/Back, không listener Linking song song. | TODO |
| AC10 | DL-09 | 6 locale, light/dark, focus/a11y, retry/offline rõ, seed guard/admin override giữ nguyên. | TODO |
| AC11 | DL-10 | Full quality gates, request budget, Hermes ≤4 MiB/platform, không dependency/API/schema/cache policy mới. | TODO |
| AC12 | DL-10 | Native Android/iOS custom scheme cold/warm có evidence hoặc blocker; CMS staging/HTTPS association ghi pending riêng, handoff TV5. | TODO |

## 5. Ma trận QA thực tế

| Kịch bản | Môi trường | Evidence cần ghi | Trạng thái |
|---|---|---|---|
| Parser invalid/array/conflict, 404/429, schema mismatch, stale/cancel | Jest/RNTL | Test names, RED/GREEN, exit code | TODO |
| Query restore, offline cache 0/1/2 match, search non-persist, room stale revalidate | Jest + Web fixture | Trace/cache snapshot đã lược dữ liệu nhạy cảm | TODO |
| Direct `/e`, explicit/alias slug, room warm target, unknown, Back/reload | Expo Web 320/390/768, light/dark, 6 locale | URL/DOM, screenshot, request counts | TODO |
| QR ID-only thật, slug hợp lệ, API 404 (read-only) | Local API được phép | Request trace, public IDs, không mutate DB | TODO |
| Home/Rooms/Search→Detail→Report, Audio offline #287, room/AR return | Jest/Web + native khi có | Regression test/log, không gửi report thật | TODO |
| Custom scheme cold/warm, Android hardware Back | Android dev/internal build | adb log, OS/build/SHA, video | PENDING_DEVICE nếu chưa có #268 |
| Custom scheme cold/warm, native Back | iOS dev/internal build/simulator | simctl log hoặc device recording, build/SHA | PENDING_DEVICE nếu chưa có #268 |
| VoiceOver/TalkBack, font 2x | Native device, phối hợp TV5 | Audit evidence | PENDING_DEVICE |
| CMS 6 locale | Staging được cấp quyền | Seed/read-only response, Admin override | PENDING_ENV |
| HTTPS QR tự mở native | TV1 + domain/signing thật | AASA/assetlinks + verified link trên hai OS | PENDING_PLATFORM (ngoài scope) |

### Ngân sách

| Hạng mục | Mục tiêu | Số đo thực |
|---|---|---|
| Invalid input | 0 location/room requests | TODO |
| Explicit slug | 0 location requests, 1 target room cold | TODO |
| ID-only online cold | 1 location + 1 target room request, không fan-out (retry lỗi ghi riêng) | TODO |
| Offline cache | 0 remote lookup khi offline | TODO |
| Alias | 1 replace, không history loop | TODO |
| GLB/audio | Không auto play hoặc load sai target; 3D chỉ khi vào route và flag bật | TODO |
| Hermes | ≤4,194,304 bytes/platform | TODO |

## 6. Evidence ledger

| Checkpoint | SHA / no-op | Lệnh + exit code / số test | Evidence / blocker | Trạng thái |
|---|---|---|---|---|
| DL-01 | Commit kế hoạch | Mobile npm ci/typecheck/lint exit 0; Jest báo 684 pass, 2 skip, có cảnh báo tiến trình test chưa thoát ngay. | Checkout ổ D, origin/dev fe51b8b1, CI #261 4/4 pass. Chrome tái hiện UUID chỉ-ID báo không tìm thấy và 404 hardcode VI. | BASELINE |
| DL-02 | TODO | TODO | TODO | TODO |
| DL-03 | TODO | TODO | TODO | TODO |
| DL-04 | TODO | TODO | TODO | TODO |
| DL-05 | TODO | TODO | TODO | TODO |
| DL-06 | TODO | TODO | TODO | TODO |
| DL-07 | TODO | TODO | TODO | TODO |
| DL-08 | TODO | TODO | TODO | TODO |
| DL-09 | TODO | TODO | TODO | TODO |
| DL-10 | TODO | TODO | TODO | TODO |

## 7. Definition of Done

- [ ] Fetch dev mới nhất, baseline SHA và CI, diff scope rõ.
- [ ] 12 AC có evidence hoặc blocker cụ thể, không đánh dấu PASS giả.
- [ ] Full typecheck/lint/Jest, Backend typecheck/lint/build/seed, FE translation regression, bundle budget và diff check; ghi lệnh, số test và SHA.
- [ ] Native link cold/warm/Back được kiểm trên build thật hoặc ghi PENDING_DEVICE với #268; không dùng Web/Jest thay native evidence.
- [ ] Không sửa Web QR/HTTPS association, không thêm native config/secrets; ghi PENDING_PLATFORM nếu chưa verified HTTPS.
- [ ] Giữ code #285–287, route Search #261, AR snapshot và audio focus/lifecycle; không sửa cache service/engine/CI ngoài scope.
- [ ] Seed sáu locale, guard pass, CMS staging evidence hoặc PENDING_ENV.
- [ ] Reviewer độc lập và PR title/description theo diff thực. Không push/merge khi chưa được giao.

**PR title:** `fix(mob): complete visitor deep link navigation and exhibit resolution`

**Sau PR:** Web–Mobile Helper Parity (E4-04/E6-03); Visitor E2E (E14-03) sau Maestro #273. Không đóng các Issue của thành viên khác chỉ vì code đã merge.
