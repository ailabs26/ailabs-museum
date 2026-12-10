# Kế hoạch triển khai — Mobile Search, Settings & Bottom Navigation Redesign (TV3)

> **Dành cho agent triển khai:** Bắt buộc dùng `superpowers:subagent-driven-development` (khuyến nghị) hoặc `superpowers:executing-plans`, kết hợp TDD và `superpowers:verification-before-completion`. Làm lần lượt các checkpoint, đánh dấu `- [ ]` sau khi có bằng chứng thật. Không tự push/merge.

**Goal (Mục tiêu):** Hoàn thiện tab Tìm kiếm, Cài đặt và thanh điều hướng dưới của Aura Museum Mobile, đồng bộ Contemporary Heritage Editorial với Home, Catalogue và Detail đã merge, bảo toàn luồng tham quan 2D/3D, i18n và cache.

**Architecture (Kiến trúc):** Expo Router Tabs tiếp tục sở hữu điều hướng; bổ sung icon dùng chung và token editorial hiện có. Search dùng API công khai phân trang, TanStack Query lưu kết quả ngắn hạn trong RAM; Settings tổ chức lại presentation của LanguageSettings và StorageSettings, giữ nguyên provider và dịch vụ của TV2.

**Tech Stack (Công nghệ):** Expo SDK 52, React Native 0.76.9, React 18.3.1, Expo Router 4, TypeScript 5.7, TanStack Query 5, Zod 3, expo-image 2, Jest/jest-expo và React Native Testing Library. Ionicons từ `@expo/vector-icons@14.0.4` (đang có trong lockfile, cần khai báo trực tiếp sau kiểm tra tương thích SDK).

**Spec (Đặc tả):** [PUBLIC_PORTAL_DESIGN.md](../architecture/fe/PUBLIC_PORTAL_DESIGN.md) §4, §7, §10–12; [WBS](261118-mobile-expo-visitor-app/task-breakdown.md); [Mobile i18n](../tasks/mobile-visitor-i18n.md); [Catalogue](../tasks/mobile-catalogue-redesign.md); [Homepage](../tasks/mobile-homepage-redesign.md); [Detail](../tasks/mobile-exhibit-detail-redesign.md). Áp dụng các quyết định Mobile cụ thể bên dưới thay vì sao chép bố cục Web.

**Nhánh:** `feat/mob-visitor-shell-redesign` → `dev`.

**PR Title:** `feat(mob): complete visitor search, settings and bottom navigation redesign`

