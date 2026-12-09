# Danh sách công việc — Mobile Exhibit Detail & Media Redesign (TV3)

- **Trạng thái:** Đang triển khai tại checkout ổ D.
- **Branch:** `feat/mob-exhibit-detail-redesign` → `dev`.
- **Baseline khảo sát:** `2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec` (#259), ngày 09/12/2026; GitHub CI 4 job success tại mốc khảo sát.
- **Plan:** [mobile-exhibit-detail-redesign-plan.md](../plans/mobile-exhibit-detail-redesign-plan.md).
- **WBS:** MOB-E5-01/02/03/04 (cải tiến, không tính lại task đã merge), MOB-E10; tích hợp cache MOB-E3-05/06 và E12 cần TV2 review.

## 1. Mục tiêu / phạm vi

Hoàn thiện Detail, ảnh fullscreen, Audio Guide, story/transcript và Content Report theo token Catalogue đã merge, giữ query/route/i18n. Tích hợp cache từng bản thu khi khách chủ động tải, native best effort, không thay room prefetch hoặc core file cache. Không thay Web, backend runtime/API/schema, 3D/AR, global theme, deep-link framework, E14 Maestro, không thêm dependency. Nếu TV2 chưa duyệt cache, để MD-08 `PENDING_TV2`, vẫn bàn giao phần UI độc lập.

## 2. Bảng checkpoint và commit

| ID | Nội dung | Commit đề xuất | Trạng thái |
|---|---|---|---|
| MD-01 | Baseline & inventory | `docs(mob): plan exhibit detail and media redesign` | TODO |
| MD-02 | Heritage Design System | `feat(mob): reuse heritage catalogue surfaces for exhibit details` | TODO |
| MD-03 | Exhibit Detail Layout | `feat(mob): organize exhibit detail into editorial sections` | TODO |
| MD-04 | Media Hero & fallback | `feat(mob): present full exhibit images in a resilient media frame` | TODO |
| MD-05 | Context, CTA & story | `feat(mob): add exhibit context and preserve published storytelling` | TODO |
| MD-06 | Fullscreen Image Viewer | `feat(mob): refine fullscreen exhibit image viewing controls` | TODO |
| MD-07 | Audio Guide UI | `feat(mob): redesign audio guide controls and playback feedback` | TODO |
| MD-08 | Audio Offline Cache (TV2 review) | Chờ TV2 duyệt | PENDING_TV2 |
| MD-09 | Audio & modal lifecycle | `fix(mob): isolate media sessions across detail focus and identity changes` | TODO |
| MD-10 | Content Report Redesign | `feat(mob): refine content report form and retain published revision context` | TODO |
| MD-11 | Loading, Error, Offline & cache restore | `fix(mob): preserve cached exhibit detail across query state transitions` | TODO |
| MD-12 | Responsive, Dark Mode, i18n & A11y | `fix(mob): harden detail accessibility and localization across themes` | TODO |
| MD-13 | Regression & Performance | `test(mob): verify exhibit media lifecycle cache and visitor regressions` | TODO |
| MD-14 | Visual QA & handoff | `docs(mob): record exhibit detail and media verification evidence` | TODO |

## 3. Checklist thực hiện

Thực hiện RED/GREEN và file map theo Plan §4–5. Chỉ tick khi có evidence; gộp các slice phụ thuộc nếu cần để app luôn chạy được.

### MD-01 — Baseline & inventory

- [ ] Kiểm thử: Fetch origin, kiểm branch/working tree, xác định commit merge #259 và CI; chạy baseline đầy đủ, ghi actual pass/fail/skip. Chụp Detail, Viewer, Report light/dark và audio có/không track nếu môi trường cho phép.
- [ ] Triển khai: Đối chiếu key/caller, route, media types và cache API; trao đổi TV2 về cache key/size/eviction, ghi quyết định. Không đụng code ngoài docs.
- [ ] Gate: `cd mobile && npm run typecheck && npm run lint && npm test -- --runInBand`; backend `npm run test:seed`.; ghi kết quả và SHA.
- [ ] Đạt AC: Baseline thật và blocker, không claim native. Nếu docs đã commit thì no-op.

### MD-02 — Heritage Design System

- [ ] Kiểm thử: Render title role header, đúng theme light/dark, ScrollView duy nhất, không double padding; assert route giữ Stack header. Test đổi theme không mất modal/audio state.
- [ ] Triển khai: Áp dụng shell edges bottom/left/right và maxWidth 600; style section scoped, typography §3.1. Giữ chức năng hiện có (ảnh/audio/report) trong commit này.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/catalogueTheme.test.ts src/features/catalogue/CatalogueSurface.test.tsx`; ghi kết quả và SHA.
- [ ] Đạt AC: Không global theme change, contrast token và controls đạt test.

### MD-03 — Exhibit Detail Layout

- [ ] Kiểm thử: Test cùng cache room có tên localized, title/ảnh/audio/story/transcript/report theo thứ tự; thiếu description/audio không render khối rỗng. Test route params slug hoặc roomSlug, không gọi room detail mới ngoài query.
- [ ] Triển khai: Bố trí context → title → media → action → audio → story → report; dùng section có sẵn trước khi tách; bỏ truncate tên/story. Không thêm button chưa hoạt động.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/detail-route.test.tsx`; ghi kết quả và SHA.
- [ ] Đạt AC: Layout theo §3.1, giữ navigation và data contract.

### MD-04 — Media Hero & fallback

- [ ] Kiểm thử: Test image null/blank/404 → placeholder cùng aspectRatio 4/3; URI mới reset lỗi; locale đổi không reset; ảnh contain, không mount modal trước click, onPress đúng ID. Test retry một lần và alt fallback.
- [ ] Triển khai: Frame charcoal, Image source URI published + recyclingKey ID/revision/URL; state failure theo identity; khi lỗi không mở modal, retry reset frame mount bằng nonce. Modal chỉ mount khi visible, identity guard và active; nút mở ảnh là một target.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/ExhibitDetailMedia.test.tsx src/features/catalogue/ExhibitDetailView.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Không crop hiện vật, không GLB, giữ chiều cao khi lỗi.

### MD-05 — Context, CTA & story

- [ ] Kiểm thử: Test scene3d true/false, route `/room/[slug]` params slug/exhibitId; context đúng `/catalogue/[slug]`, không room thì không CTA sai. Story và transcript dài nguyên vẹn, VI fallback đúng và alt/media credits optional, legacy DTO parse không fail.
- [ ] Triển khai: Dùng room.name localized, link catalogue; CTA 3D độc lập với GLB, chỉ có khi flag và room hợp lệ. Story plain text, transcript riêng, source locale. Credits chỉ khi có dữ liệu published, dùng optional metadata như §3.3 và không tự link URL.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/ExhibitStorySection.test.tsx src/features/catalogue/detail-route.test.tsx src/features/scene3d/publicRoomApi.test.ts` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Không metadata giả, không đổi engine hoặc thêm API.

### MD-06 — Fullscreen Image Viewer

- [ ] Kiểm thử: Test +/− 1→4 clamp, double tap 2.5, pinch→pan, resize clamp, đổi URI khi zoom, locale giữ 200%, close/reopen reset 100%, error/close, reduced motion, accessibility increment/decrement.
- [ ] Triển khai: Dùng charcoal root, controls 48dp wrap, % locale, ảnh contain, caption thật. Reset gesture refs khi đóng/đổi URI, clampPan khi layout đổi; tránh stale tap. Focus return/Back/keyboard nếu platform hỗ trợ; native gesture không claim chỉ từ mock.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/ImageViewerModal.test.tsx src/features/catalogue/image-zoom.test.ts src/features/catalogue/ExhibitDetailMedia.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Viewer hoạt động thật trên native mới nghiệm thu pinch; web fallback bằng nút.

### MD-07 — Audio Guide UI

- [ ] Kiểm thử: Test VI+EN/EN-only/VI-only/none; no autoplay, progress 0/unknown không NaN, ±10s, play/pause/replay, retry load không tự phát, locale đổi đúng URI, copy đổi không reload.
- [ ] Triển khai: Player paper card; nút play/pause có label thật, ±10s wrap, progress không kéo, duration — khi chưa biết. Hiển thị load error + retry thật (nonce), track radio ≥48dp. Giữ các tests #248 và cleanup.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/AudioGuidePlayer.test.tsx src/features/catalogue/useAudioGuide.test.tsx src/features/catalogue/audioLocale.test.ts` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: UI mới đầy đủ, stream được như trước; không phụ thuộc cache chưa duyệt.

### MD-08 — Audio Offline Cache (TV2 review)

- [ ] Kiểm thử: Test hash key ổn định, khác revision/locale/id/URL, 50 MiB cap, legacy missing, invalid URL, size mismatch, native hit/miss/evicted, web passthrough, offline miss 0 network, explicit click dedup, late resolve sau blur/đổi track, cache fail stream vẫn được. Test URI local dùng đúng Sound và download không autoplay/switch đang phát.
- [ ] Triển khai: Sau TV2 duyệt, giữ optional DTO metadata; implement adapter và source hook theo §3.3, key sha256, chỉ tải bản thu explicit. Nút tải có trạng thái thật, không cancel/progress giả. Nếu TV2 chưa duyệt, bỏ commit này (no-op pending), giữ stream và ghi blocker.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/audioCacheSource.test.ts src/features/catalogue/useAudioSource.test.tsx src/features/catalogue/AudioGuidePlayer.test.tsx src/features/scene3d/publicRoomApi.test.ts src/core/cache src/features/offline/room-prefetch.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Không đổi LRU/Settings/room prefetch. Native offline đã tải mới được claim sau test thật.

### MD-09 — Audio & modal lifecycle

- [ ] Kiểm thử: Test blur khi play, app background, unmount, same URI khác exhibit, VI→EN→VI pending, stale callback, play/seek reject, fast tap, focus return không autoplay. Assert unload trước detach và một lần cho từng owner; modal đóng khi blur.
- [ ] Triển khai: Route useFocusEffect + AppState active; scope session key theo detail/track, retry generation; dispose sound đúng owner, vô hiệu lệnh cũ; không giữ player phát dưới report/3D. Nếu không có cache integration, offline miss không tự load remote, retry khi online.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/useAudioGuide.test.tsx src/features/catalogue/AudioGuidePlayer.test.tsx src/features/catalogue/detail-route.test.tsx src/features/catalogue/ExhibitDetailMedia.test.tsx`; ghi kết quả và SHA.
- [ ] Đạt AC: Một owner active, không autoplay hoặc stale state; test native blur vẫn pending nếu thiếu thiết bị.

### MD-10 — Content Report Redesign

- [ ] Kiểm thử: Test 4 category enum, trim/2000 max, empty, rapid double submit (1 API), locale đổi pending giữ draft/toast mới nhất, failure giữ message, success back một lần, revision có/không/sai UUID.
- [ ] Triển khai: Paper surface, radio rows 48dp, label/input rõ, counter locale nếu cần; keyboard/safe area; submit ref guard đồng bộ trước await, disabled/busy, tránh back/toast stale sau unmount nếu phù hợp contract. Route giữ revision đã xem, không tự fetch.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/ContentReportForm.test.tsx src/features/catalogue/detail-route.test.tsx src/features/catalogue/visitor-routes-i18n.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Payload đúng enum/revision, không duplicate, không tự submit offline.

### MD-11 — Loading, Error, Offline & cache restore

- [ ] Kiểm thử: Test missing route params, restore isPending+idle, paused miss, error miss, stale ready+error, room mismatch, not found thật, retry đúng query. Không lộ raw server error, no audio/modal khi no data.
- [ ] Triển khai: Phân nhánh §3.2; dùng scoped feedback cùng surface, not-found heading + đường về Rooms/Catalogue khi hợp lệ; giữ cached ready khi refresh fail. Không thay global query provider.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/detailStatus.test.ts src/features/catalogue/detail-route.test.tsx src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/room-queries.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Không false empty/not-found khi khôi phục cache, không loop retry.

### MD-12 — Responsive, Dark Mode, i18n & A11y

- [ ] Kiểm thử: Mounted VI→EN→FR→ZH→KO→JA, title, image hint, transcript, audio label, report draft; không refetch query vì locale, không reset zoom, không reload audio cùng URI; contrast ≥4.5/3, touch 48, focus/disabled/busy, no overflow.
- [ ] Triển khai: Cho control wrap, không crop title/story, safe area, clear focus states, source locale cho transcript. Guard seed mỗi file mới có literal, không đổi global; test fontScale 2, long text, CJK, dark.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue src/features/home src/core/i18n` + backend seed; ghi kết quả và SHA.
- [ ] Đạt AC: Mọi copy mới đủ 6 locale; device font/reader pending nếu không có thiết bị.

### MD-13 — Regression & Performance

- [ ] Kiểm thử: Test real route mocks Home/Rooms/Catalogue→Detail→Viewer→Report/3D, đúng slug/id, no extra detail query do locale, cache restored, no GLB/audio ở Home/Catalogue, chỉ một Sound owner, 0 tự download cache, ảnh lỗi và 6 locale; test fixture 1 có/không audio, 150 exhibits.
- [ ] Triển khai: Chạy full gates; test Expo Web Chromium 320/390/768 light/dark và fixture/native nếu có. Đo baseline/after cùng dữ liệu/máy, request counts, bundle Hermes 4 MiB/platform, scroll/frame/RAM nếu thiết bị. Không claim FPS hoặc native từ Jest.
- [ ] Gate: Mobile typecheck/lint/Jest/perf:bundle; backend typecheck/lint/test:seed; frontend translation regression `npm test -- tests/public-ui-translations.spec.ts`; ghi kết quả và SHA.
- [ ] Đạt AC: Không regression mới; baseline fail ghi rõ, budget và native trace có evidence hoặc pending.

### MD-14 — Visual QA & handoff

- [ ] Kiểm thử: Review diff toàn nhánh, test tất cả AC và review focus. Kiểm live Expo Web/dev API được phép; native pinch/zoom, background, cache offline sau restart, report keyboard, VoiceOver/TalkBack.
- [ ] Triển khai: Ghi SHA, lệnh, exit code, pass/fail/skip, screenshot/trace thật. Thiếu TV2/device/CMS → pending đúng. Kiểm Git status/diff, không commit generated artifacts/env/private media, không push.
- [ ] Gate: `git diff origin/dev...HEAD --stat`; `git diff --check`; `git status --short`; các gate cuối; ghi kết quả và SHA.
- [ ] Đạt AC: Tài liệu khớp thực tế, không đánh dấu hoàn tất các blocker; bàn giao người dùng review.

## 4. Ma trận nghiệm thu

| ID | Kịch bản | Kết quả cần đạt | Checkpoint | Evidence |
|---|---|---|---|---|
| AC-01 | Detail published, layout | Context/title/media/audio/story/transcript/report đúng, không dữ liệu giả | MD-02/03/05 | TODO |
| AC-02 | Ảnh thật/thiếu/404/đổi identity | Contain 4:3, fallback giữ khung, retry thật, modal không mở sai | MD-04 | TODO |
| AC-03 | Image Viewer | 1–4×, ±0.5, double tap 2.5, pinch/pan, clamp khi resize, close/back/reset | MD-06 | TODO; native pending |
| AC-04 | 3D/2D navigation | Đúng slug/id, flag false không CTA 3D; không GLB tại Detail | MD-05 | TODO |
| AC-05 | Audio selection/UI | VI/EN đúng, manual override/reset, no autoplay, progress thật, ±10s/retry | MD-07 | TODO |
| AC-06 | Cache contract | Key theo revision/media/track, size hợp lệ, native hit/miss, explicit download, web không giả cache | MD-08 | TODO / TV2 review |
| AC-07 | Offline audio | File thật còn tồn tại nghe offline, miss báo rõ, không gọi remote khi offline, không auto tải | MD-08/09 | TODO / TV2 và device |
| AC-08 | Media lifecycle | Blur/background/unmount unload, stale callback bỏ qua, không play lại tự động, 1 owner | MD-09 | TODO |
| AC-09 | Report | 4 enum, max 2000, draft giữ khi đổi locale, 1 submit, optional revision đúng, toast mới nhất | MD-10 | TODO |
| AC-10 | Query state | Restore/loading/paused/error/not-found đúng; stale cached ready giữ, retry đúng query | MD-11 | TODO |
| AC-11 | 6 locale, theme | UI/alt/transcript/locale fallback, seed guard, no query refetch do locale | MD-12 | TODO |
| AC-12 | A11y & layout | 320–768dp, fontScale 1/1.3/2, touch 48dp, contrast, screen reader, safe area | MD-06/12/14 | TODO / device |
| AC-13 | Regression & performance | Home/Catalogue/Detail/Report, no GLB/audio tự tải Home, bundle ≤4 MiB mỗi nền tảng | MD-13 | TODO |
| AC-14 | Evidence/handoff | Diff sạch, ledger thật, ghi pending TV2/device/CMS; không tự seed/push | MD-14 | TODO |

## 5. Ma trận QA

| Môi trường | Kiểm tra | Evidence cần lưu | Trạng thái |
|---|---|---|---|
| Expo Web Chromium | 320/360/390/430/768 px, light/dark, keyboard, 6 locale, missing/404, audio controls, report | Screenshot baseline/after, request trace, fixture tách dữ liệu thật | TODO |
| Android emulator | 360/430dp, pinch/pan/rotate màn, back, audio focus/blur/background, report keyboard | Build, OS, video/log | TODO |
| Android/iOS thật | Audio native stream/download/offline restart, clear cache/LRU, VoiceOver/TalkBack, font scale 2, RAM/scroll | Thiết bị, OS, dataset, trace, video | TODO |
| TV2 review | Key/version/size, LRU, không cancel giả, không đổi core/cache Settings, offline miss | Review link/ghi chú và SHA | TODO |
| CMS dev/staging được phép | 6 locale key mới, admin override, metadata audio/ảnh published | Response đã lược dữ liệu nhạy cảm, seed evidence | TODO |

## 6. Quality gates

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
git diff origin/dev...HEAD --stat
git diff --check
git status --short
```

Ghi môi trường, lệnh thật, exit code, pass/fail/skip. Baseline cũ #259 không thay cho kết quả mới. Nếu perf script lỗi Windows, ghi failure và đo export Hermes riêng theo Plan. Không dùng ảnh mock, fixture, Jest hoặc Expo Web để tuyên bố native/AR đã pass. Không commit output hoặc env. Không chạy seed DB ngoài môi trường được phép.

## 7. Evidence ledger (chưa thực hiện)

| Checkpoint | SHA thực / no-op | Lệnh và kết quả | Evidence / blocker | Trạng thái |
|---|---|---|---|---|
| MD-01 | Commit tài liệu baseline | Typecheck, lint và seed 16/16 pass. Full Jest local có timeout ở test đổi 6 locale khi chạy cùng baseline gates. | [CI dev 4/4](https://github.com/ailabs26/ailabs-museum/actions/runs/48314392281). Sau fetch, baseline `2d9bd2e` tại ổ D. | Baseline ghi nhận |
| MD-02 | — | — | — | TODO |
| MD-03 | — | — | — | TODO |
| MD-04 | — | — | — | TODO |
| MD-05 | — | — | — | TODO |
| MD-06 | — | — | — | TODO |
| MD-07 | — | — | — | TODO |
| MD-08 | No-op | Chưa nghiệm thu download/cache audio | Chờ TV2 duyệt key, giới hạn dung lượng và eviction. UI tiếp tục stream và báo offline khi không có mạng. | PENDING_TV2 |
| MD-09 | — | — | — | TODO |
| MD-10 | — | — | — | TODO |
| MD-11 | — | — | — | TODO |
| MD-12 | — | — | — | TODO |
| MD-13 | — | — | — | TODO |
| MD-14 | — | — | — | TODO |

## 8. Bàn giao / Definition of Done

Ảnh baseline API thật lưu tại `%TEMP%/aura-mobile-detail-baseline-2d9bd2e`. Đã chụp Detail có và không có thuyết minh, Report light/dark tại 390×844. Detail có media phát sinh một GET phòng và một request audio để nạp track, trước khi bấm Phát. Chưa chụp được modal của baseline qua selector trình duyệt.

- [ ] Baseline và nhánh xác minh sau fetch; diff scoped, không regression mới.
- [ ] AC-01–14 có kết quả thật hoặc blocker được ghi rõ, không tick nghiệm thu native nếu chưa có thiết bị.
- [ ] Review TV2 cho MD-08; nếu chưa duyệt, ghi PENDING_TV2 và giữ stream; không tự sửa cache infrastructure.
- [ ] Seed đủ 6 locale và bảo toàn Admin override; staging chưa chạy ghi PENDING_ENV.
- [ ] Kết quả Jest, seed, bundle, browser QA, device QA tách riêng; không claim E14-03.
- [ ] Commit theo slice, ghi lý do gộp/no-op; source, plan và task nhất quán.
- [ ] Bàn giao title `feat(mob): redesign exhibit detail and media experience with heritage editorial layout` và mô tả PR dựa trên diff thật; không tự tạo PR/push/merge.

**Quyết định cần reviewer xác nhận:** Media contain 4:3 và player static; audio cache explicit per-track, cap 50 MiB đề xuất, không cancel download giả; report truyền revision tùy chọn đã có trong API; ưu tiên giữ scope TV3. Native, TV2 và CMS không được đánh dấu pass chỉ từ tài liệu này. Các bước sau: Deep Link, Helper Parity, Visitor E2E. Web on-demand viewer hoãn.
