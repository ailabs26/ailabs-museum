# Danh sách công việc — Mobile Search, Settings & Bottom Navigation Redesign (TV3)

- **Trạng thái:** Đang triển khai trên project ổ D.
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
| MP-01 | Baseline và inventory | `docs(mob): plan visitor shell redesign` | TODO |
| MP-02 | Shared Icons | `feat(mob): introduce shared visitor icons with local font fallback` | TODO |
| MP-03 | Bottom Tab Redesign | `feat(mob): style visitor bottom tabs with accessible icons` | TODO |
| MP-04 | Search API và DTO validation | `feat(mob): consume validated public exhibit search API` | TODO |
| MP-05 | Search Query & Debounce | `feat(mob): manage debounced search queries without persistent history` | TODO |
| MP-06 | Search Screen Layout và vertical slice | `feat(mob): replace search placeholder with functional editorial search` | TODO |
| MP-07 | Room Filter | `feat(mob): add published room filters to exhibit search` | TODO |
| MP-08 | Search Result Card | `feat(mob): present published exhibit search results with editorial cards` | TODO |
| MP-09 | Pagination và Navigation | `feat(mob): paginate search and resolve exhibit destinations safely` | TODO |
| MP-10 | Search Feedback States | `fix(mob): isolate search loading errors and offline results` | TODO |
| MP-11 | Settings Layout | `feat(mob): organize settings with heritage editorial sections` | TODO |
| MP-12 | Language Settings Redesign | `feat(mob): refine language selection with accessible editorial radios` | TODO |
| MP-13 | Storage Settings Redesign | `feat(mob): localize cache management while preserving storage operations` | TODO |
| MP-14 | Appearance và Accessibility Settings | `feat(mob): display system appearance and reduced motion settings` | TODO |
| MP-15 | About Application | `feat(mob): present truthful application information in settings` | TODO |
| MP-16 | Localization, Dark Mode và Accessibility | `fix(mob): harden visitor shell localization and accessibility` | TODO |
| MP-17 | Regression và Performance | `test(mob): verify visitor shell navigation query and cache budgets` | TODO |
| MP-18 | Visual QA và Handoff | `docs(mob): record visitor shell redesign verification evidence` | TODO |

Mỗi checkpoint code+test+seed (nếu có) trong cùng commit buildable. Nếu phải gộp các slice phụ thuộc, ghi mapping ID→SHA thật; nếu baseline đã đạt, ghi no-op và lý do, không tạo commit rỗng. Các ID chỉ dùng nội bộ tài liệu, không dùng số PR trong branch/tên file.

## 3. Checklist triển khai

### MP-01 — Baseline và inventory

- [ ] Test/đối chiếu: Kiểm `git status`, diff và baseline typecheck/lint/Jest/seed; ghi fail/skip thật.
- [ ] Thực hiện phần `MP-01` trong Plan, bảo toàn contract: SHA baseline thật, inventory, ledger.
- [ ] Gate: `git fetch origin dev; git rev-parse origin/dev; git status --short; mobile npm run typecheck, npm run lint, npm test -- --runInBand; BE npm run test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `docs(mob): plan visitor shell redesign` (hoặc ghi mapping/no-op).

### MP-02 — Shared Icons

- [ ] Test/đối chiếu: Font chưa load/reject → không tofu, label của parent vẫn hiển thị; load đúng một lần, decorative icon không tạo accessible target; mapping 4 tab đúng outline/filled.
- [ ] Thực hiện phần `MP-02` trong Plan, bảo toàn contract: VisitorIcon({name,size=24,color,focused?}) với union tên glyph; font readiness nội bộ.
- [ ] Gate: `src/components/ui/VisitorIcon.test.tsx; npx expo install --check; npm ls @expo/vector-icons`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): introduce shared visitor icons with local font fallback` (hoặc ghi mapping/no-op).

### MP-03 — Bottom Tab Redesign

