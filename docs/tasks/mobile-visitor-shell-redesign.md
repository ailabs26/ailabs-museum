# Danh sách công việc — Mobile Search, Settings & Bottom Navigation Redesign (TV3)

- **Trạng thái:** Đã triển khai và kiểm thử local trên project ổ D. Native, CMS staging và review TV1/TV2 còn chờ.
- **Nhánh:** `feat/mob-visitor-shell-redesign` → `dev`.
- **Baseline khảo sát:** `e9d23dcfce030c23dff599caf1939d0534b3af6f` (#260, 10/12/2026). Backend/Frontend/Mobile CI thành công khi khảo sát, Frontend E2E đang chạy. Fetch lại trước khi thực hiện.
- **Plan:** [mobile-visitor-shell-redesign-plan.md](../plans/mobile-visitor-shell-redesign-plan.md).
- **Đặc tả:** [PUBLIC_PORTAL_DESIGN.md](../architecture/fe/PUBLIC_PORTAL_DESIGN.md), [Mobile i18n](mobile-visitor-i18n.md), [Catalogue](mobile-catalogue-redesign.md), [Homepage](mobile-homepage-redesign.md), [Detail](mobile-exhibit-detail-redesign.md).
- **WBS:** Liên quan TV3 E4, E2, E10; Search theo comment route, không tự gán SP mới. Review chéo TV1 E1-03 (Tabs) và TV2 E12-04 (Storage UI).

## 1. Phạm vi và mục tiêu

Hoàn thiện Search công khai phân trang, Settings với các chức năng thật đã có, và bốn Bottom Tab có icon. Dùng `catalogueTheme`, `I18nProvider`, API GET `/rooms/search`, room list cache và Expo Router Tabs hiện có. Chỉ thêm trực tiếp package Ionicons đã có trong lockfile sau kiểm tra SDK; backend chỉ seed UI/test guard. Search không lưu keyword xuống đĩa, không tự tải detail hàng loạt. Settings không thay cache infrastructure, theme/reduced motion theo hệ điều hành, xóa dữ liệu có xác nhận.

**Ngoài phạm vi:** API/schema/DB/backend runtime, Web Frontend, global theme, auth, 3D/AR, native linking framework, offline audio MD-08, Maestro harness/E2E E14-03, release, đổi cache policy, theme switch thủ công, push/merge. TV1/TV2 review UI tương ứng, không chuyển ownership. Mọi số đo/QA dưới đây là tiêu chí phải kiểm chứng, chưa có kết quả.

## 2. Bảng checkpoint và commit đề xuất

| ID | Nội dung | Commit | Trạng thái |
|---|---|---|---|
| MP-01 | Baseline và inventory | `docs(mob): plan visitor shell redesign` | PASS |
| MP-02 | Shared Icons | `feat(mob): introduce shared visitor icons with local font fallback` | PASS, SDK CHECK CÓ CẢNH BÁO BASELINE |
| MP-03 | Bottom Tab Redesign | `feat(mob): style visitor bottom tabs with accessible icons` | PENDING_TV1 / PENDING_DEVICE |
| MP-04 | Search API và DTO validation | `feat(mob): consume validated public exhibit search API` | PASS |
| MP-05 | Search Query & Debounce | `feat(mob): manage debounced search queries without persistent history` | PASS |
| MP-06 | Search Screen Layout và vertical slice | `feat(mob): replace search placeholder with functional editorial search` | PASS |
| MP-07 | Room Filter | `feat(mob): add published room filters to exhibit search` | PASS |
| MP-08 | Search Result Card | `feat(mob): present published exhibit search results with editorial cards` | PASS |
| MP-09 | Pagination và Navigation | `feat(mob): paginate search and resolve exhibit destinations safely` | PASS |
| MP-10 | Search Feedback States | `fix(mob): isolate search loading errors and offline results` | PASS |
| MP-11 | Settings Layout | `feat(mob): organize settings with heritage editorial sections` | PASS |
| MP-12 | Language Settings Redesign | `feat(mob): refine language selection with accessible editorial radios` | PASS |
| MP-13 | Storage Settings Redesign | `feat(mob): localize cache management while preserving storage operations` | PENDING_TV2 |
| MP-14 | Appearance và Accessibility Settings | `feat(mob): display system appearance and reduced motion settings` | PASS WEB/JEST |
| MP-15 | About Application | `feat(mob): present truthful application information in settings` | PASS |
| MP-16 | Localization, Dark Mode và Accessibility | `fix(mob): harden visitor shell localization and accessibility` | PASS WEB/JEST |
| MP-17 | Regression và Performance | `test(mob): verify visitor shell navigation query and cache budgets` | PASS |
| MP-18 | Visual QA và Handoff | `docs(mob): record visitor shell redesign verification evidence` | BÀN GIAO LOCAL |

Mỗi checkpoint code+test+seed (nếu có) trong cùng commit buildable. Nếu phải gộp các slice phụ thuộc, ghi mapping ID→SHA thật; nếu baseline đã đạt, ghi no-op và lý do, không tạo commit rỗng. Các ID chỉ dùng nội bộ tài liệu, không dùng số PR trong branch/tên file.

## 3. Checklist triển khai

### MP-01 — Baseline và inventory

- [x] Test/đối chiếu: Kiểm `git status`, diff và baseline typecheck/lint/Jest/seed; ghi fail/skip thật.
- [x] Thực hiện phần `MP-01` trong Plan, bảo toàn contract: SHA baseline thật, inventory, ledger.
- [x] Gate: `git fetch origin dev; git rev-parse origin/dev; git status --short; mobile npm run typecheck, npm run lint, npm test -- --runInBand; BE npm run test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `docs(mob): plan visitor shell redesign` (hoặc ghi mapping/no-op).

### MP-02 — Shared Icons

- [ ] Test/đối chiếu: Font chưa load/reject → không tofu, label của parent vẫn hiển thị; load đúng một lần, decorative icon không tạo accessible target; mapping 4 tab đúng outline/filled.
- [x] Thực hiện phần `MP-02` trong Plan, bảo toàn contract: VisitorIcon({name,size=24,color,focused?}) với union tên glyph; font readiness nội bộ.
- [ ] Gate: `src/components/ui/VisitorIcon.test.tsx; npx expo install --check; npm ls @expo/vector-icons`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): introduce shared visitor icons with local font fallback` (hoặc ghi mapping/no-op).

### MP-03 — Bottom Tab Redesign

- [ ] Test/đối chiếu: 4 screen names đúng thứ tự, label theo locale, selected icon đổi theo focused, theme dark/light đúng; chuyển locale không remount; font fallback vẫn bấm được. Kiểm safe-area/keyboard và label dài trên Web.
- [x] Thực hiện phần `MP-03` trong Plan, bảo toàn contract: 4 tab icon/label/active state, navigation giữ nguyên.
- [ ] Gate: `src/features/navigation/VisitorTabs.test.tsx; kiểm Web 320/390/768dp, keyboard Tab/Enter và back`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): style visitor bottom tabs with accessible icons` (hoặc ghi mapping/no-op).

### MP-04 — Search API và DTO validation

- [x] Test/đối chiếu: Request q tiếng Việt, %/_ và CJK được encode, lang/roomId/page/pageSize đúng; no roomId khi null; signal truyền nguyên. Reject envelope sai/UUID/meta/page sai/room mismatch; strip model/audio, image lỗi→null, name/description giữ server locale.
- [x] Thực hiện phần `MP-04` trong Plan, bảo toàn contract: SearchParams, SearchItem, SearchPage, searchExhibits(params,page,signal).
- [x] Gate: `src/features/search/search-api.test.ts; đối chiếu public-search.contract.spec.ts`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): consume validated public exhibit search API` (hoặc ghi mapping/no-op).

