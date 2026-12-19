# Kế hoạch triển khai — Hoàn thiện đa ngôn ngữ Mobile Visitor

> **Dành cho agent triển khai:** BẮT BUỘC dùng `superpowers:subagent-driven-development` (nếu có subagent) hoặc `superpowers:executing-plans`; áp dụng `superpowers:test-driven-development` cho thay đổi hành vi và `superpowers:verification-before-completion` trước khi commit. Thực hiện từng checkpoint, đánh dấu `- [ ]` bằng bằng chứng thật. Không tự push hoặc mở PR.

**Mục tiêu (Goal):** Hoàn thiện MOB-E10-01/02/03 và phần locale của MOB-E5-02, thuộc TV3. Khách đổi ngôn ngữ trong Settings thì luồng Phòng → Catalogue → Chi tiết → Audio/Image Viewer/Report và Guided Tour Bar hiển thị đúng UI và nội dung có bản dịch, không restart app, không mất trạng thái đang sử dụng.

**Kiến trúc (Architecture):** Giữ `I18nProvider`, `useI18n`, `useT`, `fetchUiStrings`, React Query và locale-storage hiện có. Dịch UI qua CMS `/public/translations?locale=`, dùng cache theo locale và chữ VI dự phòng; bổ sung helper thuần chọn nội dung từ DTO đã xuất bản. Không thêm i18next hay tạo store thứ hai. Audio tự chọn track theo app locale, vẫn cho chọn thủ công track thực sự tồn tại; UI locale và audio locale là hai khái niệm khác nhau.

**Công nghệ (Tech Stack):** Expo SDK 52, React Native, TypeScript, Expo Router, TanStack Query, Zod, expo-av, expo-image, Jest/RNTL, NestJS translation seed hiện có.

**Đặc tả (Spec):** [Task Breakdown](../plans/261118-mobile-expo-visitor-app/task-breakdown.md) E10-01/02/03, E5-02; [Remaining Tasks](../plans/261202-mobile-remaining-tasks/plan.md); [Task đi kèm](../tasks/mobile-visitor-i18n.md). Thiết kế chi tiết ở mục 2 bên dưới, không tạo file spec thứ ba.

