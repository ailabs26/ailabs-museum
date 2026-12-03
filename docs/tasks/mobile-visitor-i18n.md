# Danh sách công việc — Hoàn thiện đa ngôn ngữ Mobile Visitor (TV3)

- **Trạng thái:** Đang triển khai trên nhánh local từ `origin/dev` đã fetch.
- **Nhánh:** `feat/mob-visitor-i18n-completion` → `dev`.
- **Mốc sau fetch:** `2b86f8e7533c28f9c39e78e6054c40b44fadf390` (#241).
- **Plan:** [mobile-visitor-i18n-plan.md](../plans/mobile-visitor-i18n-plan.md).
**WBS:** MOB-E10-01/02/03, phần locale của MOB-E5-02; TV3. E4/E5/E8-03 chỉ thay phần UI copy/nội dung cần thiết, không đánh dấu lại task đã merge là task mới.

## Mục tiêu và phạm vi

Hoàn thiện luồng visitor đa ngôn ngữ trên nền PR #238: chọn locale → phòng → catalogue → detail → audio / ảnh / báo cáo; Guided Tour Bar cập nhật copy, không thay controller. Giữ sáu locale VI/EN/FR/ZH/KO/JA, CMS translation + cache + VI fallback, dữ liệu published, audio VI/EN thực có và khả năng chọn track thủ công. Không redesign, không sửa engine AR/3D, không thay deep link, offline infrastructure, backend runtime, database hay thêm i18next. Chỉ seed UI và test backend nếu cần. Không làm E14-03 trong PR này.

## Bảng checkpoint và commit dự kiến

| ID | Kết quả | Commit đề xuất | Trạng thái |
|---|---|---|---|
| MI-01 | Xác minh baseline và inventory | `docs(mob): plan visitor localization completion [MOB-E10]` | TODO |
| MI-02 | Kiểm soát translation seed và tab keys | `test(mob): enforce visitor translation seed coverage [MOB-E10-01]` | TODO |
| MI-03 | Fallback UI, CMS cache và Stack header | `fix(mob): localize visitor navigation and translation fallback [MOB-E10-02]` | TODO |
| MI-04 | Giữ bản dịch từ Public DTO | `fix(mob): preserve published localized room and exhibit fields [MOB-E10-01]` | TODO |
| MI-05 | Helper thuần nội dung và alt/transcript | `feat(mob): resolve localized visitor content and media text [MOB-E10-02]` | TODO |
| MI-06 | Room list, Catalogue và feedback states | `feat(mob): localize room and catalogue screens [MOB-E10-02]` | TODO |
| MI-07 | Exhibit Detail và transcript | `feat(mob): localize exhibit details and narration text [MOB-E10-02]` | TODO |
| MI-08 | Chọn audio theo app locale | `feat(mob): follow visitor locale in audio guide [MOB-E5-02]` | TODO |
| MI-09 | Chặn race và cleanup khi đổi track | `fix(mob): isolate audio playback across locale changes [MOB-E5-02]` | TODO |
| MI-10 | Image Viewer và định dạng locale | `feat(mob): localize image viewer controls and zoom [MOB-E10-03]` | TODO |
| MI-11 | Content Report Form và toast | `feat(mob): localize content reporting and feedback [MOB-E10-02]` | TODO |
| MI-12 | Guided Tour Bar và integration 6 locale | `test(mob): verify six-locale visitor and guided tour flows [MOB-E10-03]` | TODO |
| MI-13 | Quality gates, seed handoff và nghiệm thu | `docs(mob): record visitor localization verification [MOB-E10]` | TODO |

## Checklist thực hiện

Mỗi checkpoint thực hiện các bước TDD chi tiết trong Plan §5; ghi RED/GREEN thật, staged diff và commit. Các key mới đi cùng code sử dụng, không commit thiếu seed.

### MI-01 — Xác minh baseline và inventory

- [ ] `git fetch origin`; `git status --short`; kiểm branch và SHA; dùng worktree nếu cần, không reset thay đổi người dùng. Đọc lại PR #238/#241, nguồn seed và DTO.
- [ ] Chạy `npm ci` nếu chưa có deps; `npm run typecheck`, `npm run lint`, `npm test -- --runInBand` ở mobile; `npm run test:seed` ở backend. Ghi số pass/fail/skip, môi trường, baseline lỗi `ui.guided2d.progress` nếu tái hiện; không giả định vẫn lỗi.
- [ ] Lập inventory trong Task: key, fallback VI, file/caller, shared hay `ui.mobile.*`, ngoại lệ dữ liệu CMS, scope TV2/TV4/TV5; ghi fixture dịch hiện có và các màn còn hardcode.
- [ ] Kiểm diff hai tài liệu; commit docs riêng nếu có diff.

### MI-02 — Kiểm soát translation seed và tab keys

- [ ] Viết test mới quét literal `t('ui...', 'VI...')` trong danh sách file đã migrate; kiểm không trùng key, VI khớp, đủ 6, placeholder multiset. Bắt xung đột cùng key/fallback giữa web/mobile; không lấy fallback động của guidedTourMessages làm literal.
- [ ] Chạy `npm run test:seed`, chứng minh guard bắt key thiếu bằng `ui.mobile.tabs.home` (nếu chưa có), giữ nguyên test web. Thêm seed 4 tab key và key mới cần thiết cho coverage; giữ bản Admin thông qua seed hiện có.
- [ ] Dùng allowlist đường dẫn rõ, mở rộng ở từng slice; không dùng regex toàn repo rồi bỏ qua lỗi tùy tiện. Test riêng mobile migrated keys không bị lỗi web baseline che khuất.
- [ ] Chạy seed test/kiểm typecheck backend; chỉ sửa lỗi baseline nếu được phê duyệt riêng, ghi rõ blocker. Không chạy seed DB.

### MI-03 — Fallback UI, CMS cache và Stack header

- [ ] Test I18nProvider: EN→FR→VI request EN trả muộn không làm FR sai; cache EN offline dùng EN, locale chưa tải offline dùng VI; chuỗi whitespace fallback, interpolation và lưu locale không ghi đè lựa chọn mới.
- [ ] Chỉ sửa guard nếu fail; loader bỏ giá trị trắng, giữ query key/AbortSignal. Không đổi storage/query provider order. Nếu persistence write race tái hiện, serialize hoặc latest-wins và test restart.
- [ ] Tách component RootStack (nội bộ `app/_layout.tsx`) bên dưới I18nProvider, gọi `useT()` để title room/catalogue/detail/report cập nhật. Giữ navigation tree, provider, stack params, spike titles và AR ngoài scope.
- [ ] Bổ sung seed đúng key, test RNTL navigation title bằng mock Stack hoặc router harness hiện có; `npm test -- --runInBand src/core/i18n` và route test.

### MI-04 — Giữ bản dịch từ Public DTO

- [ ] Test API fixture có room i18n.fr, exhibit i18n.en.transcript, null/empty và payload legacy; assert dữ liệu parse giữ field và guard sai slug/roomId/model URL còn fail.
- [ ] Thêm RoomCopy và ExhibitCopy theo web contract đã đối chiếu, optional i18n vào room type/schema và transcript vào exhibit i18n; nếu cần dùng zod record đúng locale, không reject legacy do field không liên quan.
- [ ] Không đụng transport, query keys, backend hoặc hotspot mapper. Test fixture schema sai type bị từ chối theo contract; không làm mất model/media hiện có.
- [ ] `npm test -- --runInBand src/features/scene3d/publicRoomApi.test.ts src/features/catalogue/room-queries.test.tsx`; typecheck.

### MI-05 — Helper thuần nội dung và alt/transcript

- [ ] Test table 6 locale, null/blank/missing field, room description null, fallback VI, transcript có/không có track VI, EN-only, alt VI/EN và missing; freeze raw DTO, assert ID/model/coords không đổi, object identity khi không cần đổi.
- [ ] Implement signatures mục 2.3; transcript trả locale thật hoặc null, không infer từ UI. Chỉ dùng bản dịch published và fallback theo từng field; không mutate cache.
- [ ] Giữ resolveAltText caller cũ tương thích, cập nhật test chứng minh ngôn ngữ rõ ràng; không giả alt bằng URL. Không import Three runtime.
- [ ] `npm test -- --runInBand src/features/catalogue/localizeContent.test.ts` cùng test alt liên quan; typecheck.

### MI-06 — Room list, Catalogue và feedback states

- [ ] Test RNTL cùng dữ liệu cache VI/FR, đổi locale giữ item ID/onSelect/route; loading/error/retry/offline/empty hiện chữ locale đúng. Fixture EN không có bản dịch một item phải fallback source.
- [ ] Gọi useI18n/useT trong screen/component; áp dụng localizeRoom/localizeExhibit tại presentation, không setQueryData hay thêm locale vào roomKeys. Dịch UI, a11y và feedback; error generic localized, retry giữ nguyên.
- [ ] Giữ FlatList, thumbnail, offline prefetch, navigation; nếu dịch OfflineRoomButton chỉ copy với TV2; ghi ngoại lệ nếu không sửa. Không đổi layout ngoài wrap cần thiết.
- [ ] Thêm seed và coverage cho file mới; chạy `npm test -- --runInBand src/features/catalogue/ExhibitCatalogueList.test.tsx src/features/catalogue/room-queries.test.tsx` và route test.

### MI-07 — Exhibit Detail và transcript

- [ ] Test đổi VI→EN→JA khi detail mounted: heading/body/alt/transcript đổi theo fixture; transcript VI fallback có nhãn gốc, absent không hiện section; modal/open state, report callback và ID giữ nguyên.
- [ ] Dùng localized view copy cho title/body, raw copy cho resolveTranscript/Audio. Dịch loading/error/not-found/report/hint; không reset scroll/route bằng key locale. Tách notice content vs audio để không dán nhãn sai.
- [ ] Giữ link/report route và payload; không sửa deep link logic, không thêm Viewer GLB. Chỉ truyền exhibit identity vào player khi MI-08 cần.
- [ ] Thêm seed, chạy `npm test -- --runInBand src/features/catalogue/ExhibitDetailView.test.tsx` + integration route test.

### MI-08 — Chọn audio theo app locale

- [ ] Test resolver: VI+EN có → en chọn EN, fr/zh/ko/ja/vi chọn VI; EN-only chọn EN + notice; VI-only khi en → VI + notice; cả null → null.
- [ ] Test RNTL chọn thủ công, đổi app locale reset override, exhibit ID mới reset, track biến mất, t() đổi không reload. Assert URI thực tế createAsync và shouldPlay:false; state radio giữ value ngôn ngữ thật.
- [ ] Implement resolver + effective track theo scope mục 2.4; dịch heading, play/pause/seek/error và label fallback `{language}`; không đổi file cache hay subtitle engine.
- [ ] `npm test -- --runInBand src/features/catalogue/audioLocale.test.ts src/features/catalogue/AudioGuidePlayer.test.tsx`; thêm seed cùng commit.

### MI-09 — Chặn race và cleanup khi đổi track

- [ ] Test deferred promise: load VI chưa xong rồi đổi EN, callback VI đến muộn không đổi EN state; VI→EN→VI, unmount trước resolve; assert unload đúng owner một lần và không autoplay; mock mỗi createAsync trả sound riêng.
- [ ] Chạy test RED rồi gắn callback vào generation riêng, cleanup capture sound của effect, kiểm active sau await; tháo listener và unload phiên muộn; đảm bảo lệnh play/seek lỗi không tạo unhandled rejection.
- [ ] Giữ state reset, progress, seek clamp và replay, không đổi audio engine. Không claim background blur navigation đã dừng nếu mới test unmount; ghi follow-up E14-03 nếu cần.
- [ ] `npm test -- --runInBand src/features/catalogue/useAudioGuide.test.tsx src/features/catalogue/AudioGuidePlayer.test.tsx`; typecheck.

### MI-10 — Image Viewer và định dạng locale

- [ ] Test modal đang 200% chuyển FR/JA: label/hint/actions/caption đổi theo locale, scale không reset; assert `formatPercent(2, locale)` cho text và a11y value; reduced motion, close và pinch test cũ còn pass.
- [ ] Dịch label đóng/phóng/thu, hint và `Ảnh: {alt}`; không dịch actionName increment/decrement. Cho toolbar wrap tối thiểu nếu nhãn dài. `accessibilityLanguage` chỉ gắn nơi có ngôn ngữ đúng.
- [ ] Test formatNumber/Percent/Date cho 6 locale, invalid values, Intl throw fallback; `isRtlLocale` sáu locale false, không đổi OS direction. Không thêm ngày giả, mm:ss giữ nguyên.
- [ ] `npm test -- --runInBand src/features/catalogue/ImageViewerModal.test.tsx src/features/catalogue/image-zoom.test.ts src/core/i18n/format.test.ts`; seed/spec.

### MI-11 — Content Report Form và toast

- [ ] Test chọn wrong_info/typo, nhập draft rồi đổi locale: label/placeholder/submit đổi, draft và category giữ; submit payload category value/message/exhibitId/revisionId không bị dịch; success/network/error toast đúng locale.
- [ ] Giữ REPORT_CATEGORIES.value, map rõ từng enum sang key seed; không tạo key từ raw text. Dùng t cho label/toast; khi locale đổi trong request, dùng translator hiện hành tại lúc toast hiển thị (ref nếu cần), không submit lại.
- [ ] Không đổi auth/report API hay validation MAX_LENGTH; nếu phát hiện thiếu revisionId ở caller, ghi follow-up ngoài scope, không tự sửa contract.
- [ ] `npm test -- --runInBand src/features/catalogue/ContentReportForm.test.tsx`; seed guard.

### MI-12 — Guided Tour Bar và integration 6 locale

- [ ] Test bar progress dùng formatNumber, template nguyên câu với `{current}`/`{total}` nếu cần, giữ phase, pause/resume/next/exit và live region; đổi locale không gọi action hoặc reset tour. Giữ bundled 6 locale của guidedTourMessages, kiểm CMS override.
- [ ] Tạo integration RNTL dùng provider thật, query client test `retry:false`, `gcTime:Infinity`, mock translations HTTP/room fixtures, test đổi 6 locale trên cùng component; assert ít nhất một chuỗi có nghĩa ở mỗi screen, không chỉ test locale state.
- [ ] Kiểm CMS key thiếu/blank, offline cache đã có và chưa có, stale response, content fallback, long strings (FR/EN/KO/JA/ZH), theme light/dark. Không kiểm mọi trạng thái bằng snapshot duy nhất.
- [ ] `npm test -- --runInBand src/core/i18n src/features/catalogue src/features/tour/GuidedTourBar.test.tsx src/features/settings/LanguageSettings.test.tsx`; kiểm regression scene3d vì schema dùng chung.

### MI-13 — Quality gates, seed handoff và nghiệm thu

- [ ] Chạy toàn bộ mobile typecheck/lint/Jest --runInBand, perf:bundle nếu CI yêu cầu và đủ môi trường; backend typecheck/lint/test:seed; ghi lệnh, exit code, pass/fail/skip, baseline vs regression. Kiểm frontend translation test liên quan nếu sửa shared seed.
- [ ] Kiểm local/staging đã được cấp phép: API `/public/translations?locale=...` đủ key và đúng 6 locale, CMS override giữ nguyên. Chỉ chạy seed trên DB dev riêng khi được phép; không tự seed staging/production. Nếu chưa seed, ghi deployment blocker.
- [ ] Emulator/máy thật: đổi 6 locale không restart, restart lưu locale, offline, audio đổi track, modal zoom, report, header dài, Hermes format, screen reader labels. Thiếu thiết bị ghi PENDING_DEVICE; không claim WCAG hay Maestro E2E.
- [ ] `git diff origin/dev...HEAD --stat`, `git diff --check`, `git status --short`; ghi SHA từng task, screenshot/log thực, giới hạn; không push/PR nếu chưa yêu cầu.

## Inventory chuỗi cần điền khi thực hiện MI-01

| Nhóm | Key / vị trí | VI fallback và 6 locale | Trạng thái |
|---|---|---|---|
| Tab / Stack | `ui.mobile.tabs.{home,rooms,search,settings}`; room/catalogue/detail/report title | Tab đã gọi `t` với Trang chủ, Phòng, Tìm kiếm, Cài đặt nhưng chưa có seed ở mốc gốc. Header Stack còn hardcode ở mốc gốc. | Đã đối chiếu |
| Rooms / Catalogue | loading, empty, offline, retry, links | Chốt danh sách literal theo source | TODO |
| Detail | title trạng thái, report, ảnh hint, transcript/fallback | Chốt key shared/mobile | TODO |
| Audio | play/pause/seek/error, language fallback | Có `{language}` nếu dùng | TODO |
| Image viewer | zoom/close/alt/aria actions | `{alt}` nếu có | TODO |
| Report | category labels, form, toast | enum không đổi | TODO |
| Guided bar | phase/progress, bundled messages | `{current}`, `{total}` nếu dùng | TODO |
| Ngoại lệ | Dữ liệu CMS, tên ngôn ngữ, debug/AR/Home/Search, OfflineRoomButton | CMS và tên ngôn ngữ không đi qua `t`. Chi tiết Home/Search, 3D/AR và điều khiển offline do các task khác phụ trách. | Đã xác định |

## Ma trận nghiệm thu

| Ca kiểm thử | Kết quả mong đợi | Evidence |
|---|---|---|
| VI, EN, FR, ZH, KO, JA | Copy đúng ở từng màn, locale đổi không restart | TODO |
| CMS override / key thiếu / whitespace | Override có giá trị ưu tiên; fallback VI, placeholder đúng | TODO |
| EN → FR nhanh, cache offline | Không lộ EN cũ; locale đã cache vẫn dùng được | TODO |
| Cold offline chưa cache | UI VI dự phòng, không tuyên bố có đủ 6 offline lần đầu | TODO |
| Room/exhibit legacy / partial i18n | Không mất dữ liệu, fallback từng field | TODO |
| Transcript/alt thiếu bản dịch | Nhãn nguồn chính xác, không tạo dữ liệu | TODO |
| Audio VI+EN / VI-only / EN-only / none | Track đúng, thông báo khác UI locale, không autoplay | TODO |
| Audio deferred load / đổi track / unmount | Bỏ callback cũ, unload đúng owner | TODO |
| Zoom modal đang mở / report draft | Locale đổi nhưng zoom/draft/enum không đổi | TODO |
| Guided Tour đang chạy | Copy cập nhật, tour state không reset | TODO |
| Hermes/format, font lớn, dark/light | Không crash, không tràn, aria/labels đúng | PENDING_DEVICE |
| Seed giữ bản Admin | Không overwrite bản đã sửa; đủ 6 locale/placeholder | TODO |
| API staging / CMS seed triển khai | Kiểm key thật, không tự seed ngoài dev | PENDING_ENV |

## Lệnh kiểm thử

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
```

Cài `npm ci` ở mỗi project nếu cần. Focused commands theo Plan. Không bỏ qua failure seed cũ nếu chưa xác minh baseline; ghi nguyên nhân, không weaken test. Không coi test fixture là API live/device pass.

## Bảng evidence và commit

| Checkpoint | SHA thực / no-op | Lệnh và kết quả | Bằng chứng / blocker | Trạng thái |
|---|---|---|---|---|
| MI-01 | Commit tài liệu baseline | `npm ci` Mobile cài 1385 gói; backend `npm run test:seed` 14/15 | Windows, Node 22.23.2, npm 10.9.8. Thiếu `ui.guided2d.progress` đã tái hiện ở baseline. ADB không có thiết bị kết nối. | Đang ghi bằng chứng |
| MI-02 | — | Chưa chạy | — | TODO |
| MI-03 | — | Chưa chạy | — | TODO |
| MI-04 | — | Chưa chạy | — | TODO |
| MI-05 | — | Chưa chạy | — | TODO |
| MI-06 | — | Chưa chạy | — | TODO |
| MI-07 | — | Chưa chạy | — | TODO |
| MI-08 | — | Chưa chạy | — | TODO |
| MI-09 | — | Chưa chạy | — | TODO |
| MI-10 | — | Chưa chạy | — | TODO |
| MI-11 | — | Chưa chạy | — | TODO |
| MI-12 | — | Chưa chạy | — | TODO |
| MI-13 | — | Chưa chạy | — | TODO |

## Bàn giao / Definition of Done

- [ ] Đối chiếu đầy đủ tiêu chí mục 7 của Plan; inventory key đã hoàn thành, test guard bao phủ mọi file migrate.
- [ ] Đủ sáu locale trong phạm vi, seed/CMS fallback rõ, dữ liệu và audio đúng; không đổi report payload, route, gallery, query/cache logic hay 3D/AR.
- [ ] Mọi commit có test tương ứng, diff sạch, không có secret, `.env`, artifacts hoặc generated files ngoài phạm vi; checkpoint no-op có lý do.
- [ ] Ghi kết quả CI/QA, thiết bị thật, môi trường seed chưa có nếu thiếu. Chưa claim đã nghiệm thu E14-03 hoặc toàn app.
- [ ] Bàn giao cho người dùng review; title PR dự kiến `feat(mob): complete visitor localization across content screens [MOB-E10]`; không tự push/merge.

**Các quyết định cần người review:** CMS-first và VI fallback khi cold offline; EN-only audio có thể nghe bản duy nhất kèm notice; override track reset khi app locale/exhibit đổi; audio file cache để PR Detail/Media. Đây là các lựa chọn của kế hoạch, không phải chức năng đã xác minh chạy thật.
