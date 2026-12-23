# Kế hoạch triển khai — Mobile Catalogue Redesign

> **Dành cho agent triển khai:** dùng `superpowers:executing-plans` hoặc `superpowers:subagent-driven-development`, kết hợp TDD. Thực hiện lần lượt các checkbox, kiểm chứng từng slice trước commit. Tài liệu này là đề xuất thiết kế để TV3 duyệt, chưa phải kết quả triển khai.

**Mục tiêu (Goal):** thiết kế lại danh sách phòng và Catalogue hiện vật trên Mobile theo Contemporary Heritage Editorial, giữ nguyên luồng khách tham quan đã có.

**Kiến trúc (Architecture):** route sở hữu query và navigation; component Catalogue sở hữu presentation, token editorial cục bộ, không tạo query mới cho từng card. `RoomCard` có các CTA độc lập; `ExhibitCatalogueList` giữ FlatList một cột và dùng `ExhibitCatalogueCard` ảnh lớn. `I18nProvider`, `localizeContent`, `roomKeys` và offline control vẫn là nguồn sự thật.

**Công nghệ (Tech Stack):** Expo SDK 52, React Native, TypeScript strict, Expo Router, expo-image, TanStack Query, Zod, Jest/RNTL, StyleSheet, CMS translation hiện có. Không thêm dependency hoặc font tải từ mạng.