- [ ] Test/đối chiếu: 4 screen names đúng thứ tự, label theo locale, selected icon đổi theo focused, theme dark/light đúng; chuyển locale không remount; font fallback vẫn bấm được. Kiểm safe-area/keyboard và label dài trên Web.
- [ ] Thực hiện phần `MP-03` trong Plan, bảo toàn contract: 4 tab icon/label/active state, navigation giữ nguyên.
- [ ] Gate: `src/features/navigation/VisitorTabs.test.tsx; kiểm Web 320/390/768dp, keyboard Tab/Enter và back`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): style visitor bottom tabs with accessible icons` (hoặc ghi mapping/no-op).

### MP-04 — Search API và DTO validation

- [ ] Test/đối chiếu: Request q tiếng Việt, %/_ và CJK được encode, lang/roomId/page/pageSize đúng; no roomId khi null; signal truyền nguyên. Reject envelope sai/UUID/meta/page sai/room mismatch; strip model/audio, image lỗi→null, name/description giữ server locale.
- [ ] Thực hiện phần `MP-04` trong Plan, bảo toàn contract: SearchParams, SearchItem, SearchPage, searchExhibits(params,page,signal).
- [ ] Gate: `src/features/search/search-api.test.ts; đối chiếu public-search.contract.spec.ts`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): consume validated public exhibit search API` (hoặc ghi mapping/no-op).

### MP-05 — Search Query & Debounce

- [ ] Test/đối chiếu: Fake timers 299ms=0 request, 300ms=1; blank=0; 1 ký tự CJK hợp lệ; clear/submit/blur đúng; A→B deferred trả ngược không hiện A; đổi lang/filter key mới, no keepPreviousData; meta.persist=false, gcTime 120000; restore chặn fetch.
- [ ] Thực hiện phần `MP-05` trong Plan, bảo toàn contract: useExhibitSearch({locale,roomId,focused}): raw,setRaw,commit,clear,committed,isDebouncing,query,items,loadMore.
- [ ] Gate: `src/features/search/useExhibitSearch.test.tsx`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): manage debounced search queries without persistent history` (hoặc ghi mapping/no-op).

### MP-06 — Search Screen Layout và vertical slice

- [ ] Test/đối chiếu: Nhập q → đúng kết quả, count từ meta; clear về idle; tap result có room đúng → push Detail; blank không request; input label/clear và keyboard submit; 320dp không cắt chữ.
- [ ] Thực hiện phần `MP-06` trong Plan, bảo toàn contract: SearchScreen() với input, clear, list kết quả text, điều hướng theo room map.
- [ ] Gate: `src/features/search/SearchScreen.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): replace search placeholder with functional editorial search` (hoặc ghi mapping/no-op).

### MP-07 — Room Filter

- [ ] Test/đối chiếu: All→room UUID gọi API filter, không fetch room detail; chọn cùng filter không refetch vô ích; đổi locale giữ filter/raw; list pending/error không reset; authoritative list thiếu room đã chọn→all; không giả tên phòng.
- [ ] Thực hiện phần `MP-07` trong Plan, bảo toàn contract: SearchRoomFilter({rooms,selectedRoomId,onSelect,onRetry?,status}).
- [ ] Gate: `src/features/search/SearchRoomFilter.test.tsx; src/features/search/useExhibitSearch.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): add published room filters to exhibit search` (hoặc ghi mapping/no-op).

### MP-08 — Search Result Card

- [ ] Test/đối chiếu: Card giữ ảnh 4:3 contain, ảnh null/404 placeholder không đổi kích thước; đổi id/url reset lỗi, recyclingKey đúng; không đọc trùng ảnh/label; tên dài 2× vẫn đọc; không room name giả.
- [ ] Thực hiện phần `MP-08` trong Plan, bảo toàn contract: SearchResultCard({item,roomName?,onSelect:()=>void,disabled?}).
- [ ] Gate: `src/features/search/SearchResultCard.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): present published exhibit search results with editorial cards` (hoặc ghi mapping/no-op).

### MP-09 — Pagination và Navigation

- [ ] Test/đối chiếu: Page 1/2/3, duplicate ID và empty mapped page có total: next theo meta, dedupe giữ thứ tự, double tap 1 request, page N lỗi giữ list/retry N. Room known push đúng slug/id; missing room lookup click-only; mismatch/404/offline không push; late lookup sau clear/blur không push.
- [ ] Thực hiện phần `MP-09` trong Plan, bảo toàn contract: loadMore() guard, useSearchNavigation({rooms,identity,focused}), openExhibit(item).
- [ ] Gate: `src/features/search/useExhibitSearch.test.tsx; src/features/search/useSearchNavigation.test.tsx; src/features/search/SearchScreen.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): paginate search and resolve exhibit destinations safely` (hoặc ghi mapping/no-op).

### MP-10 — Search Feedback States

- [ ] Test/đối chiếu: Blank/restore/offline/pending/error/empty/ready; stale exact-key data giữ khi refresh lỗi, keyword mới không render stale; next-page error giữ cards; 429 không retry spam; offline cache RAM exact-key đọc được, miss không fetch; retry list/search tách.
- [ ] Thực hiện phần `MP-10` trong Plan, bảo toàn contract: getSearchStatus({raw,committed,isRestoring,online,query}): idle|debouncing|loading|offline|error|empty|ready.
- [ ] Gate: `src/features/search/searchStatus.test.ts; src/features/search/SearchScreen.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `fix(mob): isolate search loading errors and offline results` (hoặc ghi mapping/no-op).

