# Kế hoạch triển khai — Mobile Homepage Redesign

> **Dành cho agent triển khai:** dùng `superpowers:executing-plans` hoặc `superpowers:subagent-driven-development`, kết hợp TDD. Thực hiện từng checkpoint theo thứ tự, kiểm chứng trước commit. Đây là tài liệu đề xuất để TV3 duyệt, không phải báo cáo tính năng đã chạy.

**Mục tiêu (Goal):** thay màn Trang chủ placeholder bằng trải nghiệm chào đón khách tham quan mang phong cách Contemporary Heritage Editorial, dẫn đến phòng, bộ sưu tập 2D, hiện vật và tham quan 3D.

**Kiến trúc (Architecture):** route Home sở hữu điều hướng, `useHomeContent` dùng lại query phòng và cache hiện có; helper thuần chọn dữ liệu published, các section trình bày từ props. Kế thừa token, surface, CTA, RoomCard và ExhibitCatalogueCard từ PR #256; không tạo theme hoặc data layer song song.

**Công nghệ (Tech Stack):** Expo SDK 52, React Native, TypeScript strict, Expo Router, expo-image, TanStack Query, Zod, Jest/RNTL, StyleSheet, CMS translation hiện có. Không thêm dependency.

**Đặc tả (Spec):** [PUBLIC_PORTAL_DESIGN.md](https://github.com/ailabs26/ailabs-museum/blob/1344c177a123333401c4d69ebe80402e52280975/docs/architecture/fe/PUBLIC_PORTAL_DESIGN.md) §4, §6, §11–14; [Mobile Catalogue Plan](./mobile-catalogue-redesign-plan.md); [Mobile i18n Plan](./mobile-visitor-i18n-plan.md); [Web HomePage](https://github.com/ailabs26/ailabs-museum/blob/1344c177a123333401c4d69ebe80402e52280975/front-end/src/pages/client/HomePage.tsx). Áp dụng tinh thần thiết kế Web cho Mobile, không port DOM/CSS hoặc carousel Web nguyên xi.

- Chủ sở hữu: TV3. Homepage là phần nội dung thực được giao trong comment của `mobile/app/(tabs)/index.tsx`; không có task redesign Home độc lập trong WBS gốc. Liên quan MOB-E2-02/03, E4-01/02/03, E10-01/02/03; không tính lại SP của task đã merge.
- Nhánh: `feat/mob-homepage-redesign` → `dev`.
- Title PR: `feat(mob): redesign visitor homepage with heritage editorial layout`.
- Baseline khảo sát ngày 09/12/2026: `dev@1344c177a123333401c4d69ebe80402e52280975`, merge PR #256 Catalogue; kế thừa #248 i18n. Tại lúc kiểm tra, Mobile và Front-end CI pass, Back-end và Front-end E2E đang chạy. Không coi đây là kết quả của nhánh tương lai.
- Fetch lại trước khi tạo branch; nếu dev mới thay đổi contract liên quan, cập nhật plan và test baseline. Không ghi đè công việc thành viên khác.

## 1. Hiện trạng đã đối chiếu

| Nguồn | Hiện trạng / hệ quả |
|---|---|
| `mobile/app/(tabs)/index.tsx` | AppHeader teal, copy placeholder hiển thị appEnv, một link `/rooms`; chưa có Home content hoặc i18n. |
| `mobile/src/features/catalogue/room-queries.ts` | `useRoomsQuery()` và `useRoomQuery(slug)` với `roomKeys.list()`/`detail(slug)`, AbortSignal; detail disabled nếu slug không có. |
| `mobile/src/features/scene3d/publicRoomApi.ts` | GET `/rooms` trả id/slug/name/description/i18n, không có ảnh phòng/count; detail có exhibits, image nullable, audio/model optional; schema kiểm roomId, slug và model URL. |
| `mobile/src/features/catalogue/catalogueTheme.ts` | Token light/dark ivory/forest/charcoal/bronze; `useCatalogueTheme()` theo OS; system serif đã dùng. |
| `CatalogueSurface.tsx`, `RoomCard.tsx`, `ExhibitCatalogueCard.tsx`, `CatalogueFeedback.tsx` trong `mobile/src/features/catalogue/` | Surface maxWidth 600dp, CTA Link/Pressable 48dp, RoomCard CTA độc lập; card ảnh 4:3 contain và fallback, feedback loading/error/empty/offline. |
| `localizeContent.ts`, `exhibit-detail.ts` | Localize ở presentation, không mutate DTO, alt VI/EN và fallback tên. |
| `mobile/app/exhibit/[exhibitId].tsx` | Nhận `{ exhibitId, slug }` hoặc roomSlug; dùng cache room; giữ contract. |
| `mobile/app/room/[slug].tsx` | Route trải nghiệm 3D hiện hữu, tự quản lifecycle và fallback; Home không import scene. |
| `mobile/src/core/query/query-client.ts` | staleTime 5 phút, persist 7 ngày, retry/backoff dùng chung; giữ nguyên. |
| `mobile/app/(tabs)/_layout.tsx` | Bốn tab đã có i18n; không thay tab bar toàn app. |
| `back-end/src/database/seeds/public-ui-strings.spec.ts` | Guard web và allowlist mobile literal `t`/`latestT.current`; file có key mới phải nằm trong coverage. |
| `mobile/src/components/feedback/OfflineBanner.tsx` | Global OfflineAware bọc app, tự xử lý safe area, copy VI nằm ngoài phạm vi Home. |

## 2. Phạm vi và bất biến

- Chỉ Homepage và component/helper mới trong `mobile/src/features/home/`; reuse Catalogue components qua import. Không redesign Rooms/Catalogue/Detail/Search/Settings, không đổi RootStack, TabBar, theme global, 3D/AR, guided tour, cache infrastructure, auth, analytics hay CI infra.
- Chỉ sửa backend seed UI và test coverage nếu thêm key; không đổi API, DB schema, CMS, env/port. Không seed DB staging/production khi chưa được cấp phép.
- Giữ route `/rooms`, `/catalogue/[slug]` params `{ slug }`, `/room/[slug]` params `{ slug }`, `/exhibit/[exhibitId]` params `{ exhibitId, slug }`. Không tạo route `/tour` trên mobile; không thêm deep link mới.
- Không thêm carousel, timer, video, autoplay, particle, GLB viewer, WebGL Canvas, animation entrance hoặc font tải mạng. Một Hero poster tĩnh; đổi locale/theme không đổi hiện vật nếu input danh tính không đổi.
- Không tự tải GLB/audio, không import scene runtime hoặc offline prefetch vào Home. Chỉ một room list query, tối đa một room detail query cho phòng đầu tiên theo thứ tự API. Không query từng card, không fan-out nếu phòng đầu rỗng/lỗi. Retry/backoff và stale refresh theo query hiện hữu; giới hạn này là số query identity, không phải cam kết số HTTP tuyệt đối khi retry.
- Không dùng ảnh AI/mock trong app, không bịa room image/count, material/era, “phổ biến nhất”, rating, ngày tháng, lịch sử. Ảnh hiện vật published từ DTO; motif chỉ là trang trí. Featured nghĩa là giới thiệu theo thứ tự CMS, không phải xếp hạng.
- Sáu locale vi/en/fr/zh/ko/ja; dùng `I18nProvider`, `localizeRoom`, `localizeExhibit`, `resolveAltText`. CMS-first, cached translation, VI fallback; không thêm i18next. Seed key và test đi cùng caller; bảo toàn Admin override.
- Giữ cache public và stale data; phân biệt restoration/pending, offline chưa cache, lỗi, empty. Không hiển thị raw API error, URL/token hoặc `appEnv` cho visitor. Không hứa ảnh/audio xem offline nếu chưa tải.
- Không làm lại task của TV2/TV4/TV5. MC-11 localization OfflineRoomButton chờ TV2 và không nằm trong Home; không mount control đó trên Home. Không làm Maestro E14-03 tại đây.

## 3. Đặc tả thiết kế V1 (đề xuất cho TV3)

### 3.1. Bố cục

```text
Safe area + 4 tab hiện hữu (tab bar ở đáy, không render lại)
┌────────────────────────────────────┐
│ AURA MUSEUM · Bộ sưu tập di sản số  │
│ Chạm vào di sản.                   │
│ Khám phá theo cách của bạn.        │
│ Copy giới thiệu ngắn               │
│ [Ảnh published 4:3, contain]       │
│ Tên hiện vật · Xem chi tiết        │
│ [Khám phá bộ sưu tập]              │
│ [Tham quan 3D] (có phòng + flag)   │
├────────────────────────────────────┤
│ Phòng trưng bày · Xem tất cả       │
│ RoomCard (tối đa 2)                │
├────────────────────────────────────┤
│ Hiện vật nổi bật                   │
│ ExhibitCatalogueCard (tối đa 3)    │
│ [Xem bộ sưu tập của phòng]         │
├────────────────────────────────────┤
│ Hai cách khám phá di sản           │
│ 3D / Lắng nghe thuyết minh         │
│ CTA thật đến phòng hoặc detail     │
└────────────────────────────────────┘
```

- Dùng `CatalogueSurface` maxWidth 600dp và một ScrollView dọc, padding 16, gap section 24, không ScrollView/FlatList lồng. Số card cố định nên không cần virtualization. Không hero full-screen, không height cố định theo viewport. Hero tự tăng chiều cao theo font scale.
- Hero riêng nền charcoal #17221F, chữ #F2E9DB, motif vòng tròn bronze #B28B56 opacity thấp, không che text/ảnh. Có thể reuse `CatalogueHero` nếu không cắt copy quan trọng ở font scale lớn; ưu tiên `HomeHero` cục bộ dùng cùng token và `CatalogueAction`, không sửa global component vì Home. H1 30–32dp, H2 22–24dp, body 16dp, caption 14dp; system serif theo `headingFont`, chức năng sans. Không ép chữ uppercase tên CMS. Đảm bảo ký tự VI/CJK và fallback font hệ thống.
- Hero media 4:3, `contentFit="contain"`, radius 12, width 100%, giữ frame khi ảnh lỗi. Không ép background transparent, không crop hiện vật. Nếu không có ảnh, motif trung tính thay frame ảnh, không tạo tên/link hiện vật giả. Nếu ảnh thật lỗi thì placeholder cùng tỷ lệ, tên/link thật vẫn còn.
- CTA chính “Khám phá bộ sưu tập” → `/rooms`; CTA phụ “Tham quan 3D” → phòng đầu tiên khi có slug hợp lệ và `isFeatureEnabled('scene3d')`. Trên Hero nền tối dùng CTA sáng tương phản hoặc `on-hero` outline theo token; không chỉ dựa màu để phân biệt. Hai CTA xếp dọc, minHeight 48dp, text wrap. Room preview dùng RoomCard nếu flag 3D bật. Nếu flag tắt, cần prop `show3d?: boolean` mặc định true trên RoomCard (chỉ khi cần; test mặc định và Home false), không sửa logic 3D engine; cách khác dùng HomeRoomPreview cục bộ tái sử dụng CatalogueAction, tránh fork toàn bộ RoomCard. Chốt phương án ưu tiên prop optional `show3d` và test hồi quy Rooms.
- Room preview tối đa hai summary theo API order, name/description localized, không OfflineRoomButton, không số hiện vật suy diễn từ summary. “Xem tất cả phòng” → `/rooms`. Giữ tiêu đề phòng khi thiếu mô tả, không bổ sung ảnh giả.
- Featured tối đa ba card của phòng đầu, theo `displayOrder` tăng rồi ID tăng bằng so sánh chuỗi xác định. Dùng `ExhibitCatalogueCard` hiện có, một cột, ảnh 4:3; không truyền localized object vào cache. Hero có thể trùng một card featured (cố ý để giữ thứ tự CMS; dùng cùng URL/cache, không thêm request detail). Không sao chép `ExhibitCatalogueList` FlatList vào ScrollView.
- Khối trải nghiệm dưới cùng: nền paper, copy ngắn giới thiệu 3D khi flag bật và thuyết minh chỉ có ở một số hiện vật. CTA 3D chỉ khi có phòng. Audio CTA “Xem hiện vật có thuyết minh” chỉ khi một trong ba featured thực sự có `audio.vi` hoặc `audio.en` với URL; đi Detail đúng ID/slug, không phát ngay. Nếu chưa biết track, CTA chung `/rooms` hoặc không có CTA audio riêng; không bịa demo audio. Không ảnh phòng giả.
- Màu dùng đúng `catalogueTheme` từ #256, không thêm palette global. 320–768dp, font scale 1/1.3/2, light/dark, text VI/EN/FR/ZH/KO/JA; CTA 48dp, chữ thường ≥4.5:1, chữ lớn và biên điều khiển/focus ≥3:1; bronze nhạt chỉ trang trí. Native screen reader cần chạy thật mới xác nhận.

### 3.2. Dữ liệu và lựa chọn xác định

```ts
// homeContent.ts — type-only imports, không kéo engine runtime
export type HomeExhibit = { roomSlug: string; exhibit: PublicRoomExhibitPayload };
export type HomeSelection = {
  rooms: readonly PublicRoomSummary[];
  firstRoom: PublicRoomSummary | undefined;
  featured: readonly HomeExhibit[];
  hero: HomeExhibit | undefined;
  audio: HomeExhibit | undefined;
};
export function selectHomeContent(
  rooms: readonly PublicRoomSummary[] | undefined,
  detail: PublicRoomPayload | undefined,
): HomeSelection;
```

- `rooms` đầu ra = tối đa hai summary hợp lệ, bảo toàn thứ tự API; `firstRoom` = summary đầu tiên. Input schema đã validate, helper không sửa schema. Nếu chưa có list thì không dùng detail từ cache phòng bất kỳ để đoán featured.
- Chỉ dùng detail nếu `detail.id === firstRoom.id` và `detail.slug === firstRoom.slug`; nếu khác, bỏ toàn bộ featured/hero/audio. Sort bản sao exhibits, không mutate. Featured = ba đầu tiên; hero = phần tử đầu tiên trong featured có `image.url.trim()` khác rỗng; audio = phần tử đầu tiên có track thực. Không scan phòng khác; không query thêm nếu thiếu ảnh hoặc audio. Mọi phần tử gắn roomSlug cùng nguồn.
- Locale không phải input của selection; component trình bày dùng helper localize; không sort theo tên dịch. Href và ảnh của hero lấy từ cùng `HomeExhibit`. Dùng key `${roomSlug}:${exhibit.id}:${uri}` để cô lập state lỗi ảnh; locale không nằm trong key.

### 3.3. Hook dữ liệu và trạng thái

```ts
// useHomeContent.ts
export type HomeLoadState = 'loading' | 'offline' | 'error' | 'empty' | 'ready';
export type HomeContent = HomeSelection & {
  roomsState: HomeLoadState;
  featuredState: HomeLoadState;
  retryRooms: () => void;
  retryFeatured: () => void;
};
export function useHomeContent(): HomeContent;
```

- Gọi `useRoomsQuery()` một lần, `useRoomQuery(list.data?.[0]?.slug)` một lần theo hook order; detail disabled khi không có slug. `selectHomeContent` memo theo list.data và detail.data, locale không refetch. Không đưa dữ liệu query vào useState. Không cancelQueries toàn client khi unmount vì Catalogue/Detail có thể dùng chung.
- List có cache (kể cả `[]`): dùng ngay, trạng thái ready/empty, không che do refetch lỗi hoặc paused. List chưa có dữ liệu: `isWaitingForNetwork` → offline; `isPending` → loading (kể cả IsRestoringProvider); `isError` → error; còn lại loading. Không show Empty khi chưa restore.
- Featured: nếu list không có data, không tạo feedback thứ hai lặp lỗi; UI chỉ feedback của list, ẩn featured content/feedback cho đến khi list xác định. List rỗng → featured empty, UI có thể bỏ section featured và giữ một thông báo empty chung. Khi firstRoom có, detail matching cache dùng ngay kể cả stale; exhibits rỗng → empty. Detail chưa có → phân biệt paused/pending/error như list. Nếu detail mismatch → không render cũ; khi pending/fetching báo loading, khi settle với mismatch báo error generic và retry đúng query. Giữ Room preview khi detail lỗi.
- `retryRooms` gọi list.refetch, `retryFeatured` chỉ gọi detail.refetch khi firstRoom tồn tại; không click retry offline khi chưa có mạng, dùng phản ứng onlineManager/reconnect hiện có. Không thêm effect fetch tay hoặc cache warming.
- Cold online với cache rỗng: mục tiêu một GET `/rooms` + một GET detail của phòng đầu tiên khi thành công không retry. Cache nóng: theo staleTime 5 phút và query client hiện hữu. Không query riêng khi mở Detail; route dùng lại roomKeys. Không tạo request translation riêng cho Home ngoài provider. Không tạo loader model.

### 3.4. Copy và key

Dùng literal `t('key', 'fallback')` để seed guard đọc được. Đối chiếu bản VI seed chính xác trước khi reuse; không thay nội dung key shared làm ảnh hưởng Web. Các key mới nằm `ui.mobile.home.*` và đủ 6 ngôn ngữ (không dịch tên CMS bằng t). Bảng dưới là copy VI đề xuất; bổ sung bản dịch EN/FR/ZH/KO/JA cùng commit.

| Key | VI fallback |
|---|---|
| `ui.mobile.home.badge` | Bộ sưu tập di sản số |
| `ui.home.title.first` | Chạm vào di sản. |
| `ui.home.title.second` | Khám phá theo cách của bạn. |
| `ui.mobile.home.intro` | Khám phá các hiện vật đã xuất bản và chọn cách trải nghiệm phù hợp với bạn. |
| `ui.mobile.home.explore` | Khám phá bộ sưu tập |
| `ui.mobile.catalogue.open-3d` | Tham quan 3D |
| `ui.mobile.catalogue.open-detail` | Xem chi tiết |
| `ui.mobile.catalogue.image-missing` | Chưa có ảnh hiện vật |
| `ui.mobile.home.rooms-title` | Phòng trưng bày |
| `ui.mobile.home.all-rooms` | Xem tất cả phòng |
| `ui.home.featured.title` | Hiện vật nổi bật |
| `ui.home.featured.description` | Một số hiện vật theo thứ tự trưng bày |
| `ui.mobile.home.featured-room` | Xem bộ sưu tập của phòng |
| `ui.home.featured.loading` | Đang tải hiện vật nổi bật… |
| `ui.home.featured.load-error` | Không tải được hiện vật nổi bật |
| `ui.rooms.loading` | Đang tải danh sách phòng… |
| `ui.rooms.load-error` | Không tải được danh sách phòng |
| `ui.rooms.empty` | Chưa có phòng trưng bày công khai. |
| `ui.rooms.no-exhibits` | Phòng này chưa có hiện vật được xuất bản. |
| `ui.mobile.offline.not-cached` | Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại. |
| `ui.common.load-failed-detail` | Vui lòng kiểm tra kết nối rồi thử lại. |
| `ui.home.story.title` | Hai cách khám phá di sản |
| `ui.home.story.tour.title` | Tham quan trong không gian 3D |
| `ui.mobile.home.story-3d` | Khám phá các phòng trưng bày trong không gian 3D. |
| `ui.home.story.audio.title` | Lắng nghe thuyết minh |
| `ui.home.story.audio.text` | Một số hiện vật có thuyết minh âm thanh trên trang chi tiết. |
| `ui.mobile.home.audio-cta` | Xem hiện vật có thuyết minh |

`AURA MUSEUM` là brand, không dịch. Nếu flag 3D tắt thì dùng tiêu đề mới `ui.mobile.home.story-title` / “Khám phá di sản” thay cho “Hai cách…” và ẩn toàn bộ lời mời 3D. Không thêm quảng cáo WebXR/không cần cài đặt vào app native. Seed guard `MOBILE_VISITOR_FILES` chỉ thêm các file thật có literal key; không làm yếu assert nonempty hoặc bỏ test Web.

Nhãn và lời dẫn dùng key riêng cho Mobile vì CMS đang ghi đè key web bằng nội dung nhắc WebXR và trình duyệt. Hai dòng tiêu đề tiếp tục dùng key chung.

## 4. File map và quyền sở hữu

| File | Trách nhiệm / checkpoint |
|---|---|
| `docs/plans/mobile-homepage-redesign-plan.md`, `docs/tasks/mobile-homepage-redesign.md` | MH-01/12 tài liệu và evidence |
| `mobile/src/features/home/homeContent.ts`, `.test.ts` | MH-02 selector thuần và model dữ liệu |
| `mobile/src/features/home/useHomeContent.ts`, `.test.tsx` | MH-03 query + trạng thái + retry |
| `mobile/src/features/home/HomeHero.tsx`, `.test.tsx` | MH-04/08 poster, brand và CTA |
| `mobile/app/(tabs)/index.tsx` | MH-04/05/06/07/09 route composition, navigation |
| `mobile/src/features/home/HomeRoomsSection.tsx`, `.test.tsx` | MH-05 preview và link tất cả phòng |
| `mobile/src/features/catalogue/RoomCard.tsx`, `.test.tsx` | MH-05 prop optional show3d; default giữ nguyên; không chạm offline |
| `mobile/src/features/home/HomeFeaturedSection.tsx`, `.test.tsx` | MH-06 featured và feedback riêng |
| `mobile/src/features/home/HomeExperienceSection.tsx`, `.test.tsx` | MH-07 khối giới thiệu và CTA điều hướng |
| `mobile/src/features/home/home-route.test.tsx` | MH-04–11 integration mounted route, cache, i18n, focus/state |
| `back-end/src/database/seeds/public-ui-strings.ts`, `.spec.ts` | MH-04–10 seed/caller coverage; review cùng code slice |

Không tạo `HomeThemeProvider`, `HomeApi`, `HomeCache`, `HomeCarousel`, `HomeCanvas` hoặc component trùng chức năng Catalogue. Nếu test runner cần fixture, tạo `mobile/src/features/home/home-fixtures.ts` chỉ import trong test hoặc dùng fixture inline; không đưa fixture vào runtime bundle.

## 5. Checkpoint triển khai

Mỗi slice: viết test RED, chạy xác nhận fail đúng kỳ vọng, làm code tối thiểu, chạy GREEN và typecheck/lint; review `git diff --check`, stage file liên quan, commit Conventional Commit. Nếu code và seed/test phụ thuộc chặt, gộp cùng một commit và ghi SHA tương ứng cho từng ID trong Task, không tạo commit rỗng. Lệnh tập trung dưới đây chạy từ `mobile/`; seed chạy từ `back-end/`. Tất cả kết quả đang TODO.

### MH-01 — Baseline và inventory

**Files:** hai tài liệu; đọc source ở §1 và PR #248/#256. **Consumes:** dev hiện hành. **Produces:** baseline SHA, log test, ảnh trước khi sửa.

- [ ] `git fetch origin`; kiểm `git status --short` và `git rev-parse origin/dev`; tạo worktree/branch từ dev đã xác minh, không reset thay đổi người dùng.
- [ ] Đọc `mobile/.env.example`; cấu hình local bằng env được phép, không commit `.env`. Chạy `npm ci` nếu cần, typecheck/lint/full Jest, backend `npm run test:seed`; ghi pass/fail/skip và baseline CI.
- [ ] Chụp Home placeholder trên Expo Web hoặc native, 390×844; ghi API request và config không chứa secret. Không gọi ảnh mock là screenshot.
- [ ] Commit tài liệu: `docs(mob): plan visitor homepage redesign`.

### MH-02 — Selection dữ liệu giới hạn

**Files:** tạo `homeContent.ts`, `homeContent.test.ts`. **Consumes:** `PublicRoomSummary`, `PublicRoomPayload`. **Produces:** `HomeSelection`, `HomeExhibit`, `selectHomeContent` đúng §3.2.

- [ ] Test `selects first two rooms and first three ordered exhibits`: room list B,A,C, detail B có order 2,1,1,3 và ID b,a,c,d → featured a,c,b; hero chỉ ảnh có URL trong ba; audio chọn track đầu thực. Freeze input, assert không mutate.
- [ ] Test `does not use mismatched room detail or scan other rooms`: detail A trong khi B đầu, list undefined/empty, firstRoom không ảnh/audio, whitespace URL; featured/hero/audio đúng giới hạn.
- [ ] Implement selector thuần, chỉ type imports. Không thêm dependency hay query. Chạy `npm test -- --runInBand src/features/home/homeContent.test.ts`.
- [ ] Commit: `feat(mob): select bounded published homepage content`.

### MH-03 — Dùng lại room queries và cache

**Files:** tạo `useHomeContent.ts`, `.test.tsx`. **Consumes:** MH-02 + `useRoomsQuery`, `useRoomQuery`, `isWaitingForNetwork`. **Produces:** `HomeContent`, `useHomeContent` theo §3.3.

- [ ] Test `requests only list and first room detail`: mock publicRoomApi có 9 rooms, resolve list rồi B; assert list gọi 1 lần, detail B 1 lần, không fetch A/C. Dùng QueryClient riêng retry false/staleTime Infinity trong test.
- [ ] Test `restores cached content without false empty or duplicate fetch`: IsRestoringProvider, cached list/detail, offline paused, empty list, stale refetch fail; assert loading/offline/error/empty/ready đúng. Test retry list/detail riêng và disabled detail khi slug undefined.
- [ ] Test `ignores delayed detail of previous first room`: list B→A, B resolve muộn, không có hero B khi A active; detail mismatch same slug/different id cũng không render. Dùng AbortSignal sẵn có, không cancel shared query.
- [ ] Implement hook theo §3.3, không đổi roomKeys, retry hoặc global QueryProvider. Chạy `npm test -- --runInBand src/features/home/useHomeContent.test.tsx src/features/catalogue/room-queries.test.tsx`.
- [ ] Commit: `feat(mob): reuse room queries for homepage content`.

### MH-04 — Hero và thay route placeholder

**Files:** tạo `HomeHero.tsx`, `.test.tsx`, `home-route.test.tsx`; sửa `mobile/app/(tabs)/index.tsx`, seed + spec. **Consumes:** MH-02/03, Catalogue theme/surface/action, useI18n. **Produces:** `HomeHero({hero, firstRoom, canVisit3d}: {hero?: HomeExhibit; firstRoom?: PublicRoomSummary; canVisit3d: boolean})` và Home route mới hoạt động.

- [ ] Test Hero có heading/copy, `/rooms` luôn khả dụng; hero B/ID e1 có đúng image/name/alt/href Detail. Không room → không 3D/Detail fake; flag false → không CTA 3D. Route test không còn appEnv/placeholder; safe area/tab giữ.
- [ ] Implement hero charcoal, motif, ảnh published 4:3 contain, localized title/alt, link detail đúng params; fallback image error tối thiểu cùng commit, chi tiết regression MH-08. Hero tĩnh, no timer. CTA 3D dựa firstRoom và `isFeatureEnabled('scene3d')`; không claim thiết bị hỗ trợ GL trước khi vào phòng.
- [ ] Route dùng CatalogueSurface/ScrollView, useHomeContent, HomeHero; hiển thị feedback list đúng locale ngay ở slice này. Chỉ mount section đã triển khai, không button chết. Thêm key/seed/caller guard cùng code.
- [ ] Chạy `npm test -- --runInBand src/features/home/HomeHero.test.tsx src/features/home/home-route.test.tsx` và `npm run test:seed` ở backend. Commit: `feat(mob): replace homepage placeholder with editorial hero`.

### MH-05 — Giới thiệu phòng trưng bày

**Files:** tạo `HomeRoomsSection.tsx`, `.test.tsx`; sửa Home route, `RoomCard.tsx`, `.test.tsx`, seed + spec, route test. **Consumes:** `HomeContent.rooms`, `roomsState`, `retryRooms`, `localizeRoom`. **Produces:** `HomeRoomsSection({rooms, state, onRetry, canVisit3d}: {rooms: readonly PublicRoomSummary[]; state: HomeLoadState; onRetry: () => void; canVisit3d: boolean})`.

- [ ] Test tối đa 2 card từ 9 summary, giữ order, 2 room trùng tên vẫn đúng slug, description null không tạo filler, tất cả phòng → `/rooms`, không mount OfflineRoomButton và không gọi detail cho card.
- [ ] Test RoomCard `show3d=false` ẩn CTA 3D; prop omitted giữ đúng hai CTA của Catalogue PR #256. Nếu có offline slot vẫn hoạt động. Không đổi existing props.
- [ ] Implement section reuse RoomCard, localized projection, feedback list chuyển vào section (chỉ một feedback, không lặp từ Hero), no extra request. Thêm prop `show3d?: boolean` default true; Home truyền flag. Seed `ui.mobile.home.rooms-title/all-rooms`; không thay tab bar.
- [ ] Chạy `npm test -- --runInBand src/features/home/HomeRoomsSection.test.tsx src/features/catalogue/RoomCard.test.tsx src/features/catalogue/visitor-routes-i18n.test.tsx src/features/home/home-route.test.tsx`; seed guard. Commit: `feat(mob): introduce published room previews on homepage`.

### MH-06 — Hiện vật nổi bật

**Files:** tạo `HomeFeaturedSection.tsx`, `.test.tsx`; sửa Home route, route test, seed + spec. **Consumes:** `HomeContent.featured`, `firstRoom`, `featuredState`, `retryFeatured`, `ExhibitCatalogueCard`. **Produces:** `HomeFeaturedSection({items, firstRoom, state, onRetry, onSelect}: {items: readonly HomeExhibit[]; firstRoom: PublicRoomSummary; state: HomeLoadState; onRetry: () => void; onSelect: (item: HomeExhibit) => void})`.

- [ ] Test 3 items từ selector, tên/mô tả localized, CTA từng item gọi đúng HomeExhibit, room CTA đúng slug, ảnh null/fail vẫn mở Detail. Không nested FlatList, không mutate DTO; hero và featured trùng item vẫn cùng ID/URL.
- [ ] Test detail loading/error/offline/empty: Rooms/hero branding vẫn render; retry detail không refetch list; cached stale items không biến mất. List undefined/empty → route không mount FeaturedSection.
- [ ] Implement section 1 cột với card hiện có, header + copy “Một số hiện vật theo thứ tự trưng bày”, room CTA. Route `router.push({pathname:'/exhibit/[exhibitId]',params:{exhibitId:item.exhibit.id,slug:item.roomSlug}})`. Dùng feedback chung. Seed và test đi cùng.
- [ ] Chạy `npm test -- --runInBand src/features/home/HomeFeaturedSection.test.tsx src/features/home/home-route.test.tsx src/features/catalogue/ExhibitCatalogueCard.test.tsx`. Commit: `feat(mob): present featured exhibits from the first published room`.

### MH-07 — Giới thiệu 3D và Audio Guide

**Files:** tạo `HomeExperienceSection.tsx`, `.test.tsx`; sửa route, seed + spec, route test. **Consumes:** firstRoom, audio, feature flag. **Produces:** `HomeExperienceSection({firstRoom, audio, canVisit3d}: {firstRoom?: PublicRoomSummary; audio?: HomeExhibit; canVisit3d: boolean})`.

- [ ] Test 3D CTA có room/flag → `/room/[slug]`, flag false ẩn copy/CTA 3D; no room không có CTA sai. Audio có VI hoặc EN thực → `/exhibit/[exhibitId]` đúng slug; không track → không CTA nghe audio riêng. Không import audio player, GLB loader.
- [ ] Implement panel paper, 2 khối copy ngắn; motif hình học hoặc đường kẻ, không ảnh phòng giả, không play audio trực tiếp. Nếu không có track vẫn giải thích “Một số hiện vật…” và link chung `/rooms` nếu cần. Không thêm analytics event tự định nghĩa.
- [ ] Chạy `npm test -- --runInBand src/features/home/HomeExperienceSection.test.tsx src/features/home/home-route.test.tsx`; seed. Commit: `feat(mob): introduce guided exploration and audio experiences`.

### MH-08 — Ảnh Hero, lỗi media và vòng đời

**Files:** `HomeHero.tsx`, `.test.tsx`, route test. **Consumes:** identity và expo-image. **Produces:** media fallback cô lập theo identity, không thay đổi Card Catalogue.

- [ ] Test `keeps hero frame on image error and preserves detail link`: fire onError, frame 4:3 vẫn còn, placeholder localized; không auto retry. Missing image → branding không có tên/link giả.
- [ ] Test `locale change preserves failure and new image resets it`: VI→EN cùng URL giữ error/frame/ID; URL hoặc exhibit đổi → image mới, không để callback cũ làm lỗi item mới; key media theo slug:id:uri, không key locale. Hero và card cùng URL dùng cache expo-image; không preload tất cả ảnh.
- [ ] Implement/siết image state riêng, `recyclingKey`, `contentFit="contain"`, cachePolicy phù hợp expo-image đang dùng; giữ alt fallback. Không thay URL signed, không tự fetch blob, không dùng generated mock. Nếu đã đạt từ MH-04 chỉ thêm test có ích, no-op implementation ghi ledger.
- [ ] Chạy `npm test -- --runInBand src/features/home/HomeHero.test.tsx src/features/home/home-route.test.tsx`. Commit: `fix(mob): isolate homepage poster failures by exhibit identity` (nếu chỉ test dùng `test(mob): cover homepage poster failure lifecycle`).

### MH-09 — Responsive, Dark Mode và accessibility

**Files:** các Home components, route và test liên quan. **Consumes:** catalogueTheme, CatalogueAction/Surface. **Produces:** layout và control phù hợp 320–768dp, font scale và a11y.

- [ ] Test role heading, CTA link label cụ thể, ảnh decorative không đọc lặp khi tên đã hiển thị; alt có nghĩa nếu ảnh accessible riêng. Motif hidden a11y + pointerEvents none. CTA 48dp; không nested pressable; thứ tự focus theo layout. Không ép accessibilityLanguage sai với copy fallback VI.
- [ ] Test contrast token trên nền Hero/CTA/paper light/dark, focus web rõ; fontScale >1.3 không truncate heading/CTA; width 320 và 768, safe area không double padding. Không dùng fixed hero height, không disable font scaling.
- [ ] Chỉ sửa style Home nếu cần; không thay global tab/theme. Không animation, do đó reduced motion mặc định không có motion mới. Kiểm Expo Web keyboard Tab/Enter/Back và native nếu có; ghi thiết bị thiếu.
- [ ] Chạy `npm test -- --runInBand src/features/home src/features/catalogue/catalogueTheme.test.ts src/features/catalogue/CatalogueSurface.test.tsx`. Commit: `fix(mob): improve homepage layout and accessibility`.

### MH-10 — i18n, cache và navigation regression

**Files:** `home-route.test.tsx`, seed/spec, các Home tests cần thiết. **Consumes:** tất cả section và I18nProvider. **Produces:** integration suite dùng provider/query client thật với fixture và router mock; guard đầy đủ key.

- [ ] Test 6 locale trên route mounted: ít nhất heading, room name, featured name, CTA và feedback đổi đúng fixture; locale/theme không đổi hero identity, không gọi thêm list/detail vì locale, không reset scroll bằng key locale. Test VI fallback khi thiếu CMS key/blank, cached locale offline; không claim cold offline đủ 6 bản dịch.
- [ ] Test `Home → rooms → catalogue → detail` và Home hero/featured → Detail bằng đúng route/params, 3D CTA explicit, không fetch binary/audio. RNTL kiểm route args, Expo Web kiểm click/Back thật; không gọi test mock là Maestro E2E.
- [ ] Test list restoration, detail error, stale cache và list reorder B→A; không hiển thị poster/caption/route từ B sau đổi. Kiểm `MOBILE_VISITOR_FILES` thêm caller thật, đủ 6 locale, VI fallback, placeholder parity, Admin override; giữ Web seed guard.
- [ ] Chạy full nhóm `npm test -- --runInBand src/features/home src/core/i18n src/features/catalogue`; `npm run test:seed` backend. Commit: `test(mob): verify homepage localization and visitor navigation`.

### MH-11 — Regression và ngân sách tài nguyên

**Files:** route tests/fixture cần thiết, Task ledger. **Consumes:** full Home feature. **Produces:** kết quả regression và đo thực cùng điều kiện.

- [ ] Test cold start thành công không retry: 1 list + tối đa 1 detail, 9 rooms × 150 exhibits fixture không fan-out, UI tối đa 2 RoomCard + 3 ExhibitCatalogueCard + 1 poster; không network media ngoài số ảnh hữu hạn, không GLB/audio request. Test no room/no image/no track. Đếm request bằng mock riêng; trace trình duyệt/app mới là evidence runtime.
- [ ] Chạy `npm run typecheck`, `npm run lint`, `npm test -- --runInBand`; backend typecheck/lint/test:seed; frontend translation regression `npm test -- tests/public-ui-translations.spec.ts` nếu seed shared thay đổi.
- [ ] Chạy `npm run perf:bundle` với `EXPO_PUBLIC_API_URL` hợp lệ đã được phép. Budget mỗi nền tảng ≤4.194.304 bytes `.hbc` theo `mobile/scripts/bundle-budget.json`. Nếu Windows ENOENT, chạy Expo CLI trực tiếp có sourcemap theo config, đo `.hbc` thật; ghi khác biệt, không claim script pass. Không commit export.
- [ ] Đo trước/sau cùng máy/dataset/cache/network và viewport nếu có: time to first branding, time to poster/first card, request counts, memory/scroll native khi có thiết bị. Baseline placeholder không tương đương về nội dung; không claim nhanh hơn từ một timing đơn. Commit: `test(mob): enforce homepage request and regression budgets` (nếu chỉ ghi evidence gộp MH-12).

### MH-12 — Visual QA và bàn giao

**Files:** `docs/tasks/mobile-homepage-redesign.md`, plan nếu quyết định đổi. **Consumes:** tất cả gate. **Produces:** evidence ledger, handoff và PR-ready diff.

- [ ] Chụp Expo Web 320/390/768px light/dark, 6 locale, cached/no cache/offline, hero image 404, first room rỗng; kiểm CTA/back thực, không có text dev/placeholder. Ảnh mock chỉ là concept, không phải evidence.
- [ ] Chạy native iOS/Android nếu có: notch/safe area, font 1/1.3/2, VoiceOver/TalkBack, restart offline, ảnh có/không cache, GPU/CPU/memory; thiếu thiết bị → `PENDING_DEVICE`, CMS seed live chưa có → `PENDING_ENV`.
- [ ] Review độc lập nếu có agent, nếu không self-review theo §6. Fetch dev mới, so diff/merge conflict, không tự merge hoặc push. Ghi SHA, commands, actual pass/fail/skip, lý do gộp commit và blocker. `git diff --check`, `git status --short`, `git diff origin/dev...HEAD --stat`.
- [ ] Commit: `docs(mob): record homepage redesign verification evidence`. Bàn giao title/description dựa trên code thật, không đánh dấu task pending là PASS.

## 6. Review focus và tiêu chí nghiệm thu

| ID | Tiêu chí / tình huống bắt buộc | Task |
|---|---|---|
| AC-01 | Không còn appEnv/placeholder; Hero và CTA /rooms có cả lúc loading/error | MH-04 |
| AC-02 | List B→A, B detail trả muộn hoặc id mismatch: không gắn ảnh/link sai phòng | MH-02/03/10 |
| AC-03 | Cache restoration không báo empty; stale refetch lỗi giữ content | MH-03/06/10 |
| AC-04 | 9 rooms, first empty/error: không fetch phòng khác; tối đa 2 preview và 3 featured | MH-02/03/11 |
| AC-05 | Hero/featured là cùng DTO đúng route; missing/fail image không giả dữ liệu | MH-04/06/08 |
| AC-06 | 3D tắt flag hoặc no room: không CTA sai; 2D vẫn dùng được | MH-04/05/07 |
| AC-07 | Audio VI/EN-only/none: link detail thật, không tự phát/tải | MH-02/07/11 |
| AC-08 | Đổi locale 6 ngôn ngữ/theme không refetch/đổi selection; cache VI fallback | MH-10 |
| AC-09 | Route/Back đúng, RoomCard cũ default giữ nguyên, không mount OfflineRoomButton | MH-05/06/10 |
| AC-10 | 320–768dp, font lớn, touch 48dp, contrast/focus, không overflow | MH-09/12 |
| AC-11 | Zero GLB/audio request trước click, không canvas/scene import từ Home | MH-11 |
| AC-12 | Seed đủ 6, preserve Admin, web regression, typecheck/lint/full Jest và bundle budget | MH-10/11 |
| AC-13 | Evidence Expo Web và native/CMS pending ghi rõ, không claim QA chưa chạy | MH-12 |

## 7. Lệnh và bàn giao

```bash
git fetch origin
git status --short
git rev-parse origin/dev
# Chỉ tạo nhánh khi triển khai thật và đã kiểm baseline.
git switch -c feat/mob-homepage-redesign origin/dev
cd mobile
npm ci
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

Lệnh Expo Web `npm run web` từ mobile, dùng `.env` local đúng API base URL và origin hiện có. Không đổi CORS hoặc env schema trong PR này. Nếu có blocker CI/config, ghi evidence và báo TV1/TV2; không sửa ngoài phạm vi tự động. Không commit secrets hoặc QA artifacts. Sau merge mới chuyển Mobile Exhibit Detail & Media Redesign; Deep Link, parity và E14-03 vẫn trong roadmap. On-demand Viewer Web vẫn hoãn.