**Baseline khảo sát:** [`e9d23dcfce030c23dff599caf1939d0534b3af6f`](https://github.com/ailabs26/ailabs-museum/tree/e9d23dcfce030c23dff599caf1939d0534b3af6f), merge #260 ngày 10/12/2026. Khi khảo sát, Backend, Frontend và Mobile CI thành công; Frontend E2E còn chạy. Fetch lại trước khi tạo nhánh; ghi SHA thực và CI mới, không mặc định baseline không đổi. Đây là tài liệu triển khai, chưa phải kết quả kiểm thử tính năng.

Kết quả triển khai local, mapping commit, quality gates và các mục còn chờ nằm trong [task ledger](../tasks/mobile-visitor-shell-redesign.md).

## 1. Hiện trạng và phạm vi

| Thành phần | Hiện trạng tại baseline | Hướng xử lý |
|---|---|---|
| `mobile/app/(tabs)/search.tsx` | Placeholder, comment ghi TV3/MOB-E4 | Thay bằng Search thực |
| `mobile/app/(tabs)/settings.tsx` | Text debug giao diện, reduced motion, môi trường; có LanguageSettings/StorageSettings | Nhóm card editorial, dịch UI, trạng thái thật |
| `mobile/app/(tabs)/_layout.tsx` | Bốn Tabs, label đã dịch, không icon | Icon, active state, màu, safe area, giữ navigator |
| `LanguageSettings.tsx` | 6 radio, `setLocale` lưu cấu hình qua I18nProvider | Giữ chức năng và semantic radio |
| `StorageSettings.tsx` | Đo usage, subscribe query cache, xác nhận xóa, Promise.allSettled; text VI hardcode | UI/i18n; bảo toàn API, focus refresh, xác nhận, lỗi từng loại |
| `storage-usage.ts` | Đếm query persist != false; tổng model từ hai cache; ảnh không đo byte; reset query offline không await | Không sửa; search query phải persist:false |
| `ThemeProvider.tsx`, `useReducedMotion.ts` | Đọc trạng thái hệ điều hành | Chỉ hiển thị trạng thái, không giả switch |
| BE `ExhibitsController`, `PublicSearchQueryDto` | GET /rooms/search hỗ trợ q, roomId, lang, page, pageSize; public DTO + meta | Dùng API hiện có, validate projection tối thiểu |

Liên quan TV3: MOB-E4 (Search là phần mở rộng theo comment route), E2-02/03, E10-01/02/03. Bottom Tab liên quan E1-03 của TV1; Storage UI liên quan E12-04 của TV2. Không tính SP mới cho task đã merge, không tự nhận thay quyền sở hữu chức năng của TV1/TV2.

## 2. Ràng buộc toàn cục

- Giữ tên route `(tabs)/index`, `rooms`, `search`, `settings`; giữ stack `/catalogue/[slug]`, `/exhibit/[exhibitId]`, `/room/[slug]`, `/report/[exhibitId]`. Không thay scheme, auth, router linking config hoặc root providers.
- Chỉ dùng public published data; không thêm API/backend runtime/DB schema, không đổi Web, engine 3D/AR, cache infrastructure, feature flags hoặc global theme. Chỉ BE seed UI + test guard được sửa.
- Giữ `useCatalogueTheme`, `CatalogueSurface`, `CatalogueHero`, `CatalogueAction`, `CatalogueFeedback`; không tạo theme riêng cho mỗi tab. Không sửa token để thay đổi màn đã merge. Chỉ tách helper dùng chung nếu có regression chứng minh tương thích.
- Giữ 6 locale VI/EN/FR/ZH/KO/JA, `I18nProvider`, CMS override và fallback VI; mỗi `t('literal.key','fallback VI', params)` mới phải có seed 6 locale cùng placeholder. Không thêm i18next hay tải lại room detail khi đổi locale.
- Chỉ thêm dependency trực tiếp Ionicons package đã resolve `14.0.4`; dùng `npx expo install @expo/vector-icons` và kiểm lockfile/SDK. Nếu resolved khác, dừng xem lý do và review trước khi nâng; không thêm icon pack/font khác, không tải font remote, không nâng Expo/React.
- Không mount GLB/Canvas, audio hoặc tải detail nhiều phòng trong Search/Settings. Không tạo ảnh phòng, lịch sử tìm kiếm, nhãn phòng, metadata, số kết quả hoặc số byte giả.
- Settings chỉ thay UI/i18n/lifecycle trình bày; không sửa `clearStorage`, `getMediaUsage`, `countCatalogue`, cache LRU, persister, offline prefetch, auth. TV2 review diff Storage; TV1 review Tabs. Nếu cần sửa core, tách task/PR có owner duyệt; ghi `PENDING_TV2`/`PENDING_TV1` khi chưa review.
- Audio Offline MD-08 vẫn `PENDING_TV2`, không thêm nút tải audio hoặc thay player trong PR này. Deep Link, Helper Parity, Maestro E2E và release nằm ngoài phạm vi.
- Không push, tạo PR, merge, seed DB thật, commit screenshots sinh ra hoặc `.env` nếu chưa được yêu cầu. Test với fixture riêng; môi trường live chỉ đọc hoặc cache local được phép.

## 3. Đặc tả giao diện

### 3.1. Token và bố cục

Light: background `#F5EFE5`, paper `#FFF9F0`, ink `#1B2723`, muted `#555A53`, action `#064735`, charcoal `#17221F`, bronze `#B28B56`, border `#D9CDBB`, sand `#E9DDCD`, focus `#174E96`, error `#A82F37`. Dark: background `#121C1A`, paper `#1B2824`, ink `#F2E9DB`, muted `#D1C5B2`, action `#A9D5BD`, onAction `#121C1A`, sand `#263630`, border `#46554C`, focus `#A9D5BD`, error `#FFB4B4`. Dùng giá trị trực tiếp qua theme, không duplicate literal trong component. BronzeText cho chữ nhỏ; bronze trang trí không làm tín hiệu duy nhất.

- Nội dung maxWidth 600dp, padding 16dp, gap section 20–24dp, card radius 16, tiêu đề serif 28–32sp, body 16sp/24sp; không fixed height cắt chữ. 320/360/390/430/768dp, portrait và khi viewport đổi kích thước. FontScale 1/1.3/2: wrap, không giấu chức năng.
- Search: đầu trang eyebrow Aura Museum + title “Khám phá di sản”; input search và nút xóa riêng ≥48dp; selector phòng dạng chip wrap hoặc danh sách chọn có thể cuộn, luôn có “Tất cả phòng”; kết quả đếm, danh sách card một cột. Mỗi card dùng ảnh thật 4:3 contain, tên phòng nếu resolve được, tên hiện vật, mô tả rút gọn và affordance “Xem chi tiết”. Toàn card một target, không button lồng. Không bắt buộc ảnh đầu tiên to hơn ảnh còn lại. Không có ảnh → khung sand/họa tiết + text fallback.
- Query chưa nhập: hướng dẫn tìm kiếm và CTA về danh sách phòng, không gọi search. Có kết quả: count theo `meta.total` (không lấy số đã tải), load more cuối list. Không có kết quả: thông báo đúng từ khóa/bộ lọc, nút xóa filter/từ khóa phù hợp. Lỗi/pending/offline có nhánh riêng.
- Settings: hero nhỏ “Cài đặt”; nhóm Ngôn ngữ (6 radio tự danh), Giao diện (Sáng/Tối, theo hệ thống), Trợ năng (Giảm chuyển động bật/tắt theo hệ thống), Bộ nhớ đệm (4 nhóm, xác nhận xóa riêng/toàn bộ), Giới thiệu (Aura Museum, version thật). Không trình bày mục cài đặt giả hoặc link chưa có đích. Môi trường chỉ hiển thị khi `appConfig.appEnv === 'development'`; không show URL, DSN, token, device ID.
- Bottom Tab: Home (`home-outline`/`home`), Phòng (`business-outline`/`business`), Search (`search-outline`/`search`), Settings (`settings-outline`/`settings`). Icon 22–24dp, nền active pill sand, label action bold; inactive muted; có indicator nhỏ hoặc icon fill để không chỉ phân biệt bằng màu. Bar paper, top border, padding và safe-area theo navigator. Mỗi tab chiếm 1/4, label localized 12sp (cho phép wrap/tăng height), target ≥48dp. Không hardcode 72dp tổng chiều cao khi font tăng. Không vẽ home indicator giả. `tabBarHideOnKeyboard` chỉ bật nếu test focus/back đúng; default giữ hành vi navigator. Không animation tự chạy/haptic mới.

### 3.2. Accessibility và interaction

- Tab giữ semantic của Expo Router, selected state, label dịch, focus keyboard Web; icon decorative (không đọc trùng). Không thay custom tab bar toàn bộ nếu `tabBarIcon`, `tabBarStyle`, `tabBarLabelStyle` đủ. Không chặn onPress mặc định hoặc remount navigator do locale/theme.
- Ionicons font load cục bộ; dùng `Ionicons.loadFont()` hoặc cơ chế package thực hỗ trợ, chỉ một lần, không blocking startup. Nếu font chưa sẵn/lỗi: label vẫn đọc và bấm được, ô icon giữ chỗ, không tofu. Dùng cùng wrapper cho Settings/Search; không đoán font API, kiểm typings SDK khi thực thi.
- Search input có label, keyboard `search`, clear có nhãn, không autofocus lúc vào tab; keyboard submit commit keyword sớm, không submit hai lần. Không debounce screen reader announcement mỗi ký tự. Kết quả/feedback dùng live region có mức độ phù hợp; focus không tự nhảy khi page mới đến.
- Contrast chữ thường ≥4.5:1, chữ lớn/non-text có ý nghĩa ≥3:1; focus rõ và không bị clip. Modal/selector nếu dùng phải có close/back/focus return. Touch target tối thiểu 48dp. Native VoiceOver/TalkBack và font scaling là gate nghiệm thu riêng, không suy ra từ Jest/Chromium.

## 4. Contract dữ liệu Search

### 4.1. API và validation

Nguồn xác nhận: `back-end/src/modules/exhibits/controllers/exhibits.controller.ts`, `dto/public-search-query.dto.ts`, `services/exhibits.service.ts`, `mappers/public-exhibit.mapper.ts`, `tests/public-search.contract.spec.ts`, `back-end/src/common/dto/pagination-query.dto.ts`. Web reference `front-end/src/services/museum.service.ts`, `front-end/src/validations/roomSchema.ts`. Route `/rooms/search` khác `/public/rooms`; không đổi API. Backend trả full public exhibit DTO (Web chỉ parse projection nhẹ), có `id`, `roomId`, `name`, `description`, `i18n`, image optional, không có room slug bắt buộc. Thứ tự server `roomId, displayOrder, id`; không tự sort/relevance khác. Filter server `roomId` UUID và `lang` thuộc 6 locale. `page>=1`, `pageSize<=100`; chọn 12. Không truyền sort. Backend ILIKE có escape wildcard, không cam kết search bỏ dấu hay fuzzy/AI.

```ts
// Đề xuất public contract riêng cho Search, không ép kiểu thành PublicRoomExhibitPayload.
export type SearchParams = { q: string; roomId: string | null; locale: AppLocale };
export type SearchItem = {
  id: string; roomId: string; name: string; description: string;
  image?: { id: string; url: string; altText?: { vi?: string | null; en?: string | null }; localizedAltText?: string | null } | null;
};
export type SearchPage = { items: SearchItem[]; page: number; pageSize: number; total: number };
export function searchExhibits(params: SearchParams, page: number, signal?: AbortSignal): Promise<SearchPage>;
```

- `http.raw.get<unknown>('/rooms/search', {params:{q, ...(roomId ? {roomId}:{}), lang:locale,page,pageSize:12},signal})`; dùng client hiện có; không tự nối query string hay token. Parse Zod envelope success:true, data array, meta page/pageSize positive integer và total nonnegative; UUID id/roomId, name nonblank, description string. Kiểm meta page trùng requested và pageSize=12, data.length<=12, roomId của item khớp filter nếu có. Response sai → `ApiException` status 502, message an toàn, không dùng `getPage` fallback meta giả.
- Projection strip field nặng (model/audio/hotspot) bằng schema object mặc định; image không hợp lệ hoặc URL không phải http(s) → null, không làm mất kết quả text. `name`/`description` đã localize bởi server theo lang; không chạy localizeExhibit lần hai làm sai locale. Alt dùng localizedAltText nếu nonblank, sau đó alt vi/en, cuối cùng name; nội dung fallback theo backend, không cam kết tất cả bản dịch CMS có sẵn.
- Danh sách phòng từ `useRoomsQuery`, map roomId→room slug/name (localizeRoom). Không đoán slug từ tên. Nếu không thấy room tương ứng, hiển thị card không tên phòng và khi bấm thử lookup công khai `GET /public/exhibits/:id/location`, validate `{exhibitId,roomSlug}` trùng id; nếu thất bại báo localized error và retry, không mở Detail với slug sai. Không lookup hàng loạt. Nếu room đã biết, push đúng `/exhibit/[exhibitId]` params `{exhibitId: item.id, slug: room.slug}`. Lookup fallback chỉ nội bộ Search, không triển khai deep link toàn app. Request lookup chỉ khi online và click, một lần in-flight, hủy/cô lập khi query/filter/locale/blur thay đổi; không push từ kết quả stale. Không nạp media trước Detail.

### 4.2. Query và state machine

- Keyword raw giữ theo tab; trim đầu/cuối, giữ dấu và ký tự nội dung; giới hạn 120 UTF-16 code units theo `TextInput.maxLength` (cắt an toàn surrogate ở helper), keyword không rỗng kể cả 1 ký tự CJK đều hợp lệ. Không gửi request với blank kể cả chọn phòng. Debounce 300ms; clear hủy ngay và trả idle, submit flush ngay; timer cleanup khi blur/unmount. Khi raw đã khác committed, không hiển thị kết quả/count cũ dưới keyword mới; filter/locale update chỉ fetch khi keyword hiện hành đã commit; locale đổi không xóa text/filter.
- Key `['visitor-search', locale, roomId ?? null, q]` (không thuộc roomKeys.all); `useInfiniteQuery` initialPageParam=1, staleTime=60_000, gcTime=120_000, `meta:{persist:false}`; không history/persist keyword. `enabled` khi screen focused, đã restore, keyword committed nonblank và raw trim khớp; onlineManager điều phối pause. Không `placeholderData: keepPreviousData`. Dùng signal của queryFn. Blur/clear/key change hủy exact key đang sở hữu, không cancel room/auth/translation queries; guard late response bằng current key. Không auto fetch khi tab khác active. Không mutate cache.
- `getNextPageParam(last)`: next nếu `last.page*last.pageSize < last.total`, ngược lại undefined. Không dựa vào items.length vì server có thể lọc revision khi mapping. Dedupe theo id giữ thứ tự xuất hiện; không tự đổi total. Load more do bấm rõ ràng (không auto fetch onEndReached); chặn double press bằng in-flight guard; `fetchNextPage({cancelRefetch:false})`. Page lỗi giữ các trang trước, retry đúng page; refetch error giữ dữ liệu phù hợp và hiện cảnh báo. Không retry 400/401/404/429 tự động; dùng `shouldRetry/retryDelay` hiện có cho lỗi tạm thời, giới hạn 1 retry và không vi phạm Retry-After; 429 có thông báo, không spam bấm retry trước hạn nếu server có header.
- Ưu tiên state: blank→idle; raw chưa commit→debouncing; restoring chưa có data→loading; offline chưa có data phù hợp→offline; pending→loading; error không data→error; data có nhưng empty→empty; data có items→ready (offline/stale/error refresh banner riêng). Không chặn kết quả chỉ vì rooms list đang tải/lỗi; selector vẫn “Tất cả phòng” và retry list riêng. Chọn room biến mất sau refresh: reset filter về all sau khi xác nhận list authoritative, không reset khi list đang restore/lỗi. Không tự tải chi tiết phòng để tìm kiếm offline; chỉ hiển thị kết quả exact-key còn RAM, không hứa search sau restart offline.

## 5. Contract Settings

- `SettingsScreen` dùng `CatalogueSurface` và ScrollView một cột; `SettingsSection({title,icon,children})`; component `LanguageSettings`, `StorageSettings` vẫn giữ export và provider cũ. Không thay global `ThemeProvider`. `setLocale` vẫn lưu AsyncStorage, 6 lựa chọn tự danh, checked đúng, chỉ 1 radio được chọn, no-op khi chọn locale hiện hành. Không remount tab/search khi locale đổi.
- `AppearanceSettings()` hiển thị `useTheme().scheme` và `useReducedMotion()`, dùng text status theo hệ điều hành, không switch, không cài native setting mới. `AboutSettings()` đọc `Constants.expoConfig?.version`, nếu thiếu ghi “Không xác định”, không hardcode version; `appConfig.appEnv==='development'` mới hiển thị env. Không giả link privacy/contact nếu chưa có.
- Storage giữ `STORAGE_GROUPS = ['models','audio','images','catalogue']`, `getMediaUsage`, `countCatalogue`, `clearStorage`. `null` usage/ảnh không đo được → text “Không đo được”, không 0 B. Catalogue là số mục đã cache, không gọi là MB. Tổng model đã gồm cả fileCache + glbCache, không tính lại. Format byte theo locale bằng helper riêng `formatStorageBytes(bytes,locale)` (đơn vị B/KB/MB, giữ quy tắc 1024; không đổi formatter shared). Không hiển thị thanh phần trăm khi thiếu tổng có thể đo.
- Xóa từng loại hoặc tất cả: lần bấm đầu chỉ mở xác nhận inline, Hủy không gọi API. Confirm giữ target rõ, guard ref pending chống bấm nhanh; disable mọi thao tác xóa khi busy, `Promise.allSettled` tiếp tục các nhóm dù một lỗi; refresh usage sau cùng, thông báo đúng danh sách failed. Xóa catalogue offline không await refetch; không xóa session/cache persist:false. Search cache RAM không tính vào số mục offline, không cam kết bị xóa bởi Storage. Không gọi clear toàn QueryClient.
- Lưu trạng thái kết quả dưới dạng `{target, failedGroups}` thay vì chuỗi dịch sẵn; render lại theo locale hiện tại. Không để async refresh cũ ghi đè kết quả mới, hoặc thao tác xóa cũ mở lại confirm sau blur/unmount. Đổi locale khi đang confirm/busy không reset target. Không giả báo thành công khi nhóm lỗi. Native FS/Web khác nhau; nhóm model/audio không hỗ trợ trên Web phải ghi rõ không đo được, giữ semantics clearStorage hiện có; không quảng cáo đã giải phóng số byte.

## 6. Các rủi ro ưu tiên review

| Rủi ro | Kiểm thử bắt buộc |
|---|---|
| Request keyword A trả sau B, filter hoặc locale đổi | MP-05/07: fake timer + deferred A/B, key khác, không render A, clear/blur không fetch tiếp |
| Backend trả meta bất thường, duplicate ID, page rỗng nhưng còn total | MP-04/09: reject meta sai, dedupe, page theo meta, retry page N không mất page trước |
| Room list lỗi hoặc room bị chuyển/xóa | MP-07/09: filter hợp lệ, fallback location click-only; stale lookup không push; 404 không mở sai Detail |
| Cache xóa khi đổi locale/blur, một nhóm lỗi, double tap | MP-13: một batch, failedGroups đúng, session giữ, refresh race, cancel không xóa |
| Icon font lỗi, chữ 2×, safe area/keyboard trên máy nhỏ | MP-02/03/16: fallback label, 4 tab đủ, selected state, 320dp và 2×, native pending nếu chưa chạy |

## 7. File map và ownership

Đường dẫn dưới đây tính từ root. `*.test.ts[x]` đi cùng file logic; nếu tên test hiện có khác, dùng file hiện có thay vì tạo bản sao. File đề xuất mới không được hiểu là file đã tồn tại.

| File/nhóm | Trách nhiệm | Checkpoint |
|---|---|---|
| `docs/plans/mobile-visitor-shell-redesign-plan.md`, `docs/tasks/mobile-visitor-shell-redesign.md` | Kế hoạch, ledger | MP-01/18 |
| `mobile/package.json`, `mobile/package-lock.json` | Direct icon dependency | MP-02 |
| `mobile/src/components/ui/VisitorIcon.tsx`, `.test.tsx` | Icon names, font readiness/fallback, decorative semantics | MP-02 |
| `mobile/app/(tabs)/_layout.tsx`, `mobile/src/features/navigation/VisitorTabs.test.tsx` | 4 Tabs với icon, selected, label, safe area | MP-03/16 |
| `mobile/src/features/search/search-api.ts`, `.test.ts` | API/projection/Zod + lookup location | MP-04/09 |
| `mobile/src/features/search/useExhibitSearch.ts`, `.test.tsx` | Query key, debounce, focus, pagination, request ownership | MP-05/07/09/10 |
| `mobile/app/(tabs)/search.tsx`, `mobile/src/features/search/SearchScreen.tsx`, `.test.tsx` | Route và orchestration UI | MP-06–10 |
| `mobile/src/features/search/SearchRoomFilter.tsx`, `.test.tsx` | Phòng filter, room name | MP-07 |
| `mobile/src/features/search/SearchResultCard.tsx`, `.test.tsx` | Ảnh, card, action | MP-08 |
| `mobile/src/features/search/useSearchNavigation.ts`, `.test.tsx` | Mapping slug, location fallback, guard async push | MP-09 |
| `mobile/src/features/search/searchStatus.ts`, `.test.ts` | State machine | MP-10 |
| `mobile/app/(tabs)/settings.tsx`, `mobile/src/features/settings/SettingsSection.tsx`, `SettingsScreen.test.tsx` | Editorial settings layout | MP-11 |
| `mobile/src/features/settings/LanguageSettings.tsx`, `.test.tsx` | Radio/locale | MP-12 |
| `mobile/src/features/settings/StorageSettings.tsx`, `.test.tsx`, `formatStorageBytes.ts`, `.test.ts` | Presentation, confirm, locale, result lifecycle | MP-13 |
| `mobile/src/features/settings/AppearanceSettings.tsx`, `.test.tsx` | Theme/motion read-only | MP-14 |
| `mobile/src/features/settings/AboutSettings.tsx`, `.test.tsx` | Version/dev info | MP-15 |
| `back-end/src/database/seeds/public-ui-strings.ts`, `.spec.ts` | UI key 6 locale + guard; đi cùng caller | MP-06/07/08/09/10/11/12/13/14/15/16 |
| `mobile/src/features/search/visitor-shell-regression.test.tsx`, test hiện có | Integration/performance | MP-17 |

Không sửa `storage-usage.ts`, `file-cache.ts`, `query-client.ts`, `ThemeProvider.tsx`, `app/_layout.tsx`, auth, `publicRoomApi.ts`, Home/Detail/3D nếu không có lỗi cụ thể cần thống nhất scope. Không tạo file skeleton chết. Nếu test cần mock icon, chỉ mock boundary icon trong test cần thiết; không mock toàn navigator và tuyên bố native pass.

## 8. Checkpoint triển khai

Lệnh test tập trung chạy từ `mobile/`: `npm test -- --runInBand --runTestsByPath <file tương đối>`; chạy typecheck/lint trước commit. Seed test chạy từ `back-end/`: `npm run test:seed`. Mỗi slice viết test đỏ → xác nhận fail đúng lý do → implement → xanh → review diff/commit. Nếu baseline đã đạt, ghi no-op/test-only, không tạo commit rỗng. Caller/seed/test phải cùng commit buildable; có thể đổi thứ tự hoặc gộp lát phụ thuộc, ghi mapping SHA ở ledger. MP-04/05 có thể làm trước UI, MP-06 phải là vertical slice Search thực tối thiểu (input/query/result text/navigation không giả), hoàn thiện card và phân trang ở MP-08/09. Các bước dưới là proposal thực thi, không phải test đã chạy.

### MP-01 — Baseline và inventory

**Files (File):** Hai file Plan/Task; chỉ đọc source và CI.

**Consumes (Đầu vào):** dev, #248/#256/#259/#260, WBS.

**Produces (Đầu ra):** SHA baseline thật, inventory, ledger.

- [ ] Viết ca kiểm thử/đối chiếu: Kiểm `git status`, diff và baseline typecheck/lint/Jest/seed; ghi fail/skip thật.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Fetch origin/dev, nếu khác SHA khảo sát thì đối chiếu source và cập nhật contract trước khi branch. Dùng worktree/branch sạch; không xóa thay đổi người dùng. Xác minh lockfile Ionicons và API, lập danh sách key hiện có. Đối chiếu scope TV1/TV2, ghi trạng thái review.
- [x] Chạy lại gate: `git fetch origin dev; git rev-parse origin/dev; git status --short; mobile npm run typecheck, npm run lint, npm test -- --runInBand; BE npm run test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "docs(mob): plan visitor shell redesign"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-02 — Shared Icons

**Files (File):** mobile/package.json; mobile/package-lock.json; mobile/src/components/ui/VisitorIcon.tsx và VisitorIcon.test.tsx.

**Consumes (Đầu vào):** Expo SDK 52, lockfile Ionicons 14.0.4.

**Produces (Đầu ra):** VisitorIcon({name,size=24,color,focused?}) với union tên glyph; font readiness nội bộ.

- [ ] Viết ca kiểm thử/đối chiếu: Font chưa load/reject → không tofu, label của parent vẫn hiển thị; load đúng một lần, decorative icon không tạo accessible target; mapping 4 tab đúng outline/filled.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Kiểm `npm ls @expo/vector-icons`, `npx expo install @expo/vector-icons` từ mobile; kiểm package/lock chỉ thay đổi cần thiết. Tạo wrapper Ionicons, dùng local loadFont một lần có guard late resolve, fallback giữ kích thước, không fetch font remote. Giới hạn glyph được dùng; không thêm dep khác. Test mock lỗi font.
- [ ] Chạy lại gate: `src/components/ui/VisitorIcon.test.tsx; npx expo install --check; npm ls @expo/vector-icons`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): introduce shared visitor icons with local font fallback"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-03 — Bottom Tab Redesign

**Files (File):** mobile/app/(tabs)/_layout.tsx; mobile/src/features/navigation/VisitorTabs.test.tsx.

**Consumes (Đầu vào):** VisitorIcon, useCatalogueTheme, useT, Expo Router Tabs.

**Produces (Đầu ra):** 4 tab icon/label/active state, navigation giữ nguyên.

- [ ] Viết ca kiểm thử/đối chiếu: 4 screen names đúng thứ tự, label theo locale, selected icon đổi theo focused, theme dark/light đúng; chuyển locale không remount; font fallback vẫn bấm được. Kiểm safe-area/keyboard và label dài trên Web.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Dùng tabBarIcon callback nhận focused/color/size; active pill sand và icon filled, inactive outline, bar paper/border, label weight/focus. Không override tab press hoặc stack behavior; min target 48, không fixed total bar height; fontScale cao cho phép wrap/tăng height. Không vẽ home indicator giả, không thay root Stack. TV1 review navigation presentation.
- [ ] Chạy lại gate: `src/features/navigation/VisitorTabs.test.tsx; kiểm Web 320/390/768dp, keyboard Tab/Enter và back`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): style visitor bottom tabs with accessible icons"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-04 — Search API và DTO validation

**Files (File):** mobile/src/features/search/search-api.ts và search-api.test.ts.

**Consumes (Đầu vào):** http.raw, ApiException, AppLocale, Zod, public-search contract.

**Produces (Đầu ra):** SearchParams, SearchItem, SearchPage, searchExhibits(params,page,signal).

- [ ] Viết ca kiểm thử/đối chiếu: Request q tiếng Việt, %/_ và CJK được encode, lang/roomId/page/pageSize đúng; no roomId khi null; signal truyền nguyên. Reject envelope sai/UUID/meta/page sai/room mismatch; strip model/audio, image lỗi→null, name/description giữ server locale.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Tạo Zod projection §4.1, chỉ parse data cần dùng; GET qua http.raw, page size 12, không sort. Lỗi schema ApiException 502 an toàn; không tự tạo roomSlug. Kiểm server contract bằng fixture và đọc API dev được phép; không đổi BE runtime.
- [x] Chạy lại gate: `src/features/search/search-api.test.ts; đối chiếu public-search.contract.spec.ts`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): consume validated public exhibit search API"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-05 — Search Query & Debounce

**Files (File):** mobile/src/features/search/useExhibitSearch.ts và useExhibitSearch.test.tsx.

**Consumes (Đầu vào):** searchExhibits, TanStack Query, useIsRestoring/useIsOnline, AppLocale.

**Produces (Đầu ra):** useExhibitSearch({locale,roomId,focused}): raw,setRaw,commit,clear,committed,isDebouncing,query,items,loadMore.

- [ ] Viết ca kiểm thử/đối chiếu: Fake timers 299ms=0 request, 300ms=1; blank=0; 1 ký tự CJK hợp lệ; clear/submit/blur đúng; A→B deferred trả ngược không hiện A; đổi lang/filter key mới, no keepPreviousData; meta.persist=false, gcTime 120000; restore chặn fetch.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Tách normalizeKeyword và searchKey. useInfiniteQuery như §4.2, guard raw vs committed, focus + restore, timer cleanup và hủy đúng key khi rời; không xóa room cache. Giữ raw/filter trên tab, không persist từ khóa. Retry tạm thời tối đa 1, tôn trọng retry-after; không retry canceled/4xx. Test cancel thực signal, không chỉ mock state.
- [x] Chạy lại gate: `src/features/search/useExhibitSearch.test.tsx`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): manage debounced search queries without persistent history"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-06 — Search Screen Layout và vertical slice

**Files (File):** mobile/app/(tabs)/search.tsx; mobile/src/features/search/SearchScreen.tsx và SearchScreen.test.tsx; UI seeds.

**Consumes (Đầu vào):** useExhibitSearch, CatalogueSurface/Hero, useRoomsQuery, VisitorIcon, useI18n.

**Produces (Đầu ra):** SearchScreen() với input, clear, list kết quả text, điều hướng theo room map.

- [ ] Viết ca kiểm thử/đối chiếu: Nhập q → đúng kết quả, count từ meta; clear về idle; tap result có room đúng → push Detail; blank không request; input label/clear và keyboard submit; 320dp không cắt chữ.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Route mỏng gọi SearchScreen, dùng CatalogueSurface edges phù hợp tab safe area và FlatList (header chứa hero/input), keyboardShouldPersistTaps handled. Tích hợp keyword/search thật; kết quả tối thiểu tên/description và navigation có slug từ rooms list; chưa resolve thì thông báo, không fake CTA. Seed literal keys cùng commit. Không mount GLB/audio.
- [x] Chạy lại gate: `src/features/search/SearchScreen.test.tsx; BE test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): replace search placeholder with functional editorial search"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-07 — Room Filter