### MP-11 — Settings Layout

- [ ] Test/đối chiếu: Màn Settings có 2 nhóm chức năng cũ, tiêu đề dịch, scroll/safe area; không thay provider/clearStorage; bỏ text debug production; không placeholder controls.
- [ ] Thực hiện phần `MP-11` trong Plan, bảo toàn contract: SettingsSection({title,icon,children}), SettingsScreen().
- [ ] Gate: `src/features/settings/SettingsScreen.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): organize settings with heritage editorial sections` (hoặc ghi mapping/no-op).

### MP-12 — Language Settings Redesign

- [ ] Test/đối chiếu: 6 radio, đúng 1 checked, chọn English lưu en vào locale storage, runtime labels đổi, không reset search raw/filter/tab; selected no-op; focus 48dp.
- [ ] Thực hiện phần `MP-12` trong Plan, bảo toàn contract: LanguageSettings giữ export và setLocale hiện có.
- [ ] Gate: `src/features/settings/LanguageSettings.test.tsx; src/features/settings/SettingsScreen.test.tsx; BE test:seed nếu đổi key`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): refine language selection with accessible editorial radios` (hoặc ghi mapping/no-op).

### MP-13 — Storage Settings Redesign

- [ ] Test/đối chiếu: Confirm/Hủy từng loại, clear all offline không treo, 4 nhóm, session và persist:false giữ; ảnh/null usage không 0 B; one group reject báo đúng group, nhóm khác tiếp tục; double confirm 1 batch; locale đổi giữ target/result dịch mới; refresh stale/unmount guard; search không tính vào catalogue.
- [ ] Thực hiện phần `MP-13` trong Plan, bảo toàn contract: StorageSettings giữ export; formatStorageBytes(bytes,locale):string; typed result target/failedGroups.
- [ ] Gate: `src/features/settings/StorageSettings.test.tsx; src/features/settings/formatStorageBytes.test.ts; BE test:seed; review TV2`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): localize cache management while preserving storage operations` (hoặc ghi mapping/no-op).

### MP-14 — Appearance và Accessibility Settings