**Nhánh:** `feat/mob-visitor-i18n-completion` → `dev` (một PR). **Mốc đã đọc ngày 03/12/2026:** `2b86f8e7533c28f9c39e78e6054c40b44fadf390` (merge #241). [PR #238](https://github.com/ailabs26/ailabs-museum/pull/238) là nền tảng i18n, [#232](https://github.com/ailabs26/ailabs-museum/pull/232) là Catalogue/Detail/Audio/Report, [#237](https://github.com/ailabs26/ailabs-museum/pull/237) là Image Viewer. [CI Mobile trên mốc gốc](https://github.com/ailabs26/ailabs-museum/actions/runs/46832615354/job/143293171859) báo success theo lần kiểm tra trước; không thay thế việc chạy test feature. Trước khi làm phải fetch và ghi SHA thực tế.

**Trạng thái:** Code đã triển khai và commit cục bộ trên `feat/mob-visitor-i18n-completion`; chưa push/PR/merge. Fetch cuối xác nhận `origin/dev` vẫn là `2b86f8e7533c28f9c39e78e6054c40b44fadf390` và là ancestor của nhánh. MI-13 ghi kết quả và giới hạn.

**Evidence cuối (03/12/2026):** Mobile typecheck/lint pass; Jest **85 suites, 463 tests pass, 1 suite/2 tests skipped**. Backend typecheck/lint pass; `npm run test:seed` **15/16**, lỗi còn lại `ui.guided2d.progress` đã có ở baseline 14/15; mobile visitor coverage trong cùng suite pass. Frontend translation Playwright pass **22/22**. Android/iOS bundle đều **3.53/4.00 MB** khi chạy Expo export trực tiếp vì `perf:bundle` gọi `npx` lỗi `ENOENT` trên Windows. Device `PENDING_DEVICE`, API/CMS deployment `PENDING_ENV`; không seed DB.

## 1. Hiện trạng đã đối chiếu

| Thành phần trên dev | Khoảng trống |
|---|---|
| `mobile/src/core/i18n/I18nProvider.tsx` | Có 6 locale, lưu lựa chọn, query key theo locale; thiếu CMS/cache thì `t()` trả fallback VI. Không cần viết lại provider. |
| `translations-api.ts`, `locales.ts`, `format.ts` | Đã có loader, interpolation, `formatNumber`, `formatPercent`, `formatDate`, `toBcp47`, `isRtlLocale`; cần tích hợp/test, không thêm thư viện. |
| `mobile/app/(tabs)/_layout.tsx` | Tab đã gọi `t('ui.mobile.tabs.*', ...)`; seed hiện chưa thấy các namespace này. Stack title trong `app/_layout.tsx` vẫn hardcode. |
| `app/(tabs)/rooms.tsx`, `app/catalogue/[slug].tsx`, `app/exhibit/[exhibitId].tsx` | Loading/error/empty/offline và nội dung phòng/hiện vật chưa bám locale. |
| `publicRoomApi.ts`, `museumTypes.ts` | Room summary schema không giữ `i18n`; exhibit i18n chỉ giữ name/description; hotspot i18n chưa được parse. Web schema đã có room i18n, exhibit transcript i18n, hotspot i18n. PR này chỉ bổ sung room/exhibit copy cần cho 2D, không sửa hotspot engine. |
| `exhibit-detail.ts` | `resolveAltText(image)` ưu tiên localizedAltText rồi VI/EN, chưa nhận app locale. `useExhibit` dùng room cache chung. |
| `AudioGuidePlayer.tsx`, `useAudioGuide.ts` | Track VI/EN được chọn nội bộ từ track đầu, chưa theo app locale; callback audio cũ cần chặn khi đổi track nhanh. |
| `ImageViewerModal.tsx`, `ContentReportForm.tsx` | Nhãn, hint, accessibility action, toast hardcode; report enum là contract API, không dịch value. |
| `GuidedTourBar.tsx`, `guidedTourMessages.ts` | Đã có 6 fallback ngôn ngữ; chỉ cần kiểm progress/copy/locale, không đụng reducer hay camera. |
| `back-end/src/database/seeds/public-ui-strings.ts` | Kho UI chung, 6 ngôn ngữ; seed chỉ điền thiếu, giữ bản Admin. Spec hiện quét web, chưa bao phủ mobile. |

## 2. Đặc tả và lựa chọn kỹ thuật

### 2.1 Phương án

- **Chọn:** CMS-first + cache riêng locale + fallback VI sẵn có. Bổ sung khóa seed và test, không tạo hai nguồn bản dịch runtime. Ưu điểm: giữ khả năng Admin sửa chuỗi, không phát hành app chỉ để chỉnh copy. Hạn chế: locale chưa từng tải khi offline hoặc CMS chưa seed có thể còn chữ VI; ghi rõ trong nghiệm thu.
- Không chọn cài i18next/viết lại provider: PR #238 đã làm nền, tăng phạm vi và rủi ro không cần thiết.
- Không chọn sao chép toàn bộ 6 bộ từ điển vào app: tăng chi phí đồng bộ CMS và offline; nếu cần offline lần đầu đủ 6 locale, tách yêu cầu riêng. Guided Tour đã có bundled defaults thì giữ nguyên.

### 2.2 Quy tắc UI

- Locale hợp lệ: `vi`, `en`, `fr`, `zh`, `ko`, `ja`; VI nguồn; ngôn ngữ đã lưu → ngôn ngữ thiết bị hỗ trợ → VI. Sáu locale đều LTR; không gọi `I18nManager.forceRTL`/restart.
- Mọi copy thuộc phạm vi phải đi qua `t(key, fallbackVi, params?)`: nhãn, header, trạng thái, lỗi hiển thị, toast, hint, action accessibility. Tên ngôn ngữ tự gọi (English, Français...) và ký hiệu +/− là ngoại lệ có lý do. Chuỗi user nhập, ID, URL, report category value và nội dung CMS không đi qua `t()`.
- Tái sử dụng namespace web **chỉ khi ý nghĩa và fallback VI giống hệt**; nhãn riêng native dùng `ui.mobile.*`. Ví dụ `ui.common.retry`, `ui.exhibit.loading`, `ui.report.*`, `ui.audio.*` cần so sánh giá trị VI thật trước khi dùng. Không đổi key web để khớp chữ mobile. Khóa mới có đủ 6 bản dịch, cùng tập placeholder `{name}`, `{current}`, `{total}` khi áp dụng; không nối câu cố định bằng tiếng Việt.
- Chuỗi CMS của locale đang chọn (không rỗng/không toàn khoảng trắng) → fallback truyền vào. Không hiện bản dịch EN cũ khi đổi sang FR rồi request EN trả muộn. Không thay query key room vì DTO chứa tất cả bản dịch. Không gọi API lại chỉ để đổi ngôn ngữ nội dung đã cache.
- Ưu tiên thông báo lỗi bản địa hóa tại nơi render. Không dịch chuỗi lỗi bằng regex/so sánh message tiếng Việt, không hiển thị raw URL, stack, server response; dùng trạng thái offline và generic localized error, giữ retry. Không đổi cơ chế query/cache/auth của TV2.

### 2.3 Nội dung CMS, ảnh và transcript

- Mở rộng schema mobile để **giữ lại** room `i18n` với `{name,description}`, exhibit `i18n` thêm `transcript` tùy chọn; đối chiếu contract web/backend trước khi sửa. Không thêm endpoint hay migration. Room/exhibit field dịch nullable, block i18n optional; chấp nhận dữ liệu legacy như trước, không nới guard UUID/roomId/model URL.
- Helper mới `mobile/src/features/catalogue/localizeContent.ts`: `localizeRoom<T extends {name:string;description:string|null;i18n?: Partial<Record<AppLocale, RoomCopy>>}>(room:T, locale:AppLocale):T`; `localizeExhibit<T extends PublicRoomExhibitPayload>(exhibit:T, locale:AppLocale):T`; `resolveTranscript(exhibit:PublicRoomExhibitPayload, locale:AppLocale): {text:string|null; locale:AppLocale|null}`; `hasExhibitTranslation(exhibit:PublicRoomExhibitPayload, locale:AppLocale):boolean`. `RoomCopy` có name/description nullable; `ExhibitCopy` thêm transcript optional. Type đặt cùng `museumTypes.ts` hoặc type-only module không kéo Three vào 2D.
- Room và exhibit name/description: dùng bản dịch không trống của locale yêu cầu (VI ưu tiên nguồn top-level như web), nếu thiếu dùng nội dung nguồn; không suy đoán nội dung. Không mutate DTO cached; giữ identity nếu không thay đổi. Không clone model/IDs/coords. Transcript: bản dịch có nội dung → transcript VI track → i18n.vi hoặc transcript nguồn theo contract web; nếu không có thì null. Gắn nhãn ngôn ngữ gốc khi text fallback, không gắn nhãn EN nếu đang hiển thị VI. Đọc từ raw exhibit để không mất nguồn fallback.
- Mở rộng `resolveAltText(image, locale:AppLocale='vi', fallback='')` tương thích caller cũ: ưu tiên alt VI/EN đúng locale có dữ liệu, rồi VI, rồi EN có thật hoặc tên hiện vật đã localize (chọn nhất quán theo test và ghi lý do khác web nếu dùng EN). `localizedAltText` không có provenance: chỉ dùng khi có bằng chứng khớp locale, nếu không ưu tiên map alt rõ ngôn ngữ. Không tạo alt từ URL. Ảnh hiện tại API chỉ alt VI/EN, không giả có 6 bản. Khi đổi locale đang mở modal, đổi caption/label mà không reset zoom.
- Không dịch dữ liệu CMS bằng AI tự động; không thay title/mô tả trong DB. Thêm notice ngắn khi thiếu bản dịch tên/nội dung, chỉ khi thực sự fallback và không gây lặp ở từng thumbnail. Không đụng mapper 3D/hotspot parity (PR sau).

### 2.4 Audio VI/EN và vòng đời

- `resolveAudioTrackLocale(audio, appLocale): 'vi'|'en'|null`: `en` nếu UI en và có EN; còn lại ưu tiên VI; nếu không VI nhưng EN có thật, dùng EN và thông báo rõ; không có track → null. Khác web ở EN-only: chọn nghe bản duy nhất thay vì mất chức năng, là lựa chọn đề xuất cho Mobile vốn cho chọn thủ công.
- Người dùng được chọn track thủ công trong các track có thật; lựa chọn áp dụng cho hiện vật hiện tại, bị reset khi **app locale hoặc exhibit identity thay đổi**, hoặc track biến mất. Không reset chỉ do t() hoặc theme đổi. Tránh effect setState gây một lần load track sai: derive effective track từ override có scope `(exhibitId, appLocale)`; có thể truyền `exhibitId` vào player, giữ key theo exhibit, không key theo UI locale để remount cả Detail.
- Nếu track thực tế khác UI locale, dùng notice `ui.mobile.audio.language-fallback` có `{language}`; audio và transcript độc lập, không nói phụ đề đang phát nếu code chưa có subtitle renderer. Không autoplay khi đổi track. Không thêm 4 track audio giả.
- Giữ `expo-av`, ±10s, play/pause, replay, progress. `useAudioGuide(uri)` mỗi effect có generation/active guard riêng cho **status callback lẫn load completion**, tháo callback và unload đúng sound của phiên; không để cleanup cũ unload sound mới; xử lý promise reject để không unhandled; chặn callback cũ sau unmount/đổi URI. Có thể serialize transition unload→create nếu cần để không hai sound cùng phát. Test deferred createAsync, lỗi và đổi nhanh VI→EN→VI.
- File cache audio offline là PR Detail/Media sau, phối hợp TV2; không thêm cache/audio engine mới trong PR i18n.

### 2.5 Format, accessibility và phạm vi

- Dùng `formatPercent(scale, locale)` cho zoom hiển thị/aria; giữ `formatZoomPercent` nếu còn caller/test khác. `formatNumber` cho progress Guided Tour và số đếm thực có; `formatDuration` dạng mm:ss giữ nguyên vì là thời lượng, không dùng `formatDate` giả. `formatDate` chỉ kiểm unit/Hermes nếu không có trường ngày trong phạm vi.
- `toBcp47` có thể dùng `accessibilityLanguage` cho nội dung/nhãn biết đúng ngôn ngữ (đặc biệt transcript/alt), trên nền tảng hỗ trợ; không tuyên bố TalkBack/VoiceOver đã đạt nếu chưa chạy. Giữ role, hint, radio state, live region, hit targets, reduced motion. Cho phép wrap tối thiểu khi bản dịch dài, chưa redesign UI.
- Phạm vi: stack header của catalogue/detail/report và tên phòng, tab labels hiện có; room list, catalogue, detail, audio, image viewer, report, guided bar, feedback trong luồng này. Không dịch toàn bộ AR/3D HUD, debug spikes, trang Home/Search/Settings ngoài nhãn đã có, Auth/Offline infrastructure thuộc TV2, hoặc thay giao diện TV1/TV4/TV5. Nếu component dùng chung cần sửa chữ mặc định, giữ props và test mọi caller bị ảnh hưởng. `OfflineRoomButton` chỉ dịch label/status hiển thị trên Rooms nếu phối hợp TV2, không sửa logic prefetch; nếu chưa phối hợp thì ghi rõ ngoại lệ phạm vi, không claim toàn app.

## 3. Ràng buộc toàn cục và trọng tâm review

- Chỉ một PR TV3, không làm Mobile Catalogue/Detail Redesign, Deep Link, parity, Maestro hoặc Viewer web trong PR này; không thêm dependency, đổi DB/schema backend, auth, API, route, analytics, 3D/AR.
- Backend chỉ thêm khóa translation seed và test; seed giữ bản Admin, không tự chạy seed staging/production; không import source backend vào Metro. Dữ liệu room cache vẫn một nguồn theo slug.
- Test code + regression cùng commit; không xóa assertion, không commit rỗng, không `git add .`; task no-op ghi lý do. `git diff --check` và staged diff mỗi slice; chưa chạy thì TODO, không PASS.
- Trọng tâm review: (1) locale đổi liên tục và request/cache cũ (MI-03/12); (2) DTO legacy + bản dịch rỗng (MI-04/05); (3) track EN-only, không audio, callback cũ (MI-08/09); (4) report enum/draft và toast sau đổi locale (MI-11); (5) offline chưa từng tải locale và seed chưa triển khai (MI-03/13); (6) zoom, long strings và guided progress (MI-10/12).

## 4. File map

| File | Trách nhiệm |
|---|---|
| `mobile/src/core/i18n/{I18nProvider,translations-api,locales,format}.*` | Giữ API; chỉ sửa guard/fallback được test chứng minh. |
| `back-end/src/database/seeds/public-ui-strings.ts`, `public-ui-strings.spec.ts` | Thêm seed 6 locale, test key/fallback/placeholder mobile. |
| `mobile/app/_layout.tsx`, `mobile/app/(tabs)/_layout.tsx` | Dịch header trong provider, tab labels và seed khớp. |
| `mobile/src/features/scene3d/{publicRoomApi,museumTypes}.ts`, `publicRoomApi.test.ts` | Giữ optional room/exhibit i18n từ DTO; không sửa render engine. |
| `mobile/src/features/catalogue/localizeContent.ts`, `localizeContent.test.ts` | Helper thuần nội dung và transcript; mới. |
| `mobile/app/(tabs)/rooms.tsx`, `mobile/app/catalogue/[slug].tsx`, `mobile/app/exhibit/[exhibitId].tsx` | Label, state, navigation hiện có, nhận locale. |
| `mobile/src/features/catalogue/{ExhibitCatalogueList,ExhibitDetailView,AudioGuidePlayer,ImageViewerModal,ContentReportForm}.tsx` và test cùng tên | Nội dung, UI và a11y labels từng phần. |
| `mobile/src/features/catalogue/{exhibit-detail,useAudioGuide,content-report-api}.ts` | Helper alt, audio owner, enum nguyên vẹn; mới `audioLocale.ts`, `audioLocale.test.ts`, `useAudioGuide.test.tsx` nếu chưa có. |
| `mobile/src/features/tour/GuidedTourBar.tsx`, `guidedTourMessages.ts` | Giữ bundled fallback và controller, format progress. |
| `mobile/src/features/catalogue/visitor-i18n.test.tsx` | Integration RNTL mới; route integration test đặt ngoài thư mục `app/` (đề xuất `mobile/src/features/catalogue/visitor-routes-i18n.test.tsx`). |
| `mobile/src/components/feedback/Loading.tsx` (nếu cần) | Dịch default label, không đổi signature; EmptyState nhận copy từ caller. |
| `docs/plans/mobile-visitor-i18n-plan.md`, `docs/tasks/mobile-visitor-i18n.md` | Hai tài liệu duy nhất của kế hoạch. |

## 5. Checkpoint triển khai (TDD)

Các lệnh Jest dưới đây chạy từ `mobile/`; seed test từ `back-end/`. Mỗi checkpoint: viết test có assertion cụ thể → chạy RED nếu là hành vi mới → implement tối thiểu → chạy GREEN + typecheck/lint khi cần → review staged diff → commit. Nếu baseline đã pass, ghi là regression chứ không bịa RED. Khi thêm khóa UI phải stage seed cùng commit tiêu thụ khóa; MI-02 tạo guard, các slice sau bổ sung key để không có commit trung gian thiếu seed.

### MI-01 — Xác minh baseline và inventory

**File:** docs Plan/Task; đọc source, package scripts, CI

**Contract (Consumes → Produces):** dev HEAD → bảng key hiện có/còn thiếu; không sửa production

- [ ] **Bước 1.** `git fetch origin`; `git status --short`; kiểm branch và SHA; dùng worktree nếu cần, không reset thay đổi người dùng. Đọc lại PR #238/#241, nguồn seed và DTO.
- [ ] **Bước 2.** Chạy `npm ci` nếu chưa có deps; `npm run typecheck`, `npm run lint`, `npm test -- --runInBand` ở mobile; `npm run test:seed` ở backend. Ghi số pass/fail/skip, môi trường, baseline lỗi `ui.guided2d.progress` nếu tái hiện; không giả định vẫn lỗi.
- [ ] **Bước 3.** Lập inventory trong Task: key, fallback VI, file/caller, shared hay `ui.mobile.*`, ngoại lệ dữ liệu CMS, scope TV2/TV4/TV5; ghi fixture dịch hiện có và các màn còn hardcode.
- [ ] **Bước 4.** Kiểm diff hai tài liệu; commit docs riêng nếu có diff.

**Commit đề xuất:** `docs(mob): plan visitor localization completion [MOB-E10]`.

### MI-02 — Kiểm soát translation seed và tab keys

**File:** back-end/src/database/seeds/public-ui-strings{,.spec}.ts; mobile/app/(tabs)/_layout.tsx

**Contract (Consumes → Produces):** PUBLIC_UI_STRINGS → coverage mobile, 6 locale, VI khớp, placeholder parity

- [ ] **Bước 1.** Viết test mới quét literal `t('ui...', 'VI...')` trong danh sách file đã migrate; kiểm không trùng key, VI khớp, đủ 6, placeholder multiset. Bắt xung đột cùng key/fallback giữa web/mobile; không lấy fallback động của guidedTourMessages làm literal.
- [ ] **Bước 2.** Chạy `npm run test:seed`, chứng minh guard bắt key thiếu bằng `ui.mobile.tabs.home` (nếu chưa có), giữ nguyên test web. Thêm seed 4 tab key và key mới cần thiết cho coverage; giữ bản Admin thông qua seed hiện có.
- [ ] **Bước 3.** Dùng allowlist đường dẫn rõ, mở rộng ở từng slice; không dùng regex toàn repo rồi bỏ qua lỗi tùy tiện. Test riêng mobile migrated keys không bị lỗi web baseline che khuất.
- [ ] **Bước 4.** Chạy seed test/kiểm typecheck backend; chỉ sửa lỗi baseline nếu được phê duyệt riêng, ghi rõ blocker. Không chạy seed DB.

**Commit đề xuất:** `test(mob): enforce visitor translation seed coverage [MOB-E10-01]`.

### MI-03 — Fallback UI, CMS cache và Stack header

**File:** mobile/src/core/i18n/{I18nProvider,translations-api}.tsx/.ts và test tương ứng; mobile/app/_layout.tsx; seed/spec

**Contract (Consumes → Produces):** useI18n/useT hiện có → RootStack nằm dưới provider, locale reactive

- [ ] **Bước 1.** Test I18nProvider: EN→FR→VI request EN trả muộn không làm FR sai; cache EN offline dùng EN, locale chưa tải offline dùng VI; chuỗi whitespace fallback, interpolation và lưu locale không ghi đè lựa chọn mới.
- [ ] **Bước 2.** Chỉ sửa guard nếu fail; loader bỏ giá trị trắng, giữ query key/AbortSignal. Không đổi storage/query provider order. Nếu persistence write race tái hiện, serialize hoặc latest-wins và test restart.
- [ ] **Bước 3.** Tách component RootStack (nội bộ `app/_layout.tsx`) bên dưới I18nProvider, gọi `useT()` để title room/catalogue/detail/report cập nhật. Giữ navigation tree, provider, stack params, spike titles và AR ngoài scope.
- [ ] **Bước 4.** Bổ sung seed đúng key, test RNTL navigation title bằng mock Stack hoặc router harness hiện có; `npm test -- --runInBand src/core/i18n` và route test.

**Commit đề xuất:** `fix(mob): localize visitor navigation and translation fallback [MOB-E10-02]`.

### MI-04 — Giữ bản dịch từ Public DTO

**File:** mobile/src/features/scene3d/{museumTypes,publicRoomApi,publicRoomApi.test}.ts

**Contract (Consumes → Produces):** PublicRoomSummary/PublicRoomPayload/Exhibit DTO → i18n room, transcript optional

- [ ] **Bước 1.** Test API fixture có room i18n.fr, exhibit i18n.en.transcript, null/empty và payload legacy; assert dữ liệu parse giữ field và guard sai slug/roomId/model URL còn fail.
- [ ] **Bước 2.** Thêm RoomCopy và ExhibitCopy theo web contract đã đối chiếu, optional i18n vào room type/schema và transcript vào exhibit i18n; nếu cần dùng zod record đúng locale, không reject legacy do field không liên quan.
- [ ] **Bước 3.** Không đụng transport, query keys, backend hoặc hotspot mapper. Test fixture schema sai type bị từ chối theo contract; không làm mất model/media hiện có.
- [ ] **Bước 4.** `npm test -- --runInBand src/features/scene3d/publicRoomApi.test.ts src/features/catalogue/room-queries.test.tsx`; typecheck.

**Commit đề xuất:** `fix(mob): preserve published localized room and exhibit fields [MOB-E10-01]`.

### MI-05 — Helper thuần nội dung và alt/transcript

**File:** mobile/src/features/catalogue/{localizeContent.ts,localizeContent.test.ts,exhibit-detail.ts}; test alt mới hoặc mở rộng helper test

**Contract (Consumes → Produces):** DTO MI-04 → localizeRoom/localizeExhibit/resolveTranscript/hasExhibitTranslation/resolveAltText

- [ ] **Bước 1.** Test table 6 locale, null/blank/missing field, room description null, fallback VI, transcript có/không có track VI, EN-only, alt VI/EN và missing; freeze raw DTO, assert ID/model/coords không đổi, object identity khi không cần đổi.
- [ ] **Bước 2.** Implement signatures mục 2.3; transcript trả locale thật hoặc null, không infer từ UI. Chỉ dùng bản dịch published và fallback theo từng field; không mutate cache.
- [ ] **Bước 3.** Giữ resolveAltText caller cũ tương thích, cập nhật test chứng minh ngôn ngữ rõ ràng; không giả alt bằng URL. Không import Three runtime.
- [ ] **Bước 4.** `npm test -- --runInBand src/features/catalogue/localizeContent.test.ts` cùng test alt liên quan; typecheck.

**Commit đề xuất:** `feat(mob): resolve localized visitor content and media text [MOB-E10-02]`.

### MI-06 — Room list, Catalogue và feedback states

**File:** mobile/app/(tabs)/rooms.tsx; mobile/app/catalogue/[slug].tsx; mobile/src/features/catalogue/ExhibitCatalogueList.tsx, test; Loading nếu cần; seed/spec

**Contract (Consumes → Produces):** MI-03/05 → room names, list item name/description, state copy reactive

- [ ] **Bước 1.** Test RNTL cùng dữ liệu cache VI/FR, đổi locale giữ item ID/onSelect/route; loading/error/retry/offline/empty hiện chữ locale đúng. Fixture EN không có bản dịch một item phải fallback source.
- [ ] **Bước 2.** Gọi useI18n/useT trong screen/component; áp dụng localizeRoom/localizeExhibit tại presentation, không setQueryData hay thêm locale vào roomKeys. Dịch UI, a11y và feedback; error generic localized, retry giữ nguyên.
- [ ] **Bước 3.** Giữ FlatList, thumbnail, offline prefetch, navigation; nếu dịch OfflineRoomButton chỉ copy với TV2; ghi ngoại lệ nếu không sửa. Không đổi layout ngoài wrap cần thiết.
- [ ] **Bước 4.** Thêm seed và coverage cho file mới; chạy `npm test -- --runInBand src/features/catalogue/ExhibitCatalogueList.test.tsx src/features/catalogue/room-queries.test.tsx` và route test.

**Commit đề xuất:** `feat(mob): localize room and catalogue screens [MOB-E10-02]`.

### MI-07 — Exhibit Detail và transcript

**File:** mobile/app/exhibit/[exhibitId].tsx; mobile/src/features/catalogue/ExhibitDetailView{,.test}.tsx; seed/spec

**Contract (Consumes → Produces):** raw exhibit MI-05 → title/description/alt/transcript + fallback notice

- [ ] **Bước 1.** Test đổi VI→EN→JA khi detail mounted: heading/body/alt/transcript đổi theo fixture; transcript VI fallback có nhãn gốc, absent không hiện section; modal/open state, report callback và ID giữ nguyên.
- [ ] **Bước 2.** Dùng localized view copy cho title/body, raw copy cho resolveTranscript/Audio. Dịch loading/error/not-found/report/hint; không reset scroll/route bằng key locale. Tách notice content vs audio để không dán nhãn sai.
- [ ] **Bước 3.** Giữ link/report route và payload; không sửa deep link logic, không thêm Viewer GLB. Chỉ truyền exhibit identity vào player khi MI-08 cần.
- [ ] **Bước 4.** Thêm seed, chạy `npm test -- --runInBand src/features/catalogue/ExhibitDetailView.test.tsx` + integration route test.

**Commit đề xuất:** `feat(mob): localize exhibit details and narration text [MOB-E10-02]`.

### MI-08 — Chọn audio theo app locale

**File:** mobile/src/features/catalogue/audioLocale{,.test}.ts; AudioGuidePlayer{,.test}.tsx; ExhibitDetailView.tsx; seed/spec

**Contract (Consumes → Produces):** resolveAudioTrackLocale(audio,appLocale) → effective track + scoped manual override

- [ ] **Bước 1.** Test resolver: VI+EN có → en chọn EN, fr/zh/ko/ja/vi chọn VI; EN-only chọn EN + notice; VI-only khi en → VI + notice; cả null → null.
- [ ] **Bước 2.** Test RNTL chọn thủ công, đổi app locale reset override, exhibit ID mới reset, track biến mất, t() đổi không reload. Assert URI thực tế createAsync và shouldPlay:false; state radio giữ value ngôn ngữ thật.
- [ ] **Bước 3.** Implement resolver + effective track theo scope mục 2.4; dịch heading, play/pause/seek/error và label fallback `{language}`; không đổi file cache hay subtitle engine.
- [ ] **Bước 4.** `npm test -- --runInBand src/features/catalogue/audioLocale.test.ts src/features/catalogue/AudioGuidePlayer.test.tsx`; thêm seed cùng commit.

**Commit đề xuất:** `feat(mob): follow visitor locale in audio guide [MOB-E5-02]`.

### MI-09 — Chặn race và cleanup khi đổi track

**File:** mobile/src/features/catalogue/useAudioGuide.ts; useAudioGuide.test.tsx (mới); AudioGuidePlayer.test.tsx

**Contract (Consumes → Produces):** useAudioGuide(uri) → owner an toàn, API hook không đổi

- [ ] **Bước 1.** Test deferred promise: load VI chưa xong rồi đổi EN, callback VI đến muộn không đổi EN state; VI→EN→VI, unmount trước resolve; assert unload đúng owner một lần và không autoplay; mock mỗi createAsync trả sound riêng.
- [ ] **Bước 2.** Chạy test RED rồi gắn callback vào generation riêng, cleanup capture sound của effect, kiểm active sau await; tháo listener và unload phiên muộn; đảm bảo lệnh play/seek lỗi không tạo unhandled rejection.
- [ ] **Bước 3.** Giữ state reset, progress, seek clamp và replay, không đổi audio engine. Không claim background blur navigation đã dừng nếu mới test unmount; ghi follow-up E14-03 nếu cần.
- [ ] **Bước 4.** `npm test -- --runInBand src/features/catalogue/useAudioGuide.test.tsx src/features/catalogue/AudioGuidePlayer.test.tsx`; typecheck.

**Commit đề xuất:** `fix(mob): isolate audio playback across locale changes [MOB-E5-02]`.

### MI-10 — Image Viewer và định dạng locale

**File:** mobile/src/features/catalogue/ImageViewerModal{,.test}.tsx; mobile/src/core/i18n/format{,.test}.ts; seed/spec

**Contract (Consumes → Produces):** useI18n + formatPercent/toBcp47 → zoom copy/aria, gesture giữ nguyên

- [ ] **Bước 1.** Test modal đang 200% chuyển FR/JA: label/hint/actions/caption đổi theo locale, scale không reset; assert `formatPercent(2, locale)` cho text và a11y value; reduced motion, close và pinch test cũ còn pass.
- [ ] **Bước 2.** Dịch label đóng/phóng/thu, hint và `Ảnh: {alt}`; không dịch actionName increment/decrement. Cho toolbar wrap tối thiểu nếu nhãn dài. `accessibilityLanguage` chỉ gắn nơi có ngôn ngữ đúng.
- [ ] **Bước 3.** Test formatNumber/Percent/Date cho 6 locale, invalid values, Intl throw fallback; `isRtlLocale` sáu locale false, không đổi OS direction. Không thêm ngày giả, mm:ss giữ nguyên.
- [ ] **Bước 4.** `npm test -- --runInBand src/features/catalogue/ImageViewerModal.test.tsx src/features/catalogue/image-zoom.test.ts src/core/i18n/format.test.ts`; seed/spec.

**Commit đề xuất:** `feat(mob): localize image viewer controls and zoom [MOB-E10-03]`.

### MI-11 — Content Report Form và toast

**File:** mobile/src/features/catalogue/ContentReportForm{,.test}.tsx; content-report-api.ts nếu cần metadata key; seed/spec

**Contract (Consumes → Produces):** enum category hiện có → localized display; API payload giữ nguyên

- [ ] **Bước 1.** Test chọn wrong_info/typo, nhập draft rồi đổi locale: label/placeholder/submit đổi, draft và category giữ; submit payload category value/message/exhibitId/revisionId không bị dịch; success/network/error toast đúng locale.
- [ ] **Bước 2.** Giữ REPORT_CATEGORIES.value, map rõ từng enum sang key seed; không tạo key từ raw text. Dùng t cho label/toast; khi locale đổi trong request, dùng translator hiện hành tại lúc toast hiển thị (ref nếu cần), không submit lại.
- [ ] **Bước 3.** Không đổi auth/report API hay validation MAX_LENGTH; nếu phát hiện thiếu revisionId ở caller, ghi follow-up ngoài scope, không tự sửa contract.
- [ ] **Bước 4.** `npm test -- --runInBand src/features/catalogue/ContentReportForm.test.tsx`; seed guard.

**Commit đề xuất:** `feat(mob): localize content reporting and feedback [MOB-E10-02]`.

### MI-12 — Guided Tour Bar và integration 6 locale

**File:** mobile/src/features/tour/GuidedTourBar{,.test}.tsx; guidedTourMessages.ts nếu cần; visitor-i18n.test.tsx; seed/spec

**Contract (Consumes → Produces):** controller hiện có + t/formatNumber → progress localized; visitor integration

- [ ] **Bước 1.** Test bar progress dùng formatNumber, template nguyên câu với `{current}`/`{total}` nếu cần, giữ phase, pause/resume/next/exit và live region; đổi locale không gọi action hoặc reset tour. Giữ bundled 6 locale của guidedTourMessages, kiểm CMS override.
- [ ] **Bước 2.** Tạo integration RNTL dùng provider thật, query client test `retry:false`, `gcTime:Infinity`, mock translations HTTP/room fixtures, test đổi 6 locale trên cùng component; assert ít nhất một chuỗi có nghĩa ở mỗi screen, không chỉ test locale state.
- [ ] **Bước 3.** Kiểm CMS key thiếu/blank, offline cache đã có và chưa có, stale response, content fallback, long strings (FR/EN/KO/JA/ZH), theme light/dark. Không kiểm mọi trạng thái bằng snapshot duy nhất.
- [ ] **Bước 4.** `npm test -- --runInBand src/core/i18n src/features/catalogue src/features/tour/GuidedTourBar.test.tsx src/features/settings/LanguageSettings.test.tsx`; kiểm regression scene3d vì schema dùng chung.

**Commit đề xuất:** `test(mob): verify six-locale visitor and guided tour flows [MOB-E10-03]`.

### MI-13 — Quality gates, seed handoff và nghiệm thu

**File:** hai docs, test bổ sung nếu cần; không sửa unrelated production

**Contract (Consumes → Produces):** diff + tests + kiểm runtime → evidence thật, PR ready hoặc blocker

- [ ] **Bước 1.** Chạy toàn bộ mobile typecheck/lint/Jest --runInBand, perf:bundle nếu CI yêu cầu và đủ môi trường; backend typecheck/lint/test:seed; ghi lệnh, exit code, pass/fail/skip, baseline vs regression. Kiểm frontend translation test liên quan nếu sửa shared seed.
- [ ] **Bước 2.** Kiểm local/staging đã được cấp phép: API `/public/translations?locale=...` đủ key và đúng 6 locale, CMS override giữ nguyên. Chỉ chạy seed trên DB dev riêng khi được phép; không tự seed staging/production. Nếu chưa seed, ghi deployment blocker.
- [ ] **Bước 3.** Emulator/máy thật: đổi 6 locale không restart, restart lưu locale, offline, audio đổi track, modal zoom, report, header dài, Hermes format, screen reader labels. Thiếu thiết bị ghi PENDING_DEVICE; không claim WCAG hay Maestro E2E.
- [ ] **Bước 4.** `git diff origin/dev...HEAD --stat`, `git diff --check`, `git status --short`; ghi SHA từng task, screenshot/log thực, giới hạn; không push/PR nếu chưa yêu cầu.

**Commit đề xuất:** `docs(mob): record visitor localization verification [MOB-E10]`.

## 6. Lệnh kiểm tra cuối

```bash
cd mobile
npm ci
npm run typecheck
npm run lint
npm test -- --runInBand
npm run perf:bundle
# từ root, chuyển vào back-end
cd ../back-end
npm ci
npm run typecheck
npm run lint
npm run test:seed
```

Không chạy seed vào DB bằng lệnh test. Các lệnh trên là dự kiến; nếu script perf yêu cầu native/export hoặc thiếu môi trường thì ghi blocker. Test baseline toàn repo có thể có skip GLB; không tự xóa skip để báo pass. `npm run test:seed` từng có lỗi `ui.guided2d.progress` theo ledger web, phải tái hiện trước khi phân loại. Kiểm seed namespace mobile mới riêng để không bỏ sót lỗi mới.

## 7. Tiêu chí nghiệm thu

- [ ] Sáu locale hoạt động trên thiết bị trong phạm vi đã nêu, header/tab/rooms/catalogue/detail/media/report/guided bar; RNTL mounted-route tests pass, còn runtime native `PENDING_DEVICE`.
- [x] CMS override/fallback qua test fixtures, key mới đủ 6 locale, placeholder parity và seed giữ bản Admin; cold offline locale chưa cache dùng VI.
- [x] Room/exhibit/transcript/alt lấy DTO published, fallback theo field; helper giữ raw DTO và query key/cache không đổi; tests pass.
- [x] Audio VI/EN, override theo exhibit/locale, EN-only/VI-only/no audio, stale callback và unload owner đã có test; không autoplay.
- [x] Image zoom/pan, report draft/enum/payload, tour actions, route, cached offline content và retry có regression tests pass.
- [x] Number/percent/date helpers và 6 locale LTR được kiểm bằng Jest; native font/theme/screen-reader QA `PENDING_DEVICE`.
- [ ] Unit/RNTL, typecheck/lint và frontend translation E2E pass; `test:seed` còn baseline failure `ui.guided2d.progress`, CI chưa chạy trên nhánh local.

## 8. Bàn giao

Hai tài liệu tiếng Việt, commit message kỹ thuật tiếng Anh. Seed là phần duy nhất thay đổi backend; triển khai key mới lên môi trường cần người có quyền vận hành xác nhận. Không tự push/merge. Việc còn lại tách PR: Catalogue Redesign, Detail & Media (audio cache), Deep Link, Web–Mobile parity và E14-03 Maestro (phụ thuộc TV5). On-demand Viewer web vẫn hoãn. Không cần mock UI vì PR chỉ thay chữ/hành vi locale, không thiết kế mới.