**Files (File):** mobile/src/features/search/SearchRoomFilter.tsx và .test.tsx; SearchScreen.tsx; useExhibitSearch.test.tsx; UI seeds.

**Consumes (Đầu vào):** useRoomsQuery, localizeRoom, roomId trong SearchParams.

**Produces (Đầu ra):** SearchRoomFilter({rooms,selectedRoomId,onSelect,onRetry?,status}).

- [ ] Viết ca kiểm thử/đối chiếu: All→room UUID gọi API filter, không fetch room detail; chọn cùng filter không refetch vô ích; đổi locale giữ filter/raw; list pending/error không reset; authoritative list thiếu room đã chọn→all; không giả tên phòng.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Tạo filter wrap/select tối giản, radio/selected accessible, all là null. Dữ liệu room summary giữ cache và localization; retry list riêng, vẫn dùng global search nếu list lỗi. Áp dụng filter ngay khi keyword đã commit; khi đang debounce không gửi query cũ. Guard roomId đã xác nhận hợp lệ.
- [x] Chạy lại gate: `src/features/search/SearchRoomFilter.test.tsx; src/features/search/useExhibitSearch.test.tsx; BE test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): add published room filters to exhibit search"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-08 — Search Result Card

**Files (File):** mobile/src/features/search/SearchResultCard.tsx và .test.tsx; SearchScreen.tsx; UI seeds.

**Consumes (Đầu vào):** SearchItem, room name đã localize, catalogueTheme, expo-image.

**Produces (Đầu ra):** SearchResultCard({item,roomName?,onSelect:()=>void,disabled?}).

- [ ] Viết ca kiểm thử/đối chiếu: Card giữ ảnh 4:3 contain, ảnh null/404 placeholder không đổi kích thước; đổi id/url reset lỗi, recyclingKey đúng; không đọc trùng ảnh/label; tên dài 2× vẫn đọc; không room name giả.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Dùng card paper 16 radius, text serif, ảnh contain từ published URL, memory-disk policy theo project; fallback decoration. Tách state theo image identity để tránh stale error. Một Pressable với label tên và hint mở detail; room name optional, CTA không lồng Pressable. Không ép SearchItem thành full exhibit DTO hoặc tạo giả model.
- [x] Chạy lại gate: `src/features/search/SearchResultCard.test.tsx; BE test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): present published exhibit search results with editorial cards"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-09 — Pagination và Navigation