- [ ] Test/đối chiếu: Light/dark và reduced motion true/false đúng; khi native hook đổi thì text đổi; không switch/onPress giả; không ghi storage hoặc đổi global theme.
- [ ] Thực hiện phần `MP-14` trong Plan, bảo toàn contract: AppearanceSettings() chỉ đọc trạng thái hệ điều hành.
- [ ] Gate: `src/features/settings/AppearanceSettings.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): display system appearance and reduced motion settings` (hoặc ghi mapping/no-op).

### MP-15 — About Application

- [ ] Test/đối chiếu: Version thật 0.1.0 khi config trả giá trị đó; version null→unknown; dev có env, staging/production không có debug; không render API URL/DSN/token; không link giả.
- [ ] Thực hiện phần `MP-15` trong Plan, bảo toàn contract: AboutSettings().
- [ ] Gate: `src/features/settings/AboutSettings.test.tsx; BE test:seed`; ghi command thực và kết quả.
- [ ] Review diff và commit `feat(mob): present truthful application information in settings` (hoặc ghi mapping/no-op).

### MP-16 — Localization, Dark Mode và Accessibility

- [ ] Test/đối chiếu: 6 locale mounted với CMS override/fallback, placeholder params khớp; locale change search lang đúng, giữ raw/filter; tab label dài 320dp/2× không clip; dark contrast; storage result đổi locale; keyboard focus; icon load error không che label.
- [ ] Thực hiện phần `MP-16` trong Plan, bảo toàn contract: UI đủ 6 locale, touch/focus/contrast, no clipping.
- [ ] Gate: `src/features/search/SearchScreen.test.tsx; src/features/navigation/VisitorTabs.test.tsx; src/features/settings/SettingsScreen.test.tsx; BE test:seed; Web QA`; ghi command thực và kết quả.
- [ ] Review diff và commit `fix(mob): harden visitor shell localization and accessibility` (hoặc ghi mapping/no-op).

### MP-17 — Regression và Performance

- [ ] Test/đối chiếu: Home→Rooms→Search→Detail→Back giữ query/filter/scroll hợp lý; Settings đổi locale rồi về Search; 150 items phân trang 12, 0 detail fan-out; no GLB/audio trước Detail; cache persist:false; 4 tab vẫn route đúng; clear cache không xóa session; bundle <=4 MiB mỗi platform.
- [ ] Thực hiện phần `MP-17` trong Plan, bảo toàn contract: Integration regression và evidence hiệu năng.
- [ ] Gate: `src/features/search/visitor-shell-regression.test.tsx; full quality gates §9`; ghi command thực và kết quả.
- [ ] Review diff và commit `test(mob): verify visitor shell navigation query and cache budgets` (hoặc ghi mapping/no-op).

### MP-18 — Visual QA và Handoff

- [ ] Test/đối chiếu: Kiểm AC-01–18, ảnh/trace thật, review diff, không đánh dấu native/seed/TV2 pass khi thiếu evidence.
- [ ] Thực hiện phần `MP-18` trong Plan, bảo toàn contract: Ledger thật, PR title/description, blockers.
- [ ] Gate: `git diff origin/dev...HEAD --stat; git diff --check; git status --short; quality gates §9, QA matrix`; ghi command thực và kết quả.
- [ ] Review diff và commit `docs(mob): record visitor shell redesign verification evidence` (hoặc ghi mapping/no-op).

## 4. Ma trận nghiệm thu