### MP-05 — Search Query & Debounce

- [x] Test/đối chiếu: Fake timers 299ms=0 request, 300ms=1; blank=0; 1 ký tự CJK hợp lệ; clear/submit/blur đúng; A→B deferred trả ngược không hiện A; đổi lang/filter key mới, no keepPreviousData; meta.persist=false, gcTime 120000; restore chặn fetch.
- [x] Thực hiện phần `MP-05` trong Plan, bảo toàn contract: useExhibitSearch({locale,roomId,focused}): raw,setRaw,commit,clear,committed,isDebouncing,query,items,loadMore.
- [x] Gate: `src/features/search/useExhibitSearch.test.tsx`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): manage debounced search queries without persistent history` (hoặc ghi mapping/no-op).

### MP-06 — Search Screen Layout và vertical slice

- [x] Test/đối chiếu: Nhập q → đúng kết quả, count từ meta; clear về idle; tap result có room đúng → push Detail; blank không request; input label/clear và keyboard submit; 320dp không cắt chữ.
- [x] Thực hiện phần `MP-06` trong Plan, bảo toàn contract: SearchScreen() với input, clear, list kết quả text, điều hướng theo room map.
- [x] Gate: `src/features/search/SearchScreen.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): replace search placeholder with functional editorial search` (hoặc ghi mapping/no-op).

### MP-07 — Room Filter

- [x] Test/đối chiếu: All→room UUID gọi API filter, không fetch room detail; chọn cùng filter không refetch vô ích; đổi locale giữ filter/raw; list pending/error không reset; authoritative list thiếu room đã chọn→all; không giả tên phòng.
- [x] Thực hiện phần `MP-07` trong Plan, bảo toàn contract: SearchRoomFilter({rooms,selectedRoomId,onSelect,onRetry?,status}).
- [x] Gate: `src/features/search/SearchRoomFilter.test.tsx; src/features/search/useExhibitSearch.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): add published room filters to exhibit search` (hoặc ghi mapping/no-op).

### MP-08 — Search Result Card

- [x] Test/đối chiếu: Card giữ ảnh 4:3 contain, ảnh null/404 placeholder không đổi kích thước; đổi id/url reset lỗi, recyclingKey đúng; không đọc trùng ảnh/label; tên dài 2× vẫn đọc; không room name giả.
- [x] Thực hiện phần `MP-08` trong Plan, bảo toàn contract: SearchResultCard({item,roomName?,onSelect:()=>void,disabled?}).
- [x] Gate: `src/features/search/SearchResultCard.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): present published exhibit search results with editorial cards` (hoặc ghi mapping/no-op).

### MP-09 — Pagination và Navigation

- [x] Test/đối chiếu: Page 1/2/3, duplicate ID và empty mapped page có total: next theo meta, dedupe giữ thứ tự, double tap 1 request, page N lỗi giữ list/retry N. Room known push đúng slug/id; missing room lookup click-only; mismatch/404/offline không push; late lookup sau clear/blur không push.
- [x] Thực hiện phần `MP-09` trong Plan, bảo toàn contract: loadMore() guard, useSearchNavigation({rooms,identity,focused}), openExhibit(item).
- [x] Gate: `src/features/search/useExhibitSearch.test.tsx; src/features/search/useSearchNavigation.test.tsx; src/features/search/SearchScreen.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): paginate search and resolve exhibit destinations safely` (hoặc ghi mapping/no-op).

### MP-10 — Search Feedback States

- [x] Test/đối chiếu: Blank/restore/offline/pending/error/empty/ready; stale exact-key data giữ khi refresh lỗi, keyword mới không render stale; next-page error giữ cards; 429 không retry spam; offline cache RAM exact-key đọc được, miss không fetch; retry list/search tách.
- [x] Thực hiện phần `MP-10` trong Plan, bảo toàn contract: getSearchStatus({raw,committed,isRestoring,online,query}): idle|debouncing|loading|offline|error|empty|ready.
- [x] Gate: `src/features/search/searchStatus.test.ts; src/features/search/SearchScreen.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `fix(mob): isolate search loading errors and offline results` (hoặc ghi mapping/no-op).