**Files (File):** mobile/src/features/search/useExhibitSearch.ts/.test.tsx; search-api.ts/.test.ts; useSearchNavigation.ts/.test.tsx; SearchScreen.tsx/.test.tsx; UI seeds.

**Consumes (Đầu vào):** search page meta, room map, Expo Router, public location endpoint.

**Produces (Đầu ra):** loadMore() guard, useSearchNavigation({rooms,identity,focused}), openExhibit(item).

- [ ] Viết ca kiểm thử/đối chiếu: Page 1/2/3, duplicate ID và empty mapped page có total: next theo meta, dedupe giữ thứ tự, double tap 1 request, page N lỗi giữ list/retry N. Room known push đúng slug/id; missing room lookup click-only; mismatch/404/offline không push; late lookup sau clear/blur không push.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Thêm getNextPageParam và manual load more button; isFetchingNextPage + ref guard; không auto onEndReached, không reorder. Location schema UUID và roomSlug nonblank; encode id, signal, status handling. Known room dùng map; unknown room fallback online lookup đúng 1 request, guard identity/unmount. Không sửa deep-link framework, không nạp room detail trước khi mở.
- [x] Chạy lại gate: `src/features/search/useExhibitSearch.test.tsx; src/features/search/useSearchNavigation.test.tsx; src/features/search/SearchScreen.test.tsx; BE test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): paginate search and resolve exhibit destinations safely"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-10 — Search Feedback States

**Files (File):** mobile/src/features/search/searchStatus.ts/.test.ts; SearchScreen.tsx/.test.tsx; useExhibitSearch.test.tsx; UI seeds.

**Consumes (Đầu vào):** raw/committed, query state, isRestoring/useIsOnline, CatalogueFeedback.

**Produces (Đầu ra):** getSearchStatus({raw,committed,isRestoring,online,query}): idle|debouncing|loading|offline|error|empty|ready.

- [ ] Viết ca kiểm thử/đối chiếu: Blank/restore/offline/pending/error/empty/ready; stale exact-key data giữ khi refresh lỗi, keyword mới không render stale; next-page error giữ cards; 429 không retry spam; offline cache RAM exact-key đọc được, miss không fetch; retry list/search tách.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Cài thứ tự state §4.2, helper thuần và localized feedback; count chỉ khi meta hợp lệ. Offline/stale banner với data; CTA retry theo query gặp lỗi; 429 respect Retry-After. Không hứa search offline sau restart. Không hiện empty lúc đang debounce/restoring.
- [x] Chạy lại gate: `src/features/search/searchStatus.test.ts; src/features/search/SearchScreen.test.tsx; BE test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "fix(mob): isolate search loading errors and offline results"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-11 — Settings Layout