| ID | Kết quả cần đạt | Checkpoint | Evidence |
|---|---|---|---|
| AC-01 | Baseline và branch xác thực, scoped, tài liệu khớp | MP-01/18 | TODO |
| AC-02 | Font icon local, fallback không chặn tab, chỉ dependency đã có | MP-02 | TODO |
| AC-03 | 4 tab đúng route/order, icon active/inactive, safe area, giữ back/state | MP-03 | TODO |
| AC-04 | API đúng q/roomId/lang/page/pageSize=12, validate meta và projection | MP-04 | TODO |
| AC-05 | Debounce 300ms, clear/blur cancel, 0 request blank, không persist/history | MP-05 | TODO |
| AC-06 | Search thật từ tab, input/clear/count, no placeholder CTA | MP-06 | TODO |
| AC-07 | Room filter server-side, phòng đổi/lỗi xử lý đúng, không fan-out | MP-07 | TODO |
| AC-08 | Result card contain 4:3, placeholder/identity, room metadata thật | MP-08 | TODO |
| AC-09 | Page theo meta, dedupe, retry page, route đúng, stale lookup không push | MP-09 | TODO |
| AC-10 | Idle/loading/empty/error/offline/stale phân biệt, không render kết quả sai key | MP-10 | TODO |
| AC-11 | Settings editorial nhóm card, giữ chức năng và provider | MP-11 | TODO |
| AC-12 | 6 radio locale, lưu và đổi runtime không reset tab/search | MP-12 | TODO |
| AC-13 | Xóa cache xác nhận, một batch, lỗi từng loại, session giữ, usage thật | MP-13 | TODO |
| AC-14 | Theme/reduced motion read-only đúng OS, không switch giả | MP-14 | TODO |
| AC-15 | Version thật, không debug production hoặc leak config | MP-15 | TODO |
| AC-16 | 6 locale, Light/Dark, focus/touch 48dp, 320–768dp, fontScale 1/1.3/2 | MP-16 | TODO |
| AC-17 | Regression flow, request bound, no media trước Detail, bundle ≤4 MiB | MP-17 | TODO |
| AC-18 | Evidence đầy đủ, review owner, native/CMS pending đúng, không push | MP-18 | TODO |

## 5. Ma trận QA

| Môi trường | Kịch bản | Bằng chứng cần lưu | Trạng thái |
|---|---|---|---|
| Expo Web Chromium | 320/360/390/430/768 px, light/dark, 6 locale, portrait/landscape, Tab/Enter/Back; 4 tab, icon font, search clear/filter/load more, report navigation; Settings confirm/cancel/locale | Screenshot thật, trace request, log console, ghi viewport | TODO |
| API dev/local được phép | Search có/không kết quả, roomId, lang, 12/page, public location fallback, 429/404 qua fixture; không nạp GLB/audio trước Detail | Request trace đã lược secrets, fixture tách live | TODO |
| Jest / RNTL | Fake timers, A/B out-of-order, blur, pagination, meta, cache restore, Storage failure/double confirm, search không persist, i18n | Exit code + pass/fail/skip theo SHA | TODO |
| Android emulator | 360/430dp, soft keyboard, system back, tab selected, safe area, font tải local, dark/light, cache clear local test | Build/OS, video/log | PENDING_DEVICE |
| Android/iOS thật | Font scale 1/1.3/2, TalkBack/VoiceOver, notch/home indicator, offline, theme/reduced motion thay đổi, RAM/scroll/startup | Thiết bị, OS, dataset, trace | PENDING_DEVICE |
| TV1 review | Tab names/route/back, safe area, font SDK | Review link hoặc ghi chú, SHA | PENDING_TV1 |
| TV2 review | Storage presentation giữ 4 nhóm, count, confirm, allSettled, session, file cache, offline; không đổi service | Review link hoặc ghi chú, SHA | PENDING_TV2 |
| CMS dev/staging được phép | Key mới VI/EN/FR/ZH/KO/JA, params, override, fallback | Seed evidence, response đã lược dữ liệu nhạy cảm | PENDING_ENV |

### Ngân sách và kiểm chứng

