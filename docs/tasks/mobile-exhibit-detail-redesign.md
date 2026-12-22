# Danh sách công việc — Mobile Exhibit Detail & Media Redesign (TV3)

- **Trạng thái:** Đã triển khai tại checkout ổ D. Native, TV2 và CMS staging chờ nghiệm thu.
- **Branch:** `feat/mob-exhibit-detail-redesign` → `dev`.
- **Baseline khảo sát:** `2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec` (#259), ngày 09/12/2026; GitHub CI 4 job success tại mốc khảo sát.
- **Plan:** [mobile-exhibit-detail-redesign-plan.md](../plans/mobile-exhibit-detail-redesign-plan.md).
- **WBS:** MOB-E5-01/02/03/04 (cải tiến, không tính lại task đã merge), MOB-E10; tích hợp cache MOB-E3-05/06 và E12 cần TV2 review.

## 1. Mục tiêu / phạm vi

Hoàn thiện Detail, ảnh fullscreen, Audio Guide, story/transcript và Content Report theo token Catalogue đã merge, giữ query/route/i18n. Tích hợp cache từng bản thu khi khách chủ động tải, native best effort, không thay room prefetch hoặc core file cache. Không thay Web, backend runtime/API/schema, 3D/AR, global theme, deep-link framework, E14 Maestro, không thêm dependency. Nếu TV2 chưa duyệt cache, để MD-08 `PENDING_TV2`, vẫn bàn giao phần UI độc lập.

## 2. Bảng checkpoint và commit

| ID | Nội dung | Commit đề xuất | Trạng thái |
|---|---|---|---|
| MD-01 | Baseline & inventory | `docs(mob): plan exhibit detail and media redesign` | CI pass / timeout Jest baseline local ghi nhận |
| MD-02 | Heritage Design System | `feat(mob): reuse heritage catalogue surfaces for exhibit details` | PASS |
| MD-03 | Exhibit Detail Layout | `feat(mob): organize exhibit detail into editorial sections` | PASS |
| MD-04 | Media Hero & fallback | `feat(mob): present full exhibit images in a resilient media frame` | PASS |
| MD-05 | Context, CTA & story | `feat(mob): add exhibit context and preserve published storytelling` | PASS |
| MD-06 | Fullscreen Image Viewer | `feat(mob): refine fullscreen exhibit image viewing controls` | PASS Web / PENDING_DEVICE |
| MD-07 | Audio Guide UI | `feat(mob): redesign audio guide controls and playback feedback` | PASS Web |
| MD-08 | Audio Offline Cache (TV2 review) | `feat(mob): tải bản thu về máy và phát offline` (#274) | PASS Jest · PENDING_DEVICE · chờ TV3 review |
| MD-09 | Audio & modal lifecycle | `fix(mob): isolate media sessions across detail focus and identity changes` | PASS local / PENDING_DEVICE |
| MD-10 | Content Report Redesign | `feat(mob): refine content report form and retain published revision context` | PASS local |
| MD-11 | Loading, Error, Offline & cache restore | `fix(mob): preserve cached exhibit detail across query state transitions` | PASS |
| MD-12 | Responsive, Dark Mode, i18n & A11y | `fix(mob): harden detail accessibility and localization across themes` | PASS Web / PENDING_DEVICE |
| MD-13 | Regression & Performance | `test(mob): verify exhibit media lifecycle cache and visitor regressions` | PASS local / PENDING_DEVICE |
| MD-14 | Visual QA & handoff | `docs(mob): record exhibit detail and media verification evidence` | PASS Web / PENDING_DEVICE / PENDING_ENV |

## 3. Checklist thực hiện

Thực hiện RED/GREEN và file map theo Plan §4–5. Chỉ tick khi có evidence; gộp các slice phụ thuộc nếu cần để app luôn chạy được.

### MD-01 — Baseline & inventory

- [ ] Kiểm thử: Fetch origin, kiểm branch/working tree, xác định commit merge #259 và CI; chạy baseline đầy đủ, ghi actual pass/fail/skip. Chụp Detail, Viewer, Report light/dark và audio có/không track nếu môi trường cho phép.
- [x] Triển khai: Đối chiếu key/caller, route, media types và cache API; trao đổi TV2 về cache key/size/eviction, ghi quyết định. Không đụng code ngoài docs.
- [x] Gate: `cd mobile && npm run typecheck && npm run lint && npm test -- --runInBand`; backend `npm run test:seed`.; ghi kết quả và SHA.
- [ ] Đạt AC: Baseline thật và blocker, không claim native. Nếu docs đã commit thì no-op.

### MD-02 — Heritage Design System

- [ ] Kiểm thử: Render title role header, đúng theme light/dark, ScrollView duy nhất, không double padding; assert route giữ Stack header. Test đổi theme không mất modal/audio state.
- [x] Triển khai: Áp dụng shell edges bottom/left/right và maxWidth 600; style section scoped, typography §3.1. Giữ chức năng hiện có (ảnh/audio/report) trong commit này.
- [x] Gate: `npm test -- --runInBand src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/catalogueTheme.test.ts src/features/catalogue/CatalogueSurface.test.tsx`; ghi kết quả và SHA.
- [ ] Đạt AC: Không global theme change, contrast token và controls đạt test.

### MD-03 — Exhibit Detail Layout

- [ ] Kiểm thử: Test cùng cache room có tên localized, title/ảnh/audio/story/transcript/report theo thứ tự; thiếu description/audio không render khối rỗng. Test route params slug hoặc roomSlug, không gọi room detail mới ngoài query.
- [x] Triển khai: Bố trí context → title → media → action → audio → story → report; dùng section có sẵn trước khi tách; bỏ truncate tên/story. Không thêm button chưa hoạt động.
- [x] Gate: `npm test -- --runInBand src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/detail-route.test.tsx`; ghi kết quả và SHA.
- [ ] Đạt AC: Layout theo §3.1, giữ navigation và data contract.

### MD-04 — Media Hero & fallback

- [ ] Kiểm thử: Test image null/blank/404 → placeholder cùng aspectRatio 4/3; URI mới reset lỗi; locale đổi không reset; ảnh contain, không mount modal trước click, onPress đúng ID. Test retry một lần và alt fallback.
- [x] Triển khai: Frame charcoal, Image source URI published + recyclingKey ID/revision/URL; state failure theo identity; khi lỗi không mở modal, retry reset frame mount bằng nonce. Modal chỉ mount khi visible, identity guard và active; nút mở ảnh là một target.
- [x] Gate: `npm test -- --runInBand src/features/catalogue/ExhibitDetailMedia.test.tsx src/features/catalogue/ExhibitDetailView.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Không crop hiện vật, không GLB, giữ chiều cao khi lỗi.

### MD-05 — Context, CTA & story

- [ ] Kiểm thử: Test scene3d true/false, route `/room/[slug]` params slug/exhibitId; context đúng `/catalogue/[slug]`, không room thì không CTA sai. Story và transcript dài nguyên vẹn, VI fallback đúng và alt/media credits optional, legacy DTO parse không fail.
- [x] Triển khai: Dùng room.name localized, link catalogue; CTA 3D độc lập với GLB, chỉ có khi flag và room hợp lệ. Story plain text, transcript riêng, source locale. Credits chỉ khi có dữ liệu published, dùng optional metadata như §3.3 và không tự link URL.
- [x] Gate: `npm test -- --runInBand src/features/catalogue/ExhibitStorySection.test.tsx src/features/catalogue/detail-route.test.tsx src/features/scene3d/publicRoomApi.test.ts` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Không metadata giả, không đổi engine hoặc thêm API.

### MD-06 — Fullscreen Image Viewer

- [ ] Kiểm thử: Test +/− 1→4 clamp, double tap 2.5, pinch→pan, resize clamp, đổi URI khi zoom, locale giữ 200%, close/reopen reset 100%, error/close, reduced motion, accessibility increment/decrement.
- [x] Triển khai: Dùng charcoal root, controls 48dp wrap, % locale, ảnh contain, caption thật. Reset gesture refs khi đóng/đổi URI, clampPan khi layout đổi; tránh stale tap. Focus return/Back/keyboard nếu platform hỗ trợ; native gesture không claim chỉ từ mock.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/ImageViewerModal.test.tsx src/features/catalogue/image-zoom.test.ts src/features/catalogue/ExhibitDetailMedia.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Viewer hoạt động thật trên native mới nghiệm thu pinch; web fallback bằng nút.

### MD-07 — Audio Guide UI

- [ ] Kiểm thử: Test VI+EN/EN-only/VI-only/none; no autoplay, progress 0/unknown không NaN, ±10s, play/pause/replay, retry load không tự phát, locale đổi đúng URI, copy đổi không reload.
- [x] Triển khai: Player paper card; nút play/pause có label thật, ±10s wrap, progress không kéo, duration — khi chưa biết. Hiển thị load error + retry thật (nonce), track radio ≥48dp. Giữ các tests #248 và cleanup.
- [x] Gate: `npm test -- --runInBand src/features/catalogue/AudioGuidePlayer.test.tsx src/features/catalogue/useAudioGuide.test.tsx src/features/catalogue/audioLocale.test.ts` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: UI mới đầy đủ, stream được như trước; không phụ thuộc cache chưa duyệt.

### MD-08 — Audio Offline Cache (TV2 review)

- [ ] Kiểm thử: Test hash key ổn định, khác revision/locale/id/URL, 50 MiB cap, legacy missing, invalid URL, size mismatch, native hit/miss/evicted, web passthrough, offline miss 0 network, explicit click dedup, late resolve sau blur/đổi track, cache fail stream vẫn được. Test URI local dùng đúng Sound và download không autoplay/switch đang phát.
- [ ] Triển khai: Sau TV2 duyệt, giữ optional DTO metadata; implement adapter và source hook theo §3.3, key sha256, chỉ tải bản thu explicit. Nút tải có trạng thái thật, không cancel/progress giả. Nếu TV2 chưa duyệt, bỏ commit này (no-op pending), giữ stream và ghi blocker.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/audioCacheSource.test.ts src/features/catalogue/useAudioSource.test.tsx src/features/catalogue/AudioGuidePlayer.test.tsx src/features/scene3d/publicRoomApi.test.ts src/core/cache src/features/offline/room-prefetch.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Không đổi LRU/Settings/room prefetch. Native offline đã tải mới được claim sau test thật.

**Kết quả (#274, nhánh `feat/mob-offline-audio-cache`)** — TV2 làm theo hợp đồng đã chốt, khác đề xuất ở trên:

- Khóa = mã media của bản thu (`audio.id`, API đã trả sẵn, schema passthrough) thay vì sha256. Mã media
  không đổi nội dung → revision mới, VI/EN là khóa khác; không cần băm. File hợp lệ khi đúng `sizeBytes`.
- Hạn mức: dùng hạn mức loại `audio` của `CACHE_LIMITS` (200 MB, LRU sẵn có) thay vì cap 50 MiB riêng;
  bản thu lớn hơn hạn mức bị từ chối trước khi tải.
- `FileCache` thêm `onProgress`/`signal` (createDownloadResumable) chỉ khi được truyền; GLB/room prefetch giữ
  `downloadAsync`. Settings chỉ thêm báo player kiểm lại sau khi xóa audio, không đổi logic xóa.
- Player: nút tải có tiến độ %/hủy thật/lỗi đã dịch; phát từ `file://` khi có; giữ nguồn trong một phiên
  (tải xong không mở lại bài đang nghe), chỉ chuyển sang file khi đang stream mà mất mạng; offline chưa tải
  thì báo rõ và không gọi mạng; payload thiếu `id`/`sizeBytes` thì giữ stream như cũ.
- Gate: `audioOfflineCache.test.ts`, `AudioGuidePlayer.offline.test.tsx`, `src/core/cache` + toàn bộ Jest
  (635 pass, 2 skip có sẵn) và `test:seed` 17/17. Native hit/miss/evicted, restart offline: **PENDING_DEVICE** (#268).

**Cập nhật sau #300 (phiên phát chung toàn app, nhánh `fix/mob-offline-audio-shared-session`)** — hợp đồng cache
giữ nguyên, đổi nơi giữ nguồn phát:

- Phiên phát sống lâu hơn trang chi tiết nên `GlobalAudioProvider` tự chọn và giữ nguồn (hook `useAudioSource`,
  dùng chung với trình phát đơn lẻ). Trang chỉ giao bản thu qua `claim`; mở lại trang không nạp lại bài đang nghe.
- Khóa phiên có mã media: đổi bản thu thì nạp bản mới, cùng bản thu mà chỉ đổi URL thì không nạp lại.
- Mất mạng khi đang stream mà đã tải: chuyển sang file, nghe tiếp đúng vị trí, kể cả khi nghe qua thanh mini.
  Stream đã báo lỗi trước đó thì giữ vị trí nhưng không tự phát.
- Mất mạng mà chưa tải: trang và thanh mini báo cần mạng, tắt nút Phát và tua; phần đã đệm vẫn phát nốt và tạm
  dừng được.
- Gate: `GlobalAudioProvider.offline.test.tsx`; `AudioGuidePlayer.offline.test.tsx` chạy cả trong và ngoài provider.
  Chuyển stream sang file trên expo-av native: **PENDING_DEVICE** (#268).

**Sửa lỗi Hủy rồi Tải lại ngay (nhánh `fix/mob-audio-cancel-redownload`)** — trước đây lượt tải mới bị gộp vào lượt
vừa hủy chưa dừng hẳn, nên app báo hết dung lượng và không lưu được bản thu. `FileCache.getOrDownload` giờ chờ lượt đã
hủy dừng rồi tải lượt mới; các lời gọi cùng khóa khác vẫn dùng chung một lần tải. Hủy thật trên native:
**PENDING_DEVICE** (#268).

### MD-09 — Audio & modal lifecycle

- [ ] Kiểm thử: Test blur khi play, app background, unmount, same URI khác exhibit, VI→EN→VI pending, stale callback, play/seek reject, fast tap, focus return không autoplay. Assert unload trước detach và một lần cho từng owner; modal đóng khi blur.
- [x] Triển khai: Route useFocusEffect + AppState active; scope session key theo detail/track, retry generation; dispose sound đúng owner, vô hiệu lệnh cũ; không giữ player phát dưới report/3D. Nếu không có cache integration, offline miss không tự load remote, retry khi online.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue/useAudioGuide.test.tsx src/features/catalogue/AudioGuidePlayer.test.tsx src/features/catalogue/detail-route.test.tsx src/features/catalogue/ExhibitDetailMedia.test.tsx`; ghi kết quả và SHA.
- [ ] Đạt AC: Một owner active, không autoplay hoặc stale state; test native blur vẫn pending nếu thiếu thiết bị.

### MD-10 — Content Report Redesign

- [ ] Kiểm thử: Test 4 category enum, trim/2000 max, empty, rapid double submit (1 API), locale đổi pending giữ draft/toast mới nhất, failure giữ message, success back một lần, revision có/không/sai UUID.
- [x] Triển khai: Paper surface, radio rows 48dp, label/input rõ, counter locale nếu cần; keyboard/safe area; submit ref guard đồng bộ trước await, disabled/busy, tránh back/toast stale sau unmount nếu phù hợp contract. Route giữ revision đã xem, không tự fetch.
- [x] Gate: `npm test -- --runInBand src/features/catalogue/ContentReportForm.test.tsx src/features/catalogue/detail-route.test.tsx src/features/catalogue/visitor-routes-i18n.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Payload đúng enum/revision, không duplicate, không tự submit offline.

### MD-11 — Loading, Error, Offline & cache restore

- [ ] Kiểm thử: Test missing route params, restore isPending+idle, paused miss, error miss, stale ready+error, room mismatch, not found thật, retry đúng query. Không lộ raw server error, no audio/modal khi no data.
- [x] Triển khai: Phân nhánh §3.2; dùng scoped feedback cùng surface, not-found heading + đường về Rooms/Catalogue khi hợp lệ; giữ cached ready khi refresh fail. Không thay global query provider.
- [x] Gate: `npm test -- --runInBand src/features/catalogue/detailStatus.test.ts src/features/catalogue/detail-route.test.tsx src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/room-queries.test.tsx` + seed; ghi kết quả và SHA.
- [ ] Đạt AC: Không false empty/not-found khi khôi phục cache, không loop retry.

### MD-12 — Responsive, Dark Mode, i18n & A11y

- [ ] Kiểm thử: Mounted VI→EN→FR→ZH→KO→JA, title, image hint, transcript, audio label, report draft; không refetch query vì locale, không reset zoom, không reload audio cùng URI; contrast ≥4.5/3, touch 48, focus/disabled/busy, no overflow.
- [x] Triển khai: Cho control wrap, không crop title/story, safe area, clear focus states, source locale cho transcript. Guard seed mỗi file mới có literal, không đổi global; test fontScale 2, long text, CJK, dark.
- [ ] Gate: `npm test -- --runInBand src/features/catalogue src/features/home src/core/i18n` + backend seed; ghi kết quả và SHA.
- [ ] Đạt AC: Mọi copy mới đủ 6 locale; device font/reader pending nếu không có thiết bị.

### MD-13 — Regression & Performance

- [ ] Kiểm thử: Test real route mocks Home/Rooms/Catalogue→Detail→Viewer→Report/3D, đúng slug/id, no extra detail query do locale, cache restored, no GLB/audio ở Home/Catalogue, chỉ một Sound owner, 0 tự download cache, ảnh lỗi và 6 locale; test fixture 1 có/không audio, 150 exhibits.
- [x] Triển khai: Chạy full gates; test Expo Web Chromium 320/390/768 light/dark và fixture/native nếu có. Đo baseline/after cùng dữ liệu/máy, request counts, bundle Hermes 4 MiB/platform, scroll/frame/RAM nếu thiết bị. Không claim FPS hoặc native từ Jest.
- [ ] Gate: Mobile typecheck/lint/Jest/perf:bundle; backend typecheck/lint/test:seed; frontend translation regression `npm test -- tests/public-ui-translations.spec.ts`; ghi kết quả và SHA.
- [ ] Đạt AC: Không regression mới; baseline fail ghi rõ, budget và native trace có evidence hoặc pending.

### MD-14 — Visual QA & handoff

- [ ] Kiểm thử: Review diff toàn nhánh, test tất cả AC và review focus. Kiểm live Expo Web/dev API được phép; native pinch/zoom, background, cache offline sau restart, report keyboard, VoiceOver/TalkBack.
- [x] Triển khai: Ghi SHA, lệnh, exit code, pass/fail/skip, screenshot/trace thật. Thiếu TV2/device/CMS → pending đúng. Kiểm Git status/diff, không commit generated artifacts/env/private media, không push.
- [ ] Gate: `git diff origin/dev...HEAD --stat`; `git diff --check`; `git status --short`; các gate cuối; ghi kết quả và SHA.
- [ ] Đạt AC: Tài liệu khớp thực tế, không đánh dấu hoàn tất các blocker; bàn giao người dùng review.

## 4. Ma trận nghiệm thu

| ID | Kịch bản | Kết quả cần đạt | Checkpoint | Evidence |
|---|---|---|---|---|
| AC-01 | Detail published, layout | Context/title/media/audio/story/transcript/report đúng, không dữ liệu giả | MD-02/03/05 | Ảnh Web và render test đã kiểm thứ tự, title, story, audio và Report. |
| AC-02 | Ảnh thật/thiếu/404/đổi identity | Contain 4:3, fallback giữ khung, retry thật, modal không mở sai | MD-04 | Test khung 4:3, ảnh 404, URL/revision thay đổi và retry. |
| AC-03 | Image Viewer | 1–4×, ±0.5, double tap 2.5, pinch/pan, clamp khi resize, close/back/reset | MD-06 | Chromium và test zoom/clamp. Pinch native PENDING_DEVICE. |
| AC-04 | 3D/2D navigation | Đúng slug/id, flag false không CTA 3D; không GLB tại Detail | MD-05 | Test link đúng slug/id, ẩn 3D khi tắt flag, Detail không tải GLB. |
| AC-05 | Audio selection/UI | VI/EN đúng, manual override/reset, no autoplay, progress thật, ±10s/retry | MD-07 | Test VI/EN, play/pause khi buffering, retry và thời lượng chưa biết. |
| AC-06 | Cache contract | Key theo revision/media/track, size hợp lệ, native hit/miss, explicit download, web không giả cache | MD-08 | Jest PASS (#274); native PENDING_DEVICE. |
| AC-07 | Offline audio | File thật còn tồn tại nghe offline, miss báo rõ, không gọi remote khi offline, không auto tải | MD-08/09 | Không tạo Sound remote khi offline. Download/cache native PENDING_TV2 và PENDING_DEVICE. |
| AC-08 | Media lifecycle | Blur/background/unmount unload, stale callback bỏ qua, không play lại tự động, 1 owner | MD-09 | Test blur/background, VI→EN→VI, stale callbacks, unload và nhấn nhanh. |
| AC-09 | Report | 4 enum, max 2000, draft giữ khi đổi locale, 1 submit, optional revision đúng, toast mới nhất | MD-10 | Test 4 loại, 2000 ký tự, gửi một lần và revision tùy chọn hợp lệ. |
| AC-10 | Query state | Restore/loading/paused/error/not-found đúng; stale cached ready giữ, retry đúng query | MD-11 | Test restoration, offline/error, retry và stale cache trên route. |
| AC-11 | 6 locale, theme | UI/alt/transcript/locale fallback, seed guard, no query refetch do locale | MD-12 | Mounted 6 locale với cache, Viewer giữ zoom khi đổi locale. Seed guard pass. |
| AC-12 | A11y & layout | 320–768dp, fontScale 1/1.3/2, touch 48dp, contrast, screen reader, safe area | MD-06/12/14 | Chromium 320/360/390/430/768 px, CTA 48 px và keyboard. Native PENDING_DEVICE. |
| AC-13 | Regression & performance | Home/Catalogue/Detail/Report, no GLB/audio tự tải Home, bundle ≤4 MiB mỗi nền tảng | MD-13 | Fixture 150 hiện vật, Expo Web và full gates ghi bên dưới. |
| AC-14 | Evidence/handoff | Diff sạch, ledger thật, ghi pending TV2/device/CMS; không tự seed/push | MD-14 | Local commit theo task, evidence ledger và điều kiện nghiệm thu riêng. |

## 5. Ma trận QA

| Môi trường | Kiểm tra | Evidence cần lưu | Trạng thái |
|---|---|---|---|
| Expo Web Chromium | 320/360/390/430/768 px, light/dark, keyboard, 6 locale, missing/404, audio controls, report | Screenshot baseline/after, request trace, fixture tách dữ liệu thật | PASS |
| Android emulator | 360/430dp, pinch/pan/rotate màn, back, audio focus/blur/background, report keyboard | Build, OS, video/log | PENDING_DEVICE |
| Android/iOS thật | Audio native stream/download/offline restart, clear cache/LRU, VoiceOver/TalkBack, font scale 2, RAM/scroll | Thiết bị, OS, dataset, trace, video | PENDING_DEVICE |
| TV2 review | Key/version/size, LRU, không cancel giả, không đổi core/cache Settings, offline miss | Review link/ghi chú và SHA | PENDING_TV2 |
| CMS dev/staging được phép | 6 locale key mới, admin override, metadata audio/ảnh published | Response đã lược dữ liệu nhạy cảm, seed evidence | PENDING_ENV |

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

## 7. Evidence ledger

| Checkpoint | SHA thực / no-op | Lệnh và kết quả | Evidence / blocker | Trạng thái |
|---|---|---|---|---|
| MD-01 | `450a078` | Typecheck và lint Mobile pass, seed 16/16. Jest baseline mặc định 580 pass, 2 skip, 1 timeout. | [CI dev 4/4](https://github.com/ailabs26/ailabs-museum/actions/runs/48314392281). Baseline `2d9bd2e`, checkout ổ D. | CI pass / timeout Jest baseline local ghi nhận |
| MD-02 | `a297762` | 4 suite, 10 test tập trung pass. | CatalogueSurface và title serif. Safe area dành chỗ cho header gốc. | PASS |
| MD-03 | `28f698e` | 2 suite, 8 test pass. | Dùng lại room cache với cả slug và roomSlug, audio trước story. | PASS |
| MD-04 | `ea0947c` | 2 suite, 8 test pass, seed 16/16. | 4:3 contain, fallbacks, retry và identity. Viewer chỉ mount khi mở. | PASS |
| MD-05 | `2f76fce` | 4 suite, 16 test pass. Seed và typecheck pass. | Catalogue/3D dùng đúng params. Story, transcript và credits published. | PASS |
| MD-06 | `24d19f3` | 2 suite, 11 test pass. Zoom nút/keyboard kiểm trên Web. | Clamp khi resize và reset theo ảnh. Pinch/rotate native chờ thiết bị. | PASS Web / PENDING_DEVICE |
| MD-07 | `9591068` | 3 suite, 19 test pass. Play/pause thật trên Web. | Paper player, VI/EN, retry không autoplay, dấu — khi chưa biết thời lượng. | PASS Web |
| MD-08 | No-op | Chưa triển khai download/cache audio. | PENDING_TV2. Stream giữ như hiện hành. Không đổi file cache/room prefetch. | PENDING_TV2 |
| MD-09 | `5b50f29`, `09fc4ed` | Tests owner/cleanup, background, offline, lệnh chồng nhau và play/pause khi buffering. | Review độc lập phát hiện nút Phát khi track đang đệm, đã sửa và thêm hồi quy. | PASS local / PENDING_DEVICE |
| MD-10 | `018a6ec` | 2 suite, 16 test pass. Expo Web kiểm revision qua route. | Form giữ draft/locale, chặn double submit và không gửi request thật trong QA. | PASS local |
| MD-11 | `4381be8` | DetailStatus, Detail Route, View và room-query pass. | Khôi phục cache không báo rỗng. Cache phù hợp thắng lỗi refresh. | PASS |
| MD-12 | `fe9992f` | 3 suite, 18 test pass. Chromium 6 locale, 320–768 px cả light/dark. | Viewer Escape và trả focus. Tiến độ audio có nhãn. Font 2× và screen reader native chờ máy. | PASS Web / PENDING_DEVICE |
| MD-13 | `1117e56` | Fixture 150 hiện vật pass. Kết quả full gates bên dưới. | Không query lại phòng khi đổi ID hiện vật trong cùng room. Không đo FPS từ Jest. | PASS local / PENDING_DEVICE |
| MD-14 | Commit tài liệu nghiệm thu | QA dữ liệu thật, fixture và review độc lập. | Không có Android kết nối qua ADB. CMS staging chưa seed. Dev không đổi sau fetch. | PASS Web / PENDING_DEVICE / PENDING_ENV |

### Kết quả Expo Web

- Chromium dùng dữ liệu API thật ở 390×844 light và dark. Cùng hiện vật Kính viễn vọng không gian James Webb, một lượt đo từ điều hướng đến Detail ghi baseline 4.684 ms light và 2.613 ms dark, bản mới 2.782 ms light và 2.374 ms dark. Mỗi lượt gọi một request chi tiết phòng. Đây là số đo từng lượt trên máy dev.
- Đã kiểm ảnh thật tải xong, zoom 150%, Enter mở Viewer, Escape đóng và trả focus, Report nhận revision rồi Back. Phát và tạm dừng audio hoạt động trên Chromium 320 px. Luồng thật Home → Phòng → Catalogue → Detail không tải GLB hoặc audio trước Detail.
- Fixture tách khỏi ảnh dữ liệu thật. Đã kiểm UI 6 locale với 320/360/390/430/768 px, light/dark, ảnh thiếu hoặc 404, loading, error, hiện vật không tồn tại. Cached offline/restoration được kiểm bằng Jest. Chưa có thiết bị để đo pinch/pan, font hệ thống 2×, TalkBack/VoiceOver hoặc RAM/FPS.
- Ảnh mới nằm tại `%TEMP%/aura-mobile-detail-qa-2d9bd2e`. Báo cáo thử giao diện dùng nội dung mẫu. Không gửi báo cáo vào hệ thống thật.

### Kết quả quality gates nhánh

| Kiểm tra tại `09fc4ed` | Kết quả |
|---|---|
| Mobile typecheck và lint | Exit 0, không warning |
| Mobile Jest toàn bộ, `--runInBand --testTimeout=20000` | 611 pass, 2 skip, 0 fail. Dùng timeout 20 giây sau timeout baseline ở test đổi 6 locale. |
| Backend typecheck, lint, Nest build và seed | Exit 0. Seed 16/16. Build vào thư mục tạm. |
| Front-end `tests/public-ui-translations.spec.ts` | 22/22 pass |
| Mobile `npm run perf:bundle` trên Windows | Exit 1 với lỗi `spawnSync npx ENOENT`. |
| Expo export Hermes có source map | Exit 0. Android 3.734.496 byte, iOS 3.735.908 byte, dưới 4.194.304 byte mỗi nền tảng. |

## 8. Bàn giao / Definition of Done

Ảnh baseline API thật lưu tại `%TEMP%/aura-mobile-detail-baseline-2d9bd2e`. Đã chụp Detail có và không có thuyết minh, Report light/dark tại 390×844. Detail có media phát sinh một GET phòng và một request audio để nạp track, trước khi bấm Phát. Chưa chụp được modal của baseline qua selector trình duyệt.

- [ ] Baseline và nhánh xác minh sau fetch; diff scoped, không regression mới.
- [ ] AC-01–14 có kết quả thật hoặc blocker được ghi rõ, không tick nghiệm thu native nếu chưa có thiết bị.
- [ ] TV2 duyệt tích hợp cache audio. Mục MD-08 đang PENDING_TV2, player giữ nguồn stream.
- [x] Seed đủ 6 locale và guard bảo toàn Admin override. CMS staging PENDING_ENV.
- [x] Ghi kết quả Jest, seed, bundle, browser và điều kiện chờ thiết bị.
- [x] Commit riêng theo task, ghi no-op cho MD-08 và commit review riêng.
- [x] Ghi title và mô tả bàn giao theo diff local.

### Nội dung bàn giao cho PR

`feat(mob): redesign exhibit detail and media experience with heritage editorial layout`

Detail dùng giao diện Catalogue, ảnh 4:3, Viewer phóng to, player thuyết minh và báo cáo gắn revision hiện hành. Trạng thái loading và offline dùng cache phòng hiện có. Nhánh đã có review độc lập và regression cho audio buffering.

Audio download còn chờ TV2, Native chờ thiết bị và CMS staging chờ seed bằng quyền phù hợp. Copy mới có 6 locale trong seed. Giữ nhánh tại checkout local để duyệt.