**Files (File):** mobile/app/(tabs)/settings.tsx; mobile/src/features/settings/SettingsSection.tsx; SettingsScreen.test.tsx; UI seeds.

**Consumes (Đầu vào):** CatalogueSurface, catalogueTheme, LanguageSettings, StorageSettings.

**Produces (Đầu ra):** SettingsSection({title,icon,children}), SettingsScreen().

- [ ] Viết ca kiểm thử/đối chiếu: Màn Settings có 2 nhóm chức năng cũ, tiêu đề dịch, scroll/safe area; không thay provider/clearStorage; bỏ text debug production; không placeholder controls.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Dùng hero nhỏ, ScrollView maxWidth từ CatalogueSurface, nhóm card paper và header icon. Mount LanguageSettings/StorageSettings hiện có một lần, không bọc card lồng card vô ích. Các nhóm appearance/about chỉ đưa vào khi MP-14/15 có dữ liệu thật; không fake toggle. Seed heading cùng commit.
- [x] Chạy lại gate: `src/features/settings/SettingsScreen.test.tsx; BE test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): organize settings with heritage editorial sections"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-12 — Language Settings Redesign

**Files (File):** mobile/src/features/settings/LanguageSettings.tsx và .test.tsx; UI seeds nếu thiếu.

**Consumes (Đầu vào):** I18nProvider, LOCALES, SettingsSection, VisitorIcon.

**Produces (Đầu ra):** LanguageSettings giữ export và setLocale hiện có.

- [ ] Viết ca kiểm thử/đối chiếu: 6 radio, đúng 1 checked, chọn English lưu en vào locale storage, runtime labels đổi, không reset search raw/filter/tab; selected no-op; focus 48dp.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Thay border/padding và check icon bằng catalogueTheme; tự danh các ngôn ngữ giữ nguyên, accessibilityLanguage toBcp47, radio checked. Chỉ gọi setLocale khi khác; không thêm AsyncStorage key. Kiểm regression LanguageSettings cũ, cache CMS override giữ nguyên.
- [x] Chạy lại gate: `src/features/settings/LanguageSettings.test.tsx; src/features/settings/SettingsScreen.test.tsx; BE test:seed nếu đổi key`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): refine language selection with accessible editorial radios"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-13 — Storage Settings Redesign

**Files (File):** mobile/src/features/settings/StorageSettings.tsx/.test.tsx; formatStorageBytes.ts/.test.ts; UI seeds; không sửa storage-usage.ts.

**Consumes (Đầu vào):** STORAGE_GROUPS, clearStorage, getMediaUsage, countCatalogue, useFocusEffect, I18nProvider.

**Produces (Đầu ra):** StorageSettings giữ export; formatStorageBytes(bytes,locale):string; typed result target/failedGroups.

- [ ] Viết ca kiểm thử/đối chiếu: Confirm/Hủy từng loại, clear all offline không treo, 4 nhóm, session và persist:false giữ; ảnh/null usage không 0 B; one group reject báo đúng group, nhóm khác tiếp tục; double confirm 1 batch; locale đổi giữ target/result dịch mới; refresh stale/unmount guard; search không tính vào catalogue.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Tổ chức row label/usage + clear; confirm inline wrap và error tone; không fake dung lượng. Giữ allSettled, useSyncExternalStore subscribe, focus refresh. Guard pending ref; structured result dịch khi render, latest locale; cập nhật usage theo generation; không xóa toàn client, không sửa resetQueries/LRU. Format 1024 B/KB/MB bằng formatNumber, giữ shared formatter. TV2 review trước merge, nếu chưa có review ghi pending, không tuyên bố cache nghiệm thu.
- [ ] Chạy lại gate: `src/features/settings/StorageSettings.test.tsx; src/features/settings/formatStorageBytes.test.ts; BE test:seed; review TV2`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): localize cache management while preserving storage operations"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-14 — Appearance và Accessibility Settings

**Files (File):** mobile/src/features/settings/AppearanceSettings.tsx/.test.tsx; mobile/app/(tabs)/settings.tsx; UI seeds.

**Consumes (Đầu vào):** useTheme, useReducedMotion, SettingsSection.

**Produces (Đầu ra):** AppearanceSettings() chỉ đọc trạng thái hệ điều hành.

- [ ] Viết ca kiểm thử/đối chiếu: Light/dark và reduced motion true/false đúng; khi native hook đổi thì text đổi; không switch/onPress giả; không ghi storage hoặc đổi global theme.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Hai nhóm Giao diện và Trợ năng, icon moon/sun/accessibility, text “Theo hệ thống” và status localized. Giữ provider hiện có, không mở hệ thống setting giả hoặc cài đặt theme thủ công. Seed 6 locale.
- [x] Chạy lại gate: `src/features/settings/AppearanceSettings.test.tsx; BE test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): display system appearance and reduced motion settings"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-15 — About Application