### MP-11 — Settings Layout

- [x] Test/đối chiếu: Màn Settings có 2 nhóm chức năng cũ, tiêu đề dịch, scroll/safe area; không thay provider/clearStorage; bỏ text debug production; không placeholder controls.
- [x] Thực hiện phần `MP-11` trong Plan, bảo toàn contract: SettingsSection({title,icon,children}), SettingsScreen().
- [x] Gate: `src/features/settings/SettingsScreen.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): organize settings with heritage editorial sections` (hoặc ghi mapping/no-op).

### MP-12 — Language Settings Redesign

- [x] Test/đối chiếu: 6 radio, đúng 1 checked, chọn English lưu en vào locale storage, runtime labels đổi, không reset search raw/filter/tab; selected no-op; focus 48dp.
- [x] Thực hiện phần `MP-12` trong Plan, bảo toàn contract: LanguageSettings giữ export và setLocale hiện có.
- [x] Gate: `src/features/settings/LanguageSettings.test.tsx; src/features/settings/SettingsScreen.test.tsx; BE test:seed nếu đổi key`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): refine language selection with accessible editorial radios` (hoặc ghi mapping/no-op).

### MP-13 — Storage Settings Redesign

- [ ] Test/đối chiếu: Confirm/Hủy từng loại, clear all offline không treo, 4 nhóm, session và persist:false giữ; ảnh/null usage không 0 B; one group reject báo đúng group, nhóm khác tiếp tục; double confirm 1 batch; locale đổi giữ target/result dịch mới; refresh stale/unmount guard; search không tính vào catalogue.
- [x] Thực hiện phần `MP-13` trong Plan, bảo toàn contract: StorageSettings giữ export; formatStorageBytes(bytes,locale):string; typed result target/failedGroups.
- [ ] Gate: `src/features/settings/StorageSettings.test.tsx; src/features/settings/formatStorageBytes.test.ts; BE test:seed; review TV2`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): localize cache management while preserving storage operations` (hoặc ghi mapping/no-op).