| Hạng mục | Mục tiêu | Kết quả thực |
|---|---|---|
| Search keyword rỗng / chưa commit | 0 search request | TODO |
| Search keyword hợp lệ | 1 request/page; debounce 300ms; pageSize=12 | TODO |
| Room summary | Dùng shared query, không fan-out room detail | TODO |
| Location fallback | 0 trước click; tối đa 1 in-flight khi cần | TODO |
| Load more | 1 request mỗi thao tác, không auto tải hết | TODO |
| Search persistence | meta.persist:false, gcTime 120s, không history disk | TODO |
| GLB/audio/Canvas tại Search/Settings | 0 tự tải/khởi tạo | TODO |
| Ionicons | Local font, direct package đã resolve; ghi asset bytes riêng | TODO |
| Hermes JS Android/iOS | ≤4 MiB mỗi platform | TODO |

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
| MP-01 | Commit plan | Fetch: e9d23dc; Mobile typecheck/lint/Jest exit 0 (611 pass, 2 skip); BE test:seed exit 0 (16 pass) | [CI PR #260](https://github.com/ailabs26/ailabs-museum/actions/runs/48351741328): Backend, Frontend, E2E, Mobile pass. Checkout ổ D, PENDING_TV1/PENDING_TV2. | PASS |
| MP-02 | — | Chưa chạy | Chưa có | TODO |
| MP-03 | — | Chưa chạy | Chưa có | TODO |
| MP-04 | — | Chưa chạy | Chưa có | TODO |
| MP-05 | — | Chưa chạy | Chưa có | TODO |
| MP-06 | — | Chưa chạy | Chưa có | TODO |
| MP-07 | — | Chưa chạy | Chưa có | TODO |
| MP-08 | — | Chưa chạy | Chưa có | TODO |
| MP-09 | — | Chưa chạy | Chưa có | TODO |
| MP-10 | — | Chưa chạy | Chưa có | TODO |
| MP-11 | — | Chưa chạy | Chưa có | TODO |
| MP-12 | — | Chưa chạy | Chưa có | TODO |
| MP-13 | — | Chưa chạy | Chưa có | TODO |
| MP-14 | — | Chưa chạy | Chưa có | TODO |
| MP-15 | — | Chưa chạy | Chưa có | TODO |
| MP-16 | — | Chưa chạy | Chưa có | TODO |
| MP-17 | — | Chưa chạy | Chưa có | TODO |
| MP-18 | — | Chưa chạy | Chưa có | TODO |

## 8. Definition of Done và bàn giao

- [ ] Fetch lại `origin/dev`, ghi SHA và CI; branch clean, scoped, không đụng file owner ngoài phạm vi.
- [ ] Mỗi AC có bằng chứng thật hoặc blocker rõ; mọi commit đã kiểm test/gate, ledger khớp HEAD.
- [ ] Search chạy API public, đúng locale/filter, pagination và navigation; không query rỗng/fan-out, không persist keyword.
- [ ] 4 tab có icon và label, chuyển tab/back đúng, không remount locale; kiểm font asset/SDK và safe area.
- [ ] Settings giữ các chức năng thật; xác nhận xóa cache, giữ session, partial error, không giả theme switch/usage; TV1/TV2 review được ghi rõ.
- [ ] 6 locale seed đầy đủ, guard pass, CMS staging ghi pending nếu chưa seed.
- [ ] Quality gates và Expo Web QA thực; Native QA chỉ pass nếu đã chạy thiết bị thật/emulator đúng yêu cầu. Không dùng mock làm screenshot thực.
- [ ] Không tự xử lý Audio Offline MD-08 hoặc E14 Maestro trong PR này, không push/merge khi chưa yêu cầu.
- [ ] Chuẩn bị PR title/description theo diff và số đo thực, không lấy số liệu dự kiến làm kết quả.

**PR Title:** `feat(mob): complete visitor search, settings and bottom navigation redesign`

**PR scope:** Search, Settings, Bottom Tab, icon dependency trực tiếp, translation seeds, tests/docs. Sau merge: Deep Link, Helper Parity, Visitor E2E; Audio Offline chờ TV2. Web On-demand Viewer tiếp tục hoãn.