**Files (File):** mobile/src/features/settings/AboutSettings.tsx/.test.tsx; mobile/app/(tabs)/settings.tsx; UI seeds.

**Consumes (Đầu vào):** Constants.expoConfig?.version, appConfig.appEnv.

**Produces (Đầu ra):** AboutSettings().

- [ ] Viết ca kiểm thử/đối chiếu: Version thật 0.1.0 khi config trả giá trị đó; version null→unknown; dev có env, staging/production không có debug; không render API URL/DSN/token; không link giả.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Hiển thị branding, version localized, nhãn development chỉ ở appEnv development. Không hardcode build/version, không thêm contact/privacy links nếu không có nguồn chính thức. Không yêu cầu permission mới.
- [x] Chạy lại gate: `src/features/settings/AboutSettings.test.tsx; BE test:seed`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "feat(mob): present truthful application information in settings"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-16 — Localization, Dark Mode và Accessibility

**Files (File):** Các file MP-02–15 cần chỉnh; các test cùng feature; public-ui-strings.ts/.spec.ts.

**Consumes (Đầu vào):** catalogueTheme, I18nProvider, locale format, Expo Tabs.

**Produces (Đầu ra):** UI đủ 6 locale, touch/focus/contrast, no clipping.

- [ ] Viết ca kiểm thử/đối chiếu: 6 locale mounted với CMS override/fallback, placeholder params khớp; locale change search lang đúng, giữ raw/filter; tab label dài 320dp/2× không clip; dark contrast; storage result đổi locale; keyboard focus; icon load error không che label.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Audit literal strings và seed key; không thêm key trùng. Chạy guard scan mobile; dùng localized plural/count/formatBytes. Đảm bảo semantics roles/checked/selected và icon decorative, touch 48dp, font scaling. Nếu native chưa có device chỉ ghi Web/test evidence. Không tắt allowFontScaling để pass layout.
- [ ] Chạy lại gate: `src/features/search/SearchScreen.test.tsx; src/features/navigation/VisitorTabs.test.tsx; src/features/settings/SettingsScreen.test.tsx; BE test:seed; Web QA`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "fix(mob): harden visitor shell localization and accessibility"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-17 — Regression và Performance