### MP-14 — Appearance và Accessibility Settings

- [x] Test/đối chiếu: Light/dark và reduced motion true/false đúng; khi native hook đổi thì text đổi; không switch/onPress giả; không ghi storage hoặc đổi global theme.
- [x] Thực hiện phần `MP-14` trong Plan, bảo toàn contract: AppearanceSettings() chỉ đọc trạng thái hệ điều hành.
- [x] Gate: `src/features/settings/AppearanceSettings.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): display system appearance and reduced motion settings` (hoặc ghi mapping/no-op).

### MP-15 — About Application

- [x] Test/đối chiếu: Version thật 0.1.0 khi config trả giá trị đó; version null→unknown; dev có env, staging/production không có debug; không render API URL/DSN/token; không link giả.
- [x] Thực hiện phần `MP-15` trong Plan, bảo toàn contract: AboutSettings().
- [x] Gate: `src/features/settings/AboutSettings.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [x] Review diff và commit `feat(mob): present truthful application information in settings` (hoặc ghi mapping/no-op).

### MP-16 — Localization, Dark Mode và Accessibility

- [ ] Test/đối chiếu: 6 locale mounted với CMS override/fallback, placeholder params khớp; locale change search lang đúng, giữ raw/filter; tab label dài 320dp/2× không clip; dark contrast; storage result đổi locale; keyboard focus; icon load error không che label.
- [x] Thực hiện phần `MP-16` trong Plan, bảo toàn contract: UI đủ 6 locale, touch/focus/contrast, no clipping.
- [ ] Gate: `src/features/search/SearchScreen.test.tsx; src/features/navigation/VisitorTabs.test.tsx; src/features/settings/SettingsScreen.test.tsx; BE test:seed; Web QA`; ghi command thực và kết quả.
- [x] Review diff và commit `fix(mob): harden visitor shell localization and accessibility` (hoặc ghi mapping/no-op).

### MP-17 — Regression và Performance

- [x] Test/đối chiếu: Home→Rooms→Search→Detail→Back giữ query/filter/scroll hợp lý; Settings đổi locale rồi về Search; 150 items phân trang 12, 0 detail fan-out; no GLB/audio trước Detail; cache persist:false; 4 tab vẫn route đúng; clear cache không xóa session; bundle <=4 MiB mỗi platform.
- [x] Thực hiện phần `MP-17` trong Plan, bảo toàn contract: Integration regression và evidence hiệu năng.
- [x] Gate: `src/features/search/visitor-shell-regression.test.tsx; full quality gates §9`; ghi command thực và kết quả.
- [x] Review diff và commit `test(mob): verify visitor shell navigation query and cache budgets` (hoặc ghi mapping/no-op).

### MP-18 — Visual QA và Handoff

- [ ] Test/đối chiếu: Kiểm AC-01–18, ảnh/trace thật, review diff, không đánh dấu native/seed/TV2 pass khi thiếu evidence.
- [x] Thực hiện phần `MP-18` trong Plan, bảo toàn contract: Ledger thật, PR title/description, blockers.
- [ ] Gate: `git diff origin/dev...HEAD --stat; git diff --check; git status --short; quality gates §9, QA matrix`; ghi command thực và kết quả.
- [x] Review diff và commit `docs(mob): record visitor shell redesign verification evidence` (hoặc ghi mapping/no-op).

## 4. Ma trận nghiệm thu

| ID | Kết quả cần đạt | Checkpoint | Evidence |
|---|---|---|---|
| AC-01 | Baseline và branch xác thực, scoped, tài liệu khớp | MP-01/18 | Fetch trước và sau triển khai cùng `e9d23dc`, đối chiếu CI #260 và log commit. |
| AC-02 | Font icon local, fallback không chặn tab, chỉ dependency đã có | MP-02 | Ionicons 14.0.4, Jest readiness/reject; asset local kiểm SHA-256 trong hai export. |
| AC-03 | 4 tab đúng route/order, icon active/inactive, safe area, giữ back/state | MP-03 | Jest tab; Chrome thử bốn tab, Tab/Enter và Back. Native insets và TV1 còn chờ. |
| AC-04 | API đúng q/roomId/lang/page/pageSize=12, validate meta và projection | MP-04 | 7 test Mobile API, 9 test HTTP/service Backend, request live 200 đã xác nhận meta. |
| AC-05 | Debounce 300ms, clear/blur cancel, 0 request blank, không persist/history | MP-05 | Jest fake timers 299/300 ms, clear/blur, 0 request keyword rỗng, guard restore và chính sách RAM. |
| AC-06 | Search thật từ tab, input/clear/count, no placeholder CTA | MP-06 | Jest UI và Chrome fixture. Live Expo Web hiển thị 37 kết quả, trang đầu 12 item. |
| AC-07 | Room filter server-side, phòng đổi/lỗi xử lý đúng, không fan-out | MP-07 | Chrome request chứa roomId thật từ room list. Jest kiểm All/room selection và fallback khi list lỗi. |
| AC-08 | Result card contain 4:3, placeholder/identity, room metadata thật | MP-08 | Jest ảnh contain 4:3, lỗi ảnh giữ khung, id mới tải lại, Web có ảnh data thật và placeholder fixture. |
| AC-09 | Page theo meta, dedupe, retry page, route đúng, stale lookup không push | MP-09 | Jest fixture 150 item, retry page đúng và bỏ duplicate; Chrome mở Detail rồi Back; test location stale. |
| AC-10 | Idle/loading/empty/error/offline/stale phân biệt, không render kết quả sai key | MP-10 | Jest status/refresh; Browser và test fixture xác nhận cooldown không thể bypass bằng refocus hoặc load more. |
| AC-11 | Settings editorial nhóm card, giữ chức năng và provider | MP-11 | Jest settings group; Chrome light/dark có đầy đủ nhóm và tiêu đề dịch. |
| AC-12 | 6 radio locale, lưu và đổi runtime không reset tab/search | MP-12 | Jest locale storage và sáu radio; Chrome đổi locale sang English vẫn giữ keyword và roomId. |
| AC-13 | Xóa cache xác nhận, một batch, lỗi từng loại, session giữ, usage thật | MP-13 | Jest confirm/hủy, failure, busy, count/session. Chrome confirm/hủy cache; review TV2 và disk native còn chờ. |
| AC-14 | Theme/reduced motion read-only đúng OS, không switch giả | MP-14 | Jest OS appearance/reduced motion; dark/light trên Chrome. Thay đổi hệ điều hành native còn chờ. |
| AC-15 | Version thật, không debug production hoặc leak config | MP-15 | Jest version thật và fallback; env chỉ hiển thị ở dev, kiểm nội dung production/staging qua fixture. |
| AC-16 | 6 locale, Light/Dark, focus/touch 48dp, 320–768dp, fontScale 1/1.3/2 | MP-16 | Chrome 12 cấu hình, sáu locale × hai theme, 320–768 px và landscape; seed guard. Native fontScale 1/1.3/2, TalkBack/VoiceOver còn chờ. |
| AC-17 | Regression flow, request bound, no media trước Detail, bundle ≤4 MiB | MP-17 | Jest + Chrome fixture giữ navigation/filter/locale, 0 tải media trước Detail, 12 item/page, Hermes dưới 4 MiB. |
| AC-18 | Evidence đầy đủ, review owner, native/CMS pending đúng, không push | MP-18 | Ledger, ảnh thật Expo Web và trace fixture. Native, CMS staging, review TV1/TV2 chưa có chứng nhận. |

## 5. Ma trận QA

| Môi trường | Kịch bản | Bằng chứng cần lưu | Trạng thái |
|---|---|---|---|
| Expo Web Chromium | 320/360/390/430/768 px, light/dark, 6 locale, portrait/landscape, Tab/Enter/Back; 4 tab, icon font, search clear/filter/load more, report navigation; Settings confirm/cancel/locale | Screenshot thật, trace request, log console, ghi viewport | PASS fixture (Chrome 12 cấu hình, viewport 320/360/390/430/768 px, light/dark, VI/EN/FR/ZH/KO/JA, một viewport landscape). Có ảnh, trace và 0 pageerror. |
| API dev/local được phép | Search có/không kết quả, roomId, lang, 12/page, public location fallback, 429/404 qua fixture; không nạp GLB/audio trước Detail | Request trace đã lược secrets, fixture tách live | PASS API live localhost:3001 chỉ đọc và contract fixture. Expo Web localhost:8081 nhận HTTP 200, 12 item trang đầu trên tổng 37. |
| Jest / RNTL | Fake timers, A/B out-of-order, blur, pagination, meta, cache restore, Storage failure/double confirm, search không persist, i18n | Exit code + pass/fail/skip theo SHA | PASS, xem số liệu cuối tại MP-17. |
| Android emulator | 360/430dp, soft keyboard, system back, tab selected, safe area, font tải local, dark/light, cache clear local test | Build/OS, video/log | PENDING_DEVICE |
| Android/iOS thật | Font scale 1/1.3/2, TalkBack/VoiceOver, notch/home indicator, offline, theme/reduced motion thay đổi, RAM/scroll/startup | Thiết bị, OS, dataset, trace | PENDING_DEVICE |
| TV1 review | Tab names/route/back, safe area, font SDK | Review link hoặc ghi chú, SHA | PENDING_TV1 |
| TV2 review | Storage presentation giữ 4 nhóm, count, confirm, allSettled, session, file cache, offline; không đổi service | Review link hoặc ghi chú, SHA | PENDING_TV2 |
| CMS dev/staging được phép | Key mới VI/EN/FR/ZH/KO/JA, params, override, fallback | Seed evidence, response đã lược dữ liệu nhạy cảm | PENDING_ENV |

### Ngân sách và kiểm chứng

| Hạng mục | Mục tiêu | Kết quả thực |
|---|---|---|
| Search keyword rỗng / chưa commit | 0 search request | 0 ở trạng thái idle/blank trong Jest và Chrome fixture. |
| Search keyword hợp lệ | 1 request/page; debounce 300ms; pageSize=12 | 300 ms; pageSize 12, dữ liệu live trả đúng trang. |
| Room summary | Dùng shared query, không fan-out room detail | Chia sẻ useRoomsQuery; không thấy request detail trước thao tác mở hiện vật. |
| Location fallback | 0 trước click; tối đa 1 in-flight khi cần | 0 trước click; một request khi cần; test có xác nhận abort và kết quả trễ. |
| Load more | 1 request mỗi thao tác, không auto tải hết | Jest chống double press, giữ dữ liệu cũ khi page lỗi và retry đúng số trang. |
| Search persistence | meta.persist:false, gcTime 120s, không history disk | RAM exact-key, meta.persist:false, gcTime 120000 ms; không nằm trong snapshot offline. |
| GLB/audio/Canvas tại Search/Settings | 0 tự tải/khởi tạo | 0 request GLB/audio trước Detail trong Chrome fixture. Không mount 3D trong Search/Settings. |
| Ionicons | Local font, direct package đã resolve; ghi asset bytes riêng | Package direct và transitive resolve 14.0.4; font 442.604 byte được kiểm hash trong mỗi export. |
| Hermes JS Android/iOS | ≤4 MiB mỗi platform | Android 3.812.784 byte, iOS 3.814.332 byte; giới hạn mỗi nền tảng 4.194.304 byte. |

## 6. Quality gates

```bash
cd mobile
npm run typecheck
npm run lint
npm test -- --runInBand
npx expo install --check
npm run perf:bundle
cd ../back-end
npm run typecheck
npm run lint
npm run build
npm run test:seed
cd ../front-end
npm test -- tests/public-ui-translations.spec.ts
cd ..
git diff origin/dev...HEAD --stat
git diff --check
git status --short
```

Dùng command đúng script repo. Ghi timeout/lỗi baseline, không bỏ test để báo pass. Nếu Windows perf script lỗi ENOENT, ghi failure và export trực tiếp theo Plan. Ghi số byte thật của Hermes và icon font. Không dùng ledger #260 làm kết quả mới. Không tuyên bố seed đã lên CMS khi mới chạy unit test.

## 7. Evidence ledger

| Checkpoint | SHA thực / no-op | Lệnh + exit code + kết quả | Bằng chứng / blocker | Trạng thái |
|---|---|---|---|---|
| MP-01 | `c6e6317` | Fetch `origin/dev` tại `e9d23dc`; Mobile typecheck/lint/Jest exit 0 (611 pass, 2 skip); `test:seed` exit 0 (16 pass). | Checkout trực tiếp ổ D. Bốn job baseline Backend, Frontend, E2E và Mobile đều pass. [CI #260](https://github.com/ailabs26/ailabs-museum/actions/runs/48351741328) | PASS |
| MP-02 | `668c0fe` | `VisitorIcon.test.tsx` exit 0; `npx expo install @expo/vector-icons` exit 0; `npm ls @expo/vector-icons` xác nhận 14.0.4. | `expo install --check` exit 1 vì `eslint-config-expo@9.2.0` có sẵn ở dev so với `~8.0.1` SDK mong đợi. Ionicons hợp lệ, font local 442.604 byte. | PASS, SDK CHECK CÓ CẢNH BÁO BASELINE |
| MP-03 | `2a25182` | `VisitorTabs.test.tsx` exit 0. Chrome xác nhận bốn tab, focus keyboard và thao tác Tab/Enter. | Thứ tự Home → Rooms → Search → Settings và trạng thái selected giữ qua điều hướng. Safe area và scale native còn chờ. | PENDING_TV1 / PENDING_DEVICE |
| MP-04 | `44edb7b` | `search-api.test.ts` exit 0 (7); contract Search/Location backend exit 0 (9). | GET live trả HTTP 200, page 1, pageSize 12, 12 item, total 37. Zod loại model/audio và từ chối meta sai. | PASS |
| MP-05 | `ad71717` | `useExhibitSearch.test.tsx` exit 0. | 299/300 ms, chữ CJK đơn, blur abort, giữ cache RAM; kiểm query metadata và restore. | PASS |
| MP-06 | `c9675ef` | `SearchScreen.test.tsx` exit 0; `test:seed` exit 0. | Kiểm nhập/submit, số đếm theo server, xóa từ khóa, mở Detail và quay lại bằng fixture. | PASS |
| MP-07 | `7f17164` | `SearchRoomFilter.test.tsx`, `SearchScreen.test.tsx`, `test:seed` exit 0. | Filter gửi roomId thật từ danh sách phòng; kiểm qua request trace. Bộ chọn thu gọn ở MP-16. | PASS |
| MP-08 | `1392a32` | `SearchResultCard.test.tsx`, `SearchScreen.test.tsx`, `test:seed` exit 0. | Khung 4:3, ảnh contain, đổi identity phục hồi sau 404, không đoán tên phòng. | PASS |
| MP-09 | `e36ef1a` | `useSearchNavigation.test.tsx`, `SearchScreen.test.tsx`, `useExhibitSearch.test.tsx`, `test:seed` exit 0. | Fixture có trang 1 → 2, giữ khóa điều hướng có thật; lookup trễ hoặc sai ID không push. MP-17 thử thêm trang rỗng và lỗi trang. | PASS |
| MP-10 | `1f321e1` | `searchStatus.test.ts` và `SearchScreen.test.tsx` exit 0 (10); `test:seed` exit 0. | Phân biệt idle, debounce, loading, offline, error, empty và ready. Kiểm cooldown HTTP 429 ở MP-16/17. | PASS |
| MP-11 | `0ce65d6` | `SettingsScreen.test.tsx`, `test:seed` exit 0. | Language và Storage vẫn dùng provider/cache cũ; layout editorial mới. | PASS |
| MP-12 | `06c3f72` | `LanguageSettings.test.tsx` timeout 5 s ở một lần chạy, chạy lại `--testTimeout=20000` exit 0; full Jest timeout mặc định exit 0. | Sáu radio; chỉnh locale lưu qua provider, Browser kiểm giữ keyword và filter khi đổi sang English. | PASS |
| MP-13 | `9443aa5` | `StorageSettings.test.tsx`, `formatStorageBytes.test.ts` exit 0 (8); `test:seed` exit 0. | Xác nhận/hủy, một batch, lỗi từng nhóm, usage không đo được và không đụng session/search RAM. | PENDING_TV2 |
| MP-14 | `f31adbd` | `AppearanceSettings.test.tsx`, `test:seed` exit 0. | Theme và reduced motion phản ánh hệ điều hành; không có điều khiển giả. | PASS WEB/JEST |
| MP-15 | `3d1512a` | `AboutSettings.test.tsx` exit 0 (4); `test:seed` exit 0. | Version thật hoặc trạng thái không xác định; chỉ hiện nhãn môi trường phát triển ở dev. | PASS |
| MP-16 | `3f947f5` | Jest tập trung 7 suite, 10 test exit 0; `test:seed` exit 0 với guard mở rộng. | Đủ seed VI/EN/FR/ZH/KO/JA; focus/disclosure, lỗi font và lỗi 429 khi focus lại có regression. Kiểm native và CMS staging còn chờ. | PASS WEB/JEST |
| MP-17 | `0a6b260` | Full Mobile typecheck/lint/Jest exit 0 (651 pass, 2 skip, 120 suite pass). BE typecheck/lint/build/seed và FE i18n exit 0. | Hermes Android 3.812.784 byte, iOS 3.814.332 byte. Bổ sung history Web sau khi tái hiện Back quay về about:blank. Giữ đúng route và state Search qua Detail/Settings. | PASS |
| MP-18 | Commit tài liệu này | Fetch và `git diff --check`; ma trận và ảnh Expo Web. Review nội bộ hoàn tất. | PENDING_DEVICE, PENDING_ENV, PENDING_TV1, PENDING_TV2. Branch dùng 18 commit local. | BÀN GIAO LOCAL |

## 8. Definition of Done và bàn giao

- [x] Fetch lại `origin/dev`, ghi SHA và CI; branch clean, scoped, không đụng file owner ngoài phạm vi.
- [x] Mỗi AC có bằng chứng thật hoặc blocker rõ; mọi commit đã kiểm test/gate, ledger khớp HEAD.
- [x] Search chạy API public, đúng locale/filter, pagination và navigation; không query rỗng/fan-out, không persist keyword.
- [ ] 4 tab có icon và label, chuyển tab/back đúng, không remount locale; kiểm font asset/SDK và safe area.
- [ ] Settings giữ các chức năng thật; xác nhận xóa cache, giữ session, partial error, không giả theme switch/usage; TV1/TV2 review được ghi rõ.
- [x] 6 locale seed đầy đủ, guard pass, CMS staging ghi pending nếu chưa seed.
- [x] Quality gates và Expo Web QA thực; Native QA chỉ pass nếu đã chạy thiết bị thật/emulator đúng yêu cầu. Không dùng mock làm screenshot thực.
- [x] Không tự xử lý Audio Offline MD-08 hoặc E14 Maestro trong PR này, không push/merge khi chưa yêu cầu.
- [x] Chuẩn bị PR title/description theo diff và số đo thực, không lấy số liệu dự kiến làm kết quả.

**PR Title:** `feat(mob): complete visitor search, settings and bottom navigation redesign`

**PR scope:** Search, Settings, Bottom Tab, icon dependency trực tiếp, translation seeds, tests/docs. Sau merge: Deep Link, Helper Parity, Visitor E2E; Audio Offline chờ TV2. Web On-demand Viewer tiếp tục hoãn.


### Kết quả quality gate và phạm vi QA

- Code đã kiểm tại `0a6b260`. Mobile `npm run typecheck`, `npm run lint`, `npm test -- --runInBand` đều exit 0. Jest pass 651, skip 2 từ baseline, tổng 120 suite pass.
- Backend `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:seed` đều exit 0. Seed pass 16 và contract Search/Location pass 9. Frontend `npm test -- tests/public-ui-translations.spec.ts` pass 22.
- Windows `npm run perf:bundle` exit 1 do `spawnSync npx ENOENT`. Lần export đầu cũng báo thiếu `EXPO_PUBLIC_API_URL`. Chạy lại `npx expo export --platform <android|ios> --dump-sourcemap --output-dir <temp> --max-workers 2` với `APP_ENV=development` và API local 3001 cấp trong tiến trình. Hai export exit 0 và cùng dưới 4 MiB. Font 442.604 byte được đối chiếu SHA-256 trong từng bộ asset.
- Chrome dùng Expo Web thật tại localhost:8081. Fixture phục vụ CMS và public API, phủ sáu locale ở cả hai theme. Trace `visitor-shell-fixture-trace.zip`, số liệu `fixture-results.json` và 24 ảnh Search/Settings được lưu ngoài checkout. Chuỗi Search → Detail → Back → Settings → đổi locale → Home → Rooms → Search pass, gồm Tab/Enter, giữ keyword/filter, load more và xác nhận/hủy xóa cache. Ảnh live `live-390-search.png` dùng API local chỉ đọc.
- Bộ chọn phòng thu gọn với danh sách cuộn để kết quả vẫn xuất hiện sớm khi có nhiều phòng. Web dùng lịch sử các tab đã ghé để thao tác đến Home từ liên kết Search đi tới đúng route. Hành vi Web được tái hiện trước khi sửa và xác minh lại bằng Chrome.
- `PENDING_DEVICE` vì ADB trả danh sách rỗng và máy thiếu Android emulator. Chưa đo cold start native, insets, font scale 1/1.3/2, VoiceOver và TalkBack. `PENDING_ENV` dành cho seed CMS staging. `PENDING_TV1`/ `PENDING_TV2` dành cho review Navigation và Storage.

### Mô tả PR dự kiến

- Thêm Search hiện vật công khai với bộ lọc phòng, phân trang, hủy request cũ và điều hướng Detail.
- Cập nhật bốn tab và Settings, giữ các thao tác ngôn ngữ và cache hiện có. Thêm chuỗi UI cho sáu locale.
- Đính kèm kết quả test, Expo Web và số đo Hermes. Nghiệm thu native, CMS staging và review owner theo các mục pending ở trên.