**Đặc tả:** [PUBLIC_PORTAL_DESIGN.md](https://github.com/ailabs26/ailabs-museum/blob/1402423279f91b3bd0884e63eeb9452345a1efd2/docs/architecture/fe/PUBLIC_PORTAL_DESIGN.md) §4, §7, §11–14 (áp dụng tinh thần thiết kế cho native, không sao chép nguyên layout desktop); [task-breakdown.md](https://github.com/ailabs26/ailabs-museum/blob/1402423279f91b3bd0884e63eeb9452345a1efd2/docs/plans/261118-mobile-expo-visitor-app/task-breakdown.md); [mobile i18n task](https://github.com/ailabs26/ailabs-museum/blob/1402423279f91b3bd0884e63eeb9452345a1efd2/docs/tasks/mobile-visitor-i18n.md).

- Chủ sở hữu: TV3; WBS MOB-E2-02/03, E4-02/03; hoàn thiện presentation E4 đã có code, không tính lại SP như task mới.
- Nhánh: `feat/mob-catalogue-redesign` → `dev`.
- PR: `feat(mob): redesign room list and exhibit catalogue with editorial layout`.
- Baseline đọc ngày 09/12/2026: `dev@1402423279f91b3bd0884e63eeb9452345a1efd2` (`fix(mob): move API URL and dev ports into .env`). PR #248 i18n đã merge; #249–251 thuộc TV5 đã merge. Các job CI của SHA này đang chạy lúc khảo sát; chưa xác nhận pass. Fetch lại trước khi triển khai, nếu HEAD mới thay đổi file liên quan thì cập nhật plan/evidence, không reset code người khác.

## 1. Hiện trạng đã đối chiếu

| Nguồn | Hiện trạng / hệ quả |
|---|---|
| `mobile/app/(tabs)/rooms.tsx` | ScrollView, link tên phòng vào `/room/[slug]`, link Catalogue và OfflineRoomButton; đã localizeRoom; không dùng description. |
| `mobile/app/catalogue/[slug].tsx` | Query phòng và các trạng thái; không có header nội dung tên/mô tả phòng. |
| `mobile/src/features/catalogue/ExhibitCatalogueList.tsx` | FlatList, thumbnail 56×56 cover, mô tả 2 dòng, sort displayOrder; localizeExhibit. |
| `mobile/src/features/scene3d/publicRoomApi.ts` | Room summary: id, slug, name, description, i18n; không có ảnh phòng hoặc số hiện vật. Exhibit có image nullable, displayOrder, model/audio tùy dữ liệu. |
| `mobile/src/features/offline/OfflineRoomButton.tsx` | Theo dõi query cache disabled; tự kiểm file model; abort khi unmount; chữ VI hardcode; không hỗ trợ web khi file cache disabled. Prefetch chủ yếu room payload + GLB, không đảm bảo ảnh/audio đã tải. |
| `mobile/src/theme/tokens.ts`, `ThemeProvider.tsx` | Teal/gray dùng toàn app; theme theo OS. Không thay global palette. |
| `mobile/src/components/layout/Screen.tsx` | SafeAreaView + padding 16dp; cần tránh padding kép. |
| `mobile/src/features/catalogue/visitor-routes-i18n.test.tsx` | Integration 6 locale với cache, navigation, feedback; phải giữ. |
| `back-end/src/database/seeds/public-ui-strings.spec.ts` | Guard literal key trong allowlist mobile; file chuyển key phải cập nhật guard phù hợp. Không giả định lỗi seed lịch sử vẫn tồn tại. |

## 2. Phạm vi và bất biến

- Chỉ hai màn `rooms` và `catalogue/[slug]`, component cục bộ và phần copy UI offline của TV2 (review chéo). Không sửa Detail, Home, Search, Settings, native tab bar toàn cục, Guided Tour, 3D/AR, admin, API/database schema, auth, network service, cache infrastructure hoặc E2E harness.
- Không thay cấu hình `.env`/port vừa merge. Không đưa `.env`, token, file export hoặc screenshot chứa dữ liệu nhạy cảm vào Git.
- Giữ navigation: Room 3D `/room/[slug]`, Catalogue `/catalogue/[slug]`, Detail `/exhibit/[exhibitId]` params `{ exhibitId, slug }`. Không đổi route ID, params hay Back behavior. Giữ native Stack header và bốn tab hiện có; Catalogue là Stack screen, không thêm bottom tab giả.
- Giữ `/rooms` và `/rooms/:slug`, roomKeys, query cache, AbortSignal, retry, không fetch room detail để trang trí Room Card. Locale đổi chỉ thay presentation; không refetch room chỉ vì locale.
- Không tự tải GLB/audio, tạo Canvas hoặc import loader Three trực tiếp trong card. OfflineRoomButton là hành động explicit hiện có; giữ feature flag, khả dụng filesystem, kiểm checksum/LRU, progress/cancel; không hứa tải ảnh/audio offline nếu chưa có.
- Chỉ dữ liệu published: không suy diễn era/material/taxonomy/room count, ảnh phòng, số lượt xem hoặc trạng thái từ placeholder. Count Catalogue = `exhibits.length` của payload hiện tại. Không thêm search/filter/sort UI ngoài scope; giữ tab Search hiện hữu.
- Giữ 6 locale vi/en/fr/zh/ko/ja, CMS-first, cached locale, VI fallback khi thiếu; key mới có đủ 6 bản dịch, placeholder parity và giữ bản Admin sửa. Không hardcode copy mới. Không đổi backend runtime; chỉ seed/test nếu cần.
- Không thay engine hoặc bắt buộc thay theme TV1; nếu thêm API prop shared, phải optional, mặc định y nguyên và có regression test. Không cài font/thư viện mới. Không thay icon app.

## 3. Đặc tả thiết kế đề xuất (căn cứ mock)

### 3.1. Token và typography

| Vai trò | Light | Dark đề xuất |
|---|---|---|
| background | #F5EFE5 | #121C1A |
| paper | #FFF9F0 | #1B2824 |
| ink | #1B2723 | #F2E9DB |
| muted | #555A53 | #D1C5B2 |
| forest action | #064735 | #A9D5BD |
| on-action | #FFF9F0 | #121C1A |
| charcoal | #17221F | #17221F |
| on-charcoal | #F2E9DB | #F2E9DB |
| sand/media | #E9DDCD | #263630 |
| bronze decoration | #B28B56 | #B28B56 |
| bronze text | #73512D | #D7B88D |
| border trang trí | #D9CDBB | #46554C |
| outline tương tác / focus | #174E96 | #A9D5BD |
| error | #A82F37 | #FFB4B4 |

Dùng `getCatalogueTheme(scheme: ColorScheme): CatalogueTheme` và `useCatalogueTheme()` dựa `useTheme().scheme`; giữ spacing base 4/8/16/24/32. H1 30–32dp, H2 22–24dp, card title 20–22dp, body 16dp, caption 14dp, line-height phù hợp. Serif system iOS Georgia hoặc Times New Roman đã xác minh, Android `serif`, web serif fallback; nếu thiếu glyph VI/CJK hoặc font scale gây clipping, fallback system sans. Sans chức năng. Không khóa allowFontScaling. Chữ thường ≥4.5:1, chữ lớn ≥3:1, biên điều khiển/focus cần thiết ≥3:1; bronze nhạt/hairline chỉ trang trí. Đo thực tế, không claim đạt chỉ vì chọn màu.

### 3.2. Room List (tab Phòng)

- Safe area và tab bar giữ nguyên; nền ivory. Một hero charcoal trong scroll: nhãn thương hiệu AURA MUSEUM, H1 “Danh sách phòng” (key hiện có), mô tả biên tập ngắn “Chọn một phòng để bắt đầu hành trình khám phá.”; motif vòng tròn/đường kẻ hình học tự dựng, không phải ảnh phòng, ẩn khỏi screen reader. Hero cao tự nhiên, padding 20dp, radius 16dp; không background video.
- Card phòng xếp dọc, full width, gap 16dp: accent bronze mảnh, tên phòng serif, mô tả CMS tối đa 3 dòng nếu có. Không dùng ảnh giả; không thêm số hiện vật hoặc thứ tự phòng giả. Giữ thứ tự từ API.
- CTA chính forest “Xem danh sách hiện vật” tới Catalogue; CTA phụ outline “Tham quan 3D” tới route phòng. Hai Link/Pressable độc lập, nhãn a11y kèm tên phòng nếu cần phân biệt; không bọc cả card trong Pressable. Offline control bên dưới, ngăn cách bằng divider, min target 48dp. Không tải 3D khi bấm Catalogue.
- Giữ ScrollView Room List trong V1: tránh unmount control khi scroll vì abort download nằm trong effect cleanup. Không chuyển sang FlatList phòng cho đến khi có design lifecycle riêng; không lấy thêm dữ liệu khi mount. Đo số phòng thực và ghi nếu cần tối ưu sau.

### 3.3. Catalogue (Stack)

- Native Back và header “Danh sách hiện vật” giữ nguyên. Header nội dung đặt trong `ListHeaderComponent`: charcoal panel, tên phòng CMS H1, mô tả phòng tối đa 3 dòng (ẩn nếu null/blank), số hiện vật thật theo locale ở dòng riêng. CTA “Tham quan 3D” outline sáng trên charcoal dẫn đúng slug, nếu route phòng đã có vẫn dùng route đó và fallback hiện có. Không thêm tab bar tại đây.
- Một cột FlatList cuộn dọc, không ScrollView lồng; padding ngang 16dp duy nhất, max content width 600dp căn giữa trên tablet/web. Mỗi card ảnh nền sand tỉ lệ 4:3, `contentFit="contain"`, ảnh đầy đủ không cắt hiện vật, caption dưới: tên serif 20–22dp tối đa 2 dòng (cho phép tăng ở fontScale lớn), mô tả tối đa 2 dòng, affordance “Xem chi tiết” cùng arrow trang trí. Cả card là một nút duy nhất, a11y label tên hiện vật và hint mở chi tiết, không có nút lồng. Không thêm badge 3D/audio nếu không cần.
- Placeholder khi thiếu URL hoặc onError: khung giữ nguyên tỉ lệ, icon/đường hình học trung tính, chữ “Chưa có ảnh hiện vật”; không render ảnh stock, không fetch lại vô hạn. Reset trạng thái lỗi theo id + URL (image thay đổi), không reset do locale. `expo-image` cachePolicy theo policy hiện có; đề xuất `memory-disk` cho thumbnail nếu TV2 xác nhận tương thích; recyclingKey gồm id + URL. Không prefetch toàn bộ ảnh hoặc ảnh phòng. Không claim offline ảnh luôn sẵn.
- Sort `displayOrder` tăng dần rồi `id` lexical ổn định, không mutate array cache. `useMemo` cho projection; `keyExtractor` là id. Giữ list instance qua đổi locale, không gắn key locale, không reset scroll. Ưu tiên đọc tốt ở 320dp/font scale lớn hơn grid hai cột; đây là lựa chọn của plan, không phải yêu cầu gốc của WBS.

### 3.4. Trạng thái

| Điều kiện | Hành vi |
|---|---|
| Chưa có data + fetching | Heading ổn định, Loading progressbar/live region, không flash empty. |
| Chưa có data + paused/offline | EmptyState giải thích chưa tải, retry chỉ khi phù hợp, không spinner vô hạn. |
| Chưa có data + error | Error generic dịch sẵn, retry gọi refetch hiện tại; không đưa raw server error. |
| Có data kể cả stale/refetch lỗi | Giữ card/list, không thay bằng error/loading toàn màn; giữ offline banner hiện hữu. |
| Data thành công rỗng | EmptyState phù hợp; Catalogue vẫn có context phòng và CTA 3D nếu đã có phòng. Không fabricate exhibit. |
| Download offline | Giữ hành vi start/cancel/status dựa file, formatNumber, dịch thông báo lỗi; không tự tải lại. |

### 3.5. Review focus

1. Cuộn Room List trong lúc tải offline không unmount/abort control (MC-05/11). Không reset progress khi đổi locale.
2. Đổi locale trong Catalogue với image lỗi và cache stale: không fetch detail lại, không mất card/error state hoặc scroll (MC-08/09/13).
3. Phòng trống/null description/ảnh hỏng/tên CJK dài: không có metadata giả, không tràn; chỉ hành động hợp lệ (MC-04/07/10/12).
4. Native Back và đường dẫn đúng slug/id, card không kích hoạt hành động khác (MC-06/08).
5. Dark mode và font scale 2.0: không cắt CTA, contrast theo cặp màu, TalkBack/VoiceOver có nhãn đúng (MC-12/14).

## 4. File map và contract

Tất cả path dưới đây tính từ repo root. Tên file mới là đề xuất, giữ nhất quán giữa task. Các test mới ở cạnh module.

| File | Trách nhiệm / chủ sở hữu checkpoint |
|---|---|
| `mobile/src/features/catalogue/catalogueTheme.ts` + `.test.ts` | Token cục bộ, typography, contrast helper test; MC-02 |
| `mobile/src/features/catalogue/CatalogueSurface.tsx` + `.test.tsx` | Safe area/nền/padding, hero và CTA cục bộ; MC-03 |
| `mobile/src/features/catalogue/RoomCard.tsx` + `.test.tsx` | Card, link, slot offline, MC-04/06 |
| `mobile/app/(tabs)/rooms.tsx` | Query, route presentation, ScrollView, MC-05/10 |
| `mobile/src/features/catalogue/ExhibitCatalogueCard.tsx` + `.test.tsx` | Card/media/selection, MC-07/09 |
| `mobile/src/features/catalogue/ExhibitCatalogueList.tsx` + `.test.tsx` | List projection + optional header, MC-08 |
| `mobile/app/catalogue/[slug].tsx` | Query, header, routing, states, MC-08/10 |
| `mobile/src/features/catalogue/CatalogueFeedback.tsx` + `.test.tsx` | Loading/error/empty scoped, MC-10 |
| `mobile/src/features/offline/OfflineRoomButton.tsx` + mới `OfflineRoomButton.test.tsx` | Chỉ presentation/copy và regression lifecycle, TV2 review, MC-11 |
| `mobile/src/features/catalogue/visitor-routes-i18n.test.tsx` | Regression integration, MC-05/06/08/10/13 |
| `back-end/src/database/seeds/public-ui-strings.ts`, `.spec.ts` | Seed và allowlist mobile, cập nhật cùng commit dùng key |
| `docs/plans/mobile-catalogue-redesign-plan.md`, `docs/tasks/mobile-catalogue-redesign.md` | Baseline, evidence, handoff |

**Contract đề xuất:**

```ts
// catalogueTheme.ts
getCatalogueTheme(scheme: ColorScheme): CatalogueTheme
useCatalogueTheme(): CatalogueTheme
// CatalogueSurface.tsx: render SafeAreaView theo contract Screen, không override ThemeContext
CatalogueSurface({ children, edges }: { children: ReactNode; edges?: readonly Edge[] })
CatalogueHero({ title, description, eyebrow, children }: { title: string; description?: string | null; eyebrow?: string; children?: ReactNode })
// RoomCard.tsx
RoomCard({ room, offlineControl }: { room: PublicRoomSummary; offlineControl?: ReactNode })
// ExhibitCatalogueCard.tsx
ExhibitCatalogueCard({ exhibit, onSelect }: { exhibit: PublicRoomExhibitPayload; onSelect: (id: string) => void })
// ExhibitCatalogueList.tsx: giữ props cũ, thêm optional header
ExhibitCatalogueList({ exhibits, onSelect, header }: { exhibits: readonly PublicRoomExhibitPayload[]; onSelect: (id: string) => void; header?: ReactNode })
// CatalogueFeedback.tsx
CatalogueFeedback({ kind, title, description, onRetry }: { kind: 'loading' | 'error' | 'empty' | 'offline'; title: string; description?: string; onRetry?: () => void })
```

`RoomCard` nhận room đã localize; links do RoomCard render với Expo Router, offline control là sibling. `ExhibitCatalogueCard` nhận item đã localize, dùng locale từ provider cho alt/hint. Không thay `localizeContent`, query key, model type. Không thêm `ThemeProvider` mới. Nếu mock test hiện có mock Screen, cập nhật harness SafeAreaProvider có thật hoặc mock phù hợp, không bỏ assertion hành vi.

## 5. Kế hoạch commit chi tiết

Mỗi task bên dưới: test RED vì đúng lý do → code tối thiểu → test GREEN → typecheck/lint liên quan → `git diff --check` và review staged diff → commit đúng slice. Lệnh `npm test -- --runInBand <path>` chạy từ `mobile/`; seed test chạy từ `back-end/`. Không commit empty; nếu phần đã có thì ghi no-op, nếu dependency buộc gộp thì ghi lý do và SHA. Không push/merge nếu chưa được yêu cầu.

### MC-01 — Baseline và inventory

**Files:** `docs/plans/mobile-catalogue-redesign-plan.md`, `docs/tasks/mobile-catalogue-redesign.md`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** HEAD đã fetch, PR #248, source routes và SDD.
**Cung cấp (Produces):** baseline + inventory có bằng chứng.

- [ ] Viết/kiểm tra test hoặc evidence: Không có test RED cho docs; đối chiếu baseline và file paths.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Chạy git fetch, kiểm status/HEAD và diff; npm ci nếu cần. Chụp hai màn hiện tại trên dev build/Expo Web nếu có; ghi platform và kích thước. Chạy full mobile typecheck/lint/Jest và backend test:seed. Ghi CI/skip/fail thực, không kế thừa kết quả cũ.
- [ ] Chạy `npm run typecheck; npm run lint; npm test -- --runInBand; (backend) npm run test:seed`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: SHA, kết quả baseline, ảnh hoặc PENDING_DEVICE rõ ràng.
- [ ] Review staged diff và commit: `git commit -m "docs(mob): add catalogue redesign plan and task checklist"`.

### MC-02 — Token Heritage Editorial cục bộ

**Files:** `mobile/src/features/catalogue/catalogueTheme.ts`, `catalogueTheme.test.ts (cùng thư mục)`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** useTheme().scheme, ColorScheme.
**Cung cấp (Produces):** getCatalogueTheme, useCatalogueTheme, palette và typography.

- [ ] Viết/kiểm tra test hoặc evidence: Test getCatalogueTheme light/dark đúng palette, contrast các cặp chữ thường >=4.5, control/focus >=3; mock theme OS; buildTheme cũ không đổi.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Tạo token theo §3.1; dùng system serif với fallback. Tính contrast từ sRGB cho ink/muted trên paper/bg, CTA foreground/background, error, charcoal text, focus trên nền liên quan. Không đổi tokens.ts global.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/catalogueTheme.test.ts src/theme/tokens.test.ts`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Token scoped, cả hai theme đạt các cặp test; ghi cặp chưa đạt và chỉnh trước commit.
- [ ] Review staged diff và commit: `git commit -m "feat(mob): add scoped heritage catalogue theme"`.

### MC-03 — Surface, Hero và CTA scoped

**Files:** `mobile/src/features/catalogue/CatalogueSurface.tsx`, `CatalogueSurface.test.tsx`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-02; SafeAreaView; AppText.
**Cung cấp (Produces):** CatalogueSurface và CatalogueHero theo contract.

- [ ] Viết/kiểm tra test hoặc evidence: Render hero title role header, description null không tạo khoảng trống, decorator không accessible, children render, safe edges và theme đổi.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Dùng safe edges như Screen, bỏ double padding, max width 600dp, hero charcoal, hình học trang trí pointerEvents none/hidden a11y. Dùng text/Pressable hiện có qua style cục bộ; CTA 48dp, wrap. Không override ThemeContext hoặc global Screen.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/CatalogueSurface.test.tsx`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Primitive dùng được độc lập và không thay màn khác.
- [ ] Review staged diff và commit: `git commit -m "feat(mob): add reusable catalogue presentation primitives"`.

### MC-04 — Room Card

**Files:** `mobile/src/features/catalogue/RoomCard.tsx`, `RoomCard.test.tsx`, `backend seed/spec`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-02/03, PublicRoomSummary, Expo Router.
**Cung cấp (Produces):** RoomCard room + offlineControl.

- [ ] Viết/kiểm tra test hoặc evidence: Room có/không description; id/slug dài; assert href 2 route đúng, hai hành động độc lập, không GLB/query/ảnh, offline slot có thể truy cập.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Tạo card paper, name/description CMS, hai link độc lập và slot offline. CTA Catalogue chính, 3D phụ; không ảnh/count giả, title không hardcode. Cùng commit thêm seed cho label mới và allowlist nếu có t literal.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/RoomCard.test.tsx; (backend) npm run test:seed`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Card render với DTO hiện có, touch target >=48dp.
- [ ] Review staged diff và commit: `git commit -m "feat(mob): add editorial room cards"`.

### MC-05 — Room List Redesign

**Files:** `mobile/app/(tabs)/rooms.tsx`, `mobile/src/features/catalogue/visitor-routes-i18n.test.tsx`, `backend seed/spec`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-03/04; useRoomsQuery; localizeRoom.
**Cung cấp (Produces):** Room List hero + RoomCard.

- [ ] Viết/kiểm tra test hoặc evidence: RNTL room list có 2 phòng, localize name/desc, click Catalogue/3D đúng href; offline child không remount khi locale đổi; không gọi detail. Kiểm query cache và state cũ.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Giữ ScrollView ổn định, key room.id; truyền localized room và OfflineRoomButton name/slug, không locale key; giữ query, trạng thái hiện tại trước MC-10. Thêm copy hero vào seed. Bảo toàn thứ tự API, không request detail mỗi card.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/visitor-routes-i18n.test.tsx src/features/catalogue/room-queries.test.tsx; (backend) npm run test:seed`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Route thật dùng editorial cards, download không bị abort do scroll virtualization.
- [ ] Review staged diff và commit: `git commit -m "feat(mob): redesign visitor room list"`.

### MC-06 — CTA và điều hướng

**Files:** `mobile/src/features/catalogue/RoomCard.test.tsx`, `visitor-routes-i18n.test.tsx`, `RoomCard.tsx nếu cần`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-04/05; route hiện tại.
**Cung cấp (Produces):** regression navigation và a11y.

- [ ] Viết/kiểm tra test hoặc evidence: Test link props/press route, tên phòng trùng nhau vẫn đúng slug, target 48dp, tải offline không trigger navigation; Back thực ghi device pending nếu mock không đủ.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Kiểm Link asChild nếu dùng phải có một accessible target; không nested pressable; kiểm Back từ Catalogue về Room List, giữ slug, không push nhầm phòng. Không thêm deep link feature. Nếu test phát hiện lỗi sửa cùng slice.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/RoomCard.test.tsx src/features/catalogue/visitor-routes-i18n.test.tsx`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Hai đường đi rõ ràng, không tác dụng phụ khi tải offline.
- [ ] Review staged diff và commit: `git commit -m "test(mob): verify catalogue and 3d navigation actions"`.

### MC-07 — Exhibit Card ảnh lớn

**Files:** `mobile/src/features/catalogue/ExhibitCatalogueCard.tsx`, `ExhibitCatalogueCard.test.tsx`, `backend seed/spec`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-02/03; PublicRoomExhibitPayload; resolveAltText.
**Cung cấp (Produces):** ExhibitCatalogueCard.

- [ ] Viết/kiểm tra test hoặc evidence: Test image null, URL có thật fixture, onSelect đúng ID một lần, label tên localized, text dài và không nested button.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Khung 4:3 contain, caption/name/body, affordance Xem chi tiết; 1 Pressable gọi onSelect(id), ảnh trang trí tránh đọc lặp; placeholder null. Không thêm taxonomy/badge giả. Cùng commit key/hint mới.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/ExhibitCatalogueCard.test.tsx; (backend) npm run test:seed`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Ảnh lớn, không crop, không tự load model.
- [ ] Review staged diff và commit: `git commit -m "feat(mob): add editorial exhibit catalogue cards"`.

### MC-08 — Catalogue Layout và room header

**Files:** `mobile/src/features/catalogue/ExhibitCatalogueList.tsx`, `ExhibitCatalogueList.test.tsx`, `mobile/app/catalogue/[slug].tsx`, `visitor-routes-i18n.test.tsx`, `backend seed/spec`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-03/07; useRoomQuery; formatNumber.
**Cung cấp (Produces):** FlatList một cột + optional header; route truyền room context.

- [ ] Viết/kiểm tra test hoặc evidence: Test 3 exhibit cùng order tie, freeze input, count đúng, null desc, header có tên phòng, route params, locale giữ cache và list identity. Assert no API per card.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Giữ props onSelect, header optional; useMemo sort bản sao theo displayOrder/id, localized projection. ListHeaderComponent hero tên/mô tả/số thật và CTA 3D. Không remount list do locale, không ScrollView lồng. Chỉ một padding. Giữ empty/error trước MC-10.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/ExhibitCatalogueList.test.tsx src/features/catalogue/visitor-routes-i18n.test.tsx; (backend) npm run test:seed`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Catalogue hoàn chỉnh, back/route giữ nguyên, không tab giả.
- [ ] Review staged diff và commit: `git commit -m "feat(mob): redesign exhibit catalogue with room context"`.

### MC-09 — Image fallback và cache

**Files:** `mobile/src/features/catalogue/ExhibitCatalogueCard.tsx`, `ExhibitCatalogueCard.test.tsx`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-07/08; expo-image; cache policy TV2.
**Cung cấp (Produces):** media error fallback theo identity.

- [ ] Viết/kiểm tra test hoặc evidence: Fire onError → placeholder cùng frame; rerender locale giữ lỗi; URL mới → image mới; missing URL không gọi Image; không thêm fetch/GLB.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Thêm onError fallback, reset theo exhibit.id + URL, recyclingKey phù hợp, cachePolicy memory-disk nếu kiểm đúng policy; không retry loop, không full-size preload hàng loạt. Giữ aspectRatio và accessibility khi lỗi.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/ExhibitCatalogueCard.test.tsx src/features/catalogue/ExhibitCatalogueList.test.tsx`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Ảnh hỏng không gây layout jump hoặc hiện ảnh item khác.
- [ ] Review staged diff và commit: `git commit -m "fix(mob): handle catalogue image failures and recycling"`.

### MC-10 — Loading, Error, Empty, Offline UI

**Files:** `mobile/src/features/catalogue/CatalogueFeedback.tsx`, `CatalogueFeedback.test.tsx`, `mobile/app/(tabs)/rooms.tsx`, `mobile/app/catalogue/[slug].tsx`, `visitor-routes-i18n.test.tsx`, `backend seed/spec`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-03/05/08; query states; I18nProvider.
**Cung cấp (Produces):** CatalogueFeedback scoped.

- [ ] Viết/kiểm tra test hoặc evidence: Test fetching vs paused, no-data error retry, success empty, stale error với cache, null description, offline không cache; không raw error/flash empty.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Chuẩn hóa state theo §3.4, giữ header khi có room, empty catalogue vẫn có CTA 3D, stale data không bị che; error generic, refetch đúng query. Không thay OfflineAware global.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue/CatalogueFeedback.test.tsx src/features/catalogue/visitor-routes-i18n.test.tsx src/features/catalogue/room-queries.test.tsx; (backend) npm run test:seed`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Mọi state có copy locale và hành động đúng, không crash.
- [ ] Review staged diff và commit: `git commit -m "feat(mob): unify catalogue feedback states"`.

### MC-11 — Offline Room UI và localization

**Files:** `mobile/src/features/offline/OfflineRoomButton.tsx`, `OfflineRoomButton.test.tsx`, `backend seed/spec`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** TV2 review; MC-05; existing prefetchRoom and status query.
**Cung cấp (Produces):** UI copy/number/status localized, không đổi service.

- [ ] Viết/kiểm tra test hoặc evidence: Mock deferred prefetch: đổi locale, progress tiếp tục, cancel abort, no new request; downloaded status dựa cache; unavailable web ẩn; offline disabled; partial/error toast không leak raw.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Giữ feature flag/filesystem/observer key/start/cancel/abort/invalidations. Dịch labels, progress {done}/{total}, partial failure {failed}/{total}, generic error; formatNumber. Lưu trạng thái lỗi dạng code/count, không lưu bản dịch cũ; không show cause.message raw. Giữ trạng thái tải khi locale đổi, không gọi start thêm. Không hứa ảnh/audio offline. Nếu TV2 không duyệt, giữ control gốc và ghi blocker UI riêng.
- [ ] Chạy `npm test -- --runInBand src/features/offline/OfflineRoomButton.test.tsx src/features/offline/room-prefetch.test.tsx src/features/catalogue/visitor-routes-i18n.test.tsx; (backend) npm run test:seed`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Không đổi semantics hoặc cache; review TV2, label 6 locale.
- [ ] Review staged diff và commit: `git commit -m "fix(mob): localize offline room controls in catalogue"`.

### MC-12 — Responsive, Dark Mode, A11y

**Files:** `CatalogueSurface.tsx`, `RoomCard.tsx`, `ExhibitCatalogueCard.tsx`, `CatalogueFeedback.tsx và test cạnh module (mobile/src/features/catalogue/)`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-02–11.
**Cung cấp (Produces):** layout thích ứng và target an toàn.

- [ ] Viết/kiểm tra test hoặc evidence: Test props role/label/state, style minHeight, no text clipping forced; token contrast tests. Visual/manual font scale và screen reader ghi PENDING_DEVICE nếu thiếu.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Kiểm 320/360/390/430/768dp, fontScale 1/1.3/2, portrait/landscape; CTA wrap, không fixed height cho chữ, 48dp, contrast, focus keyboard web, reduced motion (không thêm animation); role header/button/link; locale CJK/FR dài, không gắn language sai cho fallback.
- [ ] Chạy `npm test -- --runInBand src/features/catalogue src/theme/tokens.test.ts`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Không overflow ở viewport kiểm được; không claim WCAG audit đầy đủ.
- [ ] Review staged diff và commit: `git commit -m "fix(mob): improve catalogue adaptive layout and accessibility"`.

### MC-13 — Regression & Performance

**Files:** `mobile/src/features/catalogue/visitor-routes-i18n.test.tsx`, `ExhibitCatalogueList.test.tsx`, `RoomCard.test.tsx`, `docs/tasks/mobile-catalogue-redesign.md`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-01–12.
**Cung cấp (Produces):** regression matrix + measured evidence.

- [ ] Viết/kiểm tra test hoặc evidence: Assert no extra query on locale, no model/audio load before explicit action, no duplicate navigation; compare fixture large count/ordering. Full regression suites và seed guard.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Test 6 locale mounted, cache offline, all states, identity/order, navigation, explicit offline only. Fixture 100–200 exhibits cho list virtualization (không claim FPS từ Jest); benchmark baseline/after cùng máy và dataset, đo scroll/first content, requests, memory nếu có. Mục tiêu không tăng request room/GLB/audio; không giảm mượt rõ rệt, p95 frame time so baseline trên thiết bị cùng điều kiện. Không đặt FPS tuyệt đối nếu chưa đo.
- [ ] Chạy `npm test -- --runInBand; npm run typecheck; npm run lint; npm run perf:bundle; (backend) npm run test:seed`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: Log thực có pass/fail/skip, không fake timing; ghi baseline delta và blocker.
- [ ] Review staged diff và commit: `git commit -m "test(mob): cover catalogue localization cache and performance regressions"`.

### MC-14 — Visual QA và bàn giao

**Files:** `docs/tasks/mobile-catalogue-redesign.md`, `docs/plans/mobile-catalogue-redesign-plan.md nếu thay quyết định`. Các basename rút gọn thuộc cùng thư mục đã nêu trong file map.

**Tiêu thụ (Consumes):** MC-13; mock đã duyệt.
**Cung cấp (Produces):** evidence ledger, checklist và PR handoff.

- [ ] Viết/kiểm tra test hoặc evidence: Review checklist và diff; không cần RED cho docs. Nếu QA phát hiện lỗi code, sửa ở commit fix có test trước bàn giao; không đánh dấu pass khi chưa chạy.
- [ ] Chạy test tập trung trước sửa; ghi RED đúng lỗi hoặc baseline/no-op đối với checkpoint docs.
- [ ] Triển khai: Chụp Room List/Catalogue light/dark, 320/390/768dp, 6 locale, loading/error/empty/offline, missing image; Android/iOS thật khi có. Đối chiếu mock, ghi khác biệt có lý do. Chạy quality gates trên HEAD cuối, git diff origin/dev...HEAD --stat, diff --check, status. Ghi seed triển khai riêng, không seed live DB.
- [ ] Chạy `npm run typecheck; npm run lint; npm test -- --runInBand; (backend) npm run test:seed; git diff --check`. Với nhiều lệnh, chạy tuần tự trong project tương ứng; kỳ vọng test liên quan PASS, typecheck/lint không lỗi mới. Seed baseline lỗi phải được tái kiểm, không bỏ qua hoặc weaken test.
- [ ] Nghiệm thu: PR review-ready nếu gates xanh hoặc blocker đã được review; native QA không có máy ghi PENDING_DEVICE.
- [ ] Review staged diff và commit: `git commit -m "docs(mob): record catalogue redesign verification evidence"`.

## 6. Quy tắc seed / nghiệm thu

Tái sử dụng key hiện có nếu VI fallback trùng tuyệt đối: `ui.mobile.rooms.heading`, `ui.mobile.rooms.open-catalogue`, `ui.mobile.catalogue.title`, `ui.common.retry`, `ui.rooms.loading`, `ui.rooms.load-error`, `ui.rooms.empty`, `ui.rooms.no-exhibits`, `ui.exhibit.loading`, `ui.common.load-failed-detail`, `ui.mobile.offline.not-cached`. Kiểm seed thật trước khi thêm; không sửa bản dịch Web chỉ để phù hợp Mobile.

| Key đề xuất (nếu chưa có key tương đương) | VI fallback |
|---|---|
| `ui.mobile.rooms.intro` | Chọn một phòng để bắt đầu hành trình khám phá. |
| `ui.mobile.catalogue.open-3d` | Tham quan 3D |
| `ui.mobile.catalogue.count` | {count} hiện vật |
| `ui.mobile.catalogue.open-detail` | Xem chi tiết |
| `ui.mobile.catalogue.image-missing` | Chưa có ảnh hiện vật |
| `ui.mobile.offline.download` | Tải để xem offline |
| `ui.mobile.offline.download-a11y` | Tải {name} để xem offline |
| `ui.mobile.offline.cancel-a11y` | Hủy tải {name} |
| `ui.mobile.offline.progress` | Đang tải {done}/{total} mô hình — Hủy |
| `ui.mobile.offline.preparing` | Đang tải… — Hủy |
| `ui.mobile.offline.available` | Đã tải để xem offline |
| `ui.mobile.offline.partial` | Thiếu {failed}/{total} mô hình. |
| `ui.mobile.offline.failed` | Không tải được phòng. |

Nếu cần hint/label khác, thêm literal key + 6 locale cùng commit sử dụng, không dịch tên phòng/hiện vật bằng seed. Extend allowlist `MOBILE_VISITOR_FILES` với file có literal `t` mới; nếu chuyển toàn bộ copy sang component, bỏ file không còn literal khỏi allowlist có lý do, vẫn bảo đảm mọi caller mới được quét. Kiểm duplicate, VI fallback, placeholder multiset, không overwrite Admin. Không chạy seed trên staging/prod; yêu cầu người phụ trách deploy xác nhận.

## 7. Quality gates và bàn giao

```bash
git fetch origin
git status --short
git rev-parse origin/dev
# tạo branch từ dev đã kiểm chứng bằng quy trình worktree/branch của team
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
cd ..
git diff origin/dev...HEAD --stat
git diff --check
git status --short
```

Nếu perf:bundle lỗi môi trường Windows, lưu exit code/stack và dùng Expo export trực tiếp cho android/ios theo script hiện có; output tạm ngoài Git. Không đánh đồng Expo Web screenshot với native QA. Thử API local theo `.env` mẫu mới nếu được cấp phép; không hardcode IP/port. Chỉ chạy Frontend regression translation nếu seed shared thay đổi; ghi kết quả chính xác. Device matrix trong task. Native performance, screen reader, ảnh thật, seed staging là điều kiện nghiệm thu hoặc blocker ghi rõ. Không tự tạo PR/push/merge.

**Các lựa chọn thiết kế do plan đề xuất:** layout một cột thay vì grid, hero hình học vì thiếu room image, giữ ScrollView phòng để bảo toàn download lifecycle, giữ native navigation chrome, serif system không thêm font. Mock là minh họa dữ liệu CMS giả lập, không là screenshot thật hoặc tài sản đưa vào app; nếu mock khác đặc tả, lấy contract và invariant trong plan làm chuẩn, cập nhật sau review.