**Files (File):** mobile/src/features/search/visitor-shell-regression.test.tsx; test hiện có; docs task ledger.

**Consumes (Đầu vào):** Tất cả feature; query client/room API/fixtures hiện có.

**Produces (Đầu ra):** Integration regression và evidence hiệu năng.

- [ ] Viết ca kiểm thử/đối chiếu: Home→Rooms→Search→Detail→Back giữ query/filter/scroll hợp lý; Settings đổi locale rồi về Search; 150 items phân trang 12, 0 detail fan-out; no GLB/audio trước Detail; cache persist:false; 4 tab vẫn route đúng; clear cache không xóa session; bundle <=4 MiB mỗi platform.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Dùng mocked public API fixture, deferred response và fake timer; test page 12/24/150, không tự tải tất cả. Chạy regression Home/Catalogue/Detail/audio/i18n/offline, typecheck lint full Jest, BE seed, FE translation regression. Đo Hermes Android/iOS export và tổng font asset riêng; không suy FPS từ test. Nếu vượt budget, không tự nâng, ghi số và tìm nguyên nhân.
- [x] Chạy lại gate: `src/features/search/visitor-shell-regression.test.tsx; full quality gates §9`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "test(mob): verify visitor shell navigation query and cache budgets"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

### MP-18 — Visual QA và Handoff

**Files (File):** docs/tasks/mobile-visitor-shell-redesign.md; docs plan nếu scope thay đổi.

**Consumes (Đầu vào):** Kết quả thực tế MP-01–17, review TV1/TV2, CI.

**Produces (Đầu ra):** Ledger thật, PR title/description, blockers.

- [ ] Viết ca kiểm thử/đối chiếu: Kiểm AC-01–18, ảnh/trace thật, review diff, không đánh dấu native/seed/TV2 pass khi thiếu evidence.
- [ ] Chạy ca kiểm thử tập trung hoặc kiểm baseline, lưu lỗi đúng kỳ vọng; không chấp nhận fail do mock/fixture sai.
- [x] Triển khai: Fetch dev lại, review file ownership, kiểm Git diff/status; chạy Expo Web light/dark 6 locale và viewport matrix, actual public API read-only + fixture riêng. Native Android/iOS, font 2×, TalkBack/VoiceOver, keyboard/safe area, cache clear chỉ trên môi trường test. Ghi SHA/lệnh/exit code/pass fail skip, đường dẫn evidence, reviewer. Không tự push/merge.
- [ ] Chạy lại gate: `git diff origin/dev...HEAD --stat; git diff --check; git status --short; quality gates §9, QA matrix`. Với chuỗi file test, dùng `npm test -- --runInBand --runTestsByPath` theo hướng dẫn đầu mục; lệnh shell chạy theo thư mục tương ứng. Yêu cầu pass hoặc ghi blocker, không bỏ test cũ để xanh.
- [x] Review diff scoped; commit `git commit -m "docs(mob): record visitor shell redesign verification evidence"` sau khi stage đúng file của slice. Cập nhật ledger SHA/lệnh thực, không tạo commit rỗng.

## 9. Quality gates và nghiệm thu

```bash
git fetch origin dev
git status --short
cd mobile
npm run typecheck
npm run lint
npm test -- --runInBand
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

Dùng timeout mặc định trước; nếu tái hiện timeout baseline ở test locale, ghi test lỗi và rerun `--testTimeout=20000` như #260 (không che lỗi mới). Nếu `perf:bundle` lỗi `spawnSync npx ENOENT` Windows, ghi exit code và export trực tiếp `npx expo export --platform android --output-dir <temp-android>` và iOS tương ứng, đo Hermes bundle theo script hiện có; xem lại lệnh `--dump-sourcemap` nếu script yêu cầu. Cấu hình EXPO_PUBLIC_API_URL đúng môi trường được phép; không commit env. Mức tham khảo #260: Android 3.734.496 byte, iOS 3.735.908 byte tại `09fc4ed`, không coi là số đo PR này. Budget mỗi Hermes bundle ≤4.194.304 byte; ghi thêm dung lượng icon font/assets và cold-start impact, không cộng nhầm vào JS bundle; không tự thay budget. Kiểm npx expo install --check nếu thêm dependency trực tiếp.

| ID | Điều kiện nghiệm thu | Checkpoint |
|---|---|---|
| AC-01 | Baseline và branch xác thực, scoped, tài liệu khớp | MP-01/18 |
| AC-02 | Font icon local, fallback không chặn tab, chỉ dependency đã có | MP-02 |
| AC-03 | 4 tab đúng route/order, icon active/inactive, safe area, giữ back/state | MP-03 |
| AC-04 | API đúng q/roomId/lang/page/pageSize=12, validate meta và projection | MP-04 |
| AC-05 | Debounce 300ms, clear/blur cancel, 0 request blank, không persist/history | MP-05 |
| AC-06 | Search thật từ tab, input/clear/count, no placeholder CTA | MP-06 |
| AC-07 | Room filter server-side, phòng đổi/lỗi xử lý đúng, không fan-out | MP-07 |
| AC-08 | Result card contain 4:3, placeholder/identity, room metadata thật | MP-08 |
| AC-09 | Page theo meta, dedupe, retry page, route đúng, stale lookup không push | MP-09 |
| AC-10 | Idle/loading/empty/error/offline/stale phân biệt, không render kết quả sai key | MP-10 |
| AC-11 | Settings editorial nhóm card, giữ chức năng và provider | MP-11 |
| AC-12 | 6 radio locale, lưu và đổi runtime không reset tab/search | MP-12 |
| AC-13 | Xóa cache xác nhận, một batch, lỗi từng loại, session giữ, usage thật | MP-13 |
| AC-14 | Theme/reduced motion read-only đúng OS, không switch giả | MP-14 |
| AC-15 | Version thật, không debug production hoặc leak config | MP-15 |
| AC-16 | 6 locale, Light/Dark, focus/touch 48dp, 320–768dp, fontScale 1/1.3/2 | MP-16 |
| AC-17 | Regression flow, request bound, no media trước Detail, bundle ≤4 MiB | MP-17 |
| AC-18 | Evidence đầy đủ, review owner, native/CMS pending đúng, không push | MP-18 |

## 10. Bàn giao

QA matrix và evidence ledger ở task file. Mỗi gate ghi SHA thực; nếu HEAD thay đổi sau chạy test, chỉ rõ test nào cần rerun. Cần TV1 review Tabs và TV2 review Storage; không yêu cầu sửa phần cache của họ. Nếu có blocker device, EAS build, CMS staging hoặc owner, ghi `PENDING_DEVICE`, `PENDING_ENV`, `PENDING_TV1`, `PENDING_TV2`. Web fixture/Jest không thay thế native. Không tuyên bố E14-03 pass: Maestro harness chưa thấy trên baseline và thuộc PR tiếp theo.

Sau PR này: Mobile Deep Link Navigation (MOB-E4-05), Web–Mobile Helper Parity (MOB-E4-04/E6-03), Visitor E2E (MOB-E14-03, phụ thuộc TV5); Audio Offline Cache còn pending TV2. On-demand 3D Viewer Web vẫn hoãn.
