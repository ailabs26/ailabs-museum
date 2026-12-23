# Kế hoạch triển khai — Mobile Deep Link Navigation (TV3)

> **Dành cho agent:** Bắt buộc sử dụng `superpowers:subagent-driven-development` (ưu tiên) hoặc `superpowers:executing-plans` để triển khai từng checkpoint. Dùng TDD, reviewer độc lập, đánh dấu checklist và ghi evidence thật; không tự push, tạo PR hoặc merge khi chưa được yêu cầu.

**Mục tiêu:** Hoàn thiện MOB-E4-05: mở đúng phòng/hiện vật từ liên kết ngoài app, gồm link ổn định chỉ có ID, cold/warm start, trạng thái lỗi và quay lại an toàn.

**Kiến trúc:** Expo Router tiếp tục là chủ sở hữu định tuyến. Chuẩn hóa tham số ngay tại route, tra cứu vị trí hiện vật bằng public endpoint khi thiếu slug, tái sử dụng query phòng và kiểm tra membership trước render. Không thêm listener Linking song song, không thêm state điều hướng toàn cục.

**Công nghệ:** Expo SDK 52, Expo Router 4, React Native 0.76, React 18, TypeScript, TanStack Query 5, Axios hiện có, Zod 3, Jest/RNTL, Expo Web. Heritage Editorial, CMS i18n sáu locale. Không thêm dependency.

**Nhánh:** `fix/mob-deep-link-navigation` → `dev`.

**PR title:** `fix(mob): complete visitor deep link navigation and exhibit resolution`

**Baseline khảo sát:** [`dev@fe51b8b`](https://github.com/ailabs26/ailabs-museum/commit/fe51b8b1bcb67bc212c18330ca14c30d25381c56) ngày 10/12/2026. CI 4/4 xanh theo GitHub; chưa chạy test độc lập trong lượt soạn tài liệu. #261 đã merge; #285, #286, #287 đã merge offline localization/storage/audio cache. Các issue #268, #273, #274–276 còn open lúc khảo sát; không coi code merge là nghiệm thu native. Fetch lại trước khi thực thi và ghi SHA thực tế.

**Đặc tả:** [WBS E4-05](261118-mobile-expo-visitor-app/task-breakdown.md), [Test plan](261118-mobile-expo-visitor-app/test-plan.md), [Public Portal Design](../architecture/fe/PUBLIC_PORTAL_DESIGN.md), [Detail plan](mobile-exhibit-detail-redesign-plan.md), [Visitor shell plan](mobile-visitor-shell-redesign-plan.md), [Web tour deep link](tour-exhibit-deep-link-plan.md). Web spec là tham chiếu hành vi, không áp đặt kiến trúc Web vào native.

Kết quả runtime, review độc lập, QA và các mục còn chờ nằm trong [task ledger](../tasks/mobile-deep-link-navigation.md).

## 1. Khảo sát source và ranh giới

| Source tại baseline | Hiện trạng / yêu cầu |
|---|---|
| `mobile/app.config.ts` | Scheme `auramuseum`, package/bundle id `com.auramuseum.mobile`; chưa thấy associated domains/intent filters cho HTTPS, URL staging/prod `.example`; #268 thuộc TV1. |
| `mobile/app/_layout.tsx` | Root Stack + Tabs; giữ provider/auth/cache/offline/toast; chưa khai báo anchor cho cold link. |
| `mobile/app/exhibit/[exhibitId].tsx` | Đọc `slug ?? roomSlug`; thiếu slug → not-found dù ID hợp lệ; focus/foreground điều khiển media. |
| `mobile/src/features/catalogue/detailStatus.ts` | `readDetailParam` chỉ trim chuỗi; chưa xác thực slug/UUID, chưa phân biệt HTTP 404. |
| `mobile/app/catalogue/[slug].tsx` | Dùng param trực tiếp; cần chặn array, slug sai và phân biệt restore/offline/not-found. |
| `mobile/app/room/[slug].tsx`, `GalleryRoomView.tsx` | Route truyền `initialExhibitId`/`initialHotspotId`; Gallery dùng initializer state, key chỉ room ID; nguy cơ warm link cùng phòng giữ selection cũ. AR snapshot phải giữ hành vi quay lại. |
| `mobile/src/features/search/useSearchNavigation.ts` | Đã resolve slug từ room map hoặc gọi `/public/exhibits/:id/location`, có AbortController; tái sử dụng API helper, không viết lại Search. |
| `mobile/src/features/scene3d/publicRoomApi.ts` | GET `/rooms`, `/rooms/:slug`; kiểm Zod và room.slug; lỗi HTTP hiện là Error tiếng Việt không có status. |
| `front-end/src/helpers/exhibitQr.ts` | QR đã in sử dụng HTTPS `/e/:id`, không chứa slug. Backend `GET /public/exhibits/:id/location` trả `{exhibitId, roomSlug}` hoặc 404. |
| `back-end/src/modules/rooms/dto/create-room.dto.ts` | Slug kebab-case lowercase, tối đa 120, reserved `search`. |
| `mobile/app/+not-found.tsx` | Copy VI cố định; cần feedback localized và lối về an toàn. |

**Phạm vi:** Các route visitor room/catalogue/exhibit, alias QR `/e/[exhibitId]`, parser, location helper/resolver, Back, feedback/i18n, regression. Sửa tối thiểu wiring 3D ở boundary; giữ Search, Report, AR, audio cache, UI đã merge.

**Ngoài phạm vi:** Không đổi Web/QR đã in, API/DB, domain thật, association files AASA/assetlinks, cấu hình signing/EAS, QR scanner/camera, auth flow, engine 3D/AR, cache policy, Maestro harness (#273), Helper Parity hoặc redesign tab. Không hứa HTTPS tự mở app trước khi TV1 cấu hình và xác minh domain/signing; link HTTPS QR hiện vẫn mở Web. Không tự đóng issue của TV2/TV5.

## 2. Hợp đồng route

| Link (ví dụ ID thật trong fixture) | Kỳ vọng |
|---|---|
| `auramuseum://catalogue/ceramics` | Màn catalogue 2D đúng phòng. |
| `auramuseum://room/ceramics` | Màn phòng 3D khi flag bật; flag tắt → catalogue, không mount renderer. |
| `auramuseum://exhibit/11111111-1111-4111-8111-111111111111?slug=ceramics` | Detail đúng membership, dùng query phòng, không lookup location. |
| `auramuseum://exhibit/11111111-1111-4111-8111-111111111111?roomSlug=ceramics` | Alias tương thích route cũ. |
| `auramuseum://exhibit/11111111-1111-4111-8111-111111111111` | Resolver tìm slug qua public location, sau đó query phòng. |
| `auramuseum://e/11111111-1111-4111-8111-111111111111` | Alias ổn định QR trên Mobile; replace tới Detail chỉ-ID, không đẩy alias vào history. |
| `auramuseum://room/ceramics?exhibitId=<uuid>&hotspotId=<uuid>` | Chọn đúng ID thuộc phòng, hotspot thuộc hiện vật; không auto tour/AR/audio. |
| `/e/<uuid>` trên Expo Web | Hành vi alias tương tự khi truy cập origin Expo Web; không sửa origin Web chính thức. |

- Param bắt buộc phải là một string đơn; không nhận array kể cả array một phần tử. Slug: regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`, length 1..120, cấm `search`. UUID dùng `z.string().uuid()` cùng DTO; normalize chữ thường; không nhận whitespace thừa, path traversal, slash, query fragment trong slug, percent-encoded double decode. Router đã decode thì không decode lại. Test native URL có repeated query vì Expo Router có thể collapse trước hook; nếu collapse, ghi giới hạn và chỉ thêm adapter `+native-intent` tối thiểu nếu repro chứng minh cần thiết (không listener mới, không rewrite domain). Không claim chặn trường hợp mà runtime không cung cấp thông tin.
- `slug` và `roomSlug` cùng có: chỉ chấp nhận nếu cả hai hợp lệ và bằng nhau. Thiếu cả hai là intent lookup, khác với truyền rỗng/sai. Param không biết không được truyền vào API hay report. `revisionId`, `reportedRevisionId`, media URL, redirect URL từ link không được tin; report lấy revision từ public DTO như #260.
- Slug được cung cấp hợp lệ nhưng hiện vật không thuộc phòng → not-found, không dò toàn bảo tàng, không lookup để âm thầm đổi phòng. QR chỉ-ID mới có quyền resolve vị trí mới. Nếu 3D optional ID sai/cross-room, không chọn nhầm; cho xem phòng hợp lệ với thông báo localized. Hotspot sai nhưng exhibit đúng → giữ exhibit, không chọn hotspot. Hotspot không có exhibit → bỏ hotspot và báo lỗi target.
- `scene3d=false` không mount Gallery; redirect bằng replace tới catalogue cho room-only; với exhibit ID hợp lệ và có membership thì tới Detail với slug; không tự mở AR hoặc camera. Chỉ mount renderer sau khi public room hợp lệ. Không tự động phát audio; giữ cache playback #287.
- Cold native link: Back về `(tabs)` hoặc nút về danh sách phòng/Home nếu không có history. Warm link: preserve stack do Expo Router sở hữu; không reset tabs/search; Back quay về màn trước khi có history. Alias `/e` replace duy nhất một lần; không redirect loop. Không thay browser Back history tùy tiện; dùng web test direct/reload/back thực tế. Không tự sửa deep link chưa xác minh thành arbitrary external URL.

## 3. Thiết kế resolver và state

- `parseRoomSlug(value: unknown): string | undefined`; `parseExhibitId(value: unknown): string | undefined`; `parseExhibitIntent(params: Record<string, unknown>): ExhibitIntent` với union `invalid | explicit{exhibitId,slug} | lookup{exhibitId}`; `parseRoomIntent(params): RoomIntent` với union `invalid | valid{slug,exhibitId?,hotspotId?,invalidTarget:boolean}`. Parser không I/O.
- `fetchExhibitLocation(exhibitId: string, signal?: AbortSignal): Promise<ExhibitLocation>` trong `features/navigation/exhibit-location-api.ts`: dùng `http.get<unknown>`; validate UUID response + slug bằng parser, reject ID mismatch / malformed bằng `ApiException(..., 502)`; giữ HTTP status, abort; không cache 404 thành dữ liệu. Search tái sử dụng helper, giữ AbortController và room-map fast path.
- `useExhibitDestination(intent: ExhibitIntent, focused: boolean): DestinationState` dùng `useIsRestoring`, `useIsOnline`, `useQueryClient`, `useQuery`. `DestinationState = invalid | loading | offline | not-found | error{retry:()=>void} | ready{slug,exhibitId}` (discriminant `status`). Explicit trả ready ngay, downstream room query mới xử lý restore. Invalid không request. Lookup chờ restore, online dùng key `['visitor-exhibit-location', exhibitId]`, `staleTime:0`, `gcTime:120000`, `meta:{persist:false}`, `retry: (count,error)=> count<1 && shouldRetry(count,error) && status!==429`, `refetchOnWindowFocus:false`, `refetchOnReconnect:false` (manual retry hoặc enable khi network đổi); chỉ enable focused + online + valid lookup. Không render cache location cũ trong lúc đang revalidate online; query lỗi 404 không lấy room cache thay thế; 429 có Retry-After thì disable retry trước hạn. Hủy exact key khi blur, đổi ID hoặc unmount; không ghi state từ stale callback.
- Offline lookup: sau restore, tìm trong query cache chỉ các key `roomKeys.detail(slug)` có data đã validate, room.slug khớp key, item.id đúng và roomId khớp room.id. Chỉ chấp nhận **duy nhất một phòng**; 0 hoặc >1 → offline unavailable (không scan network, không đoán). Có thể dùng kết quả location RAM nếu khớp duy nhất room detail; không dùng riêng location stale. Cache scan là snapshot đọc có giới hạn trong RAM, không mở file toàn bộ, không thêm cache index; subscribe query cache nếu cần cập nhật khi restore hoàn tất, tránh effect loop. Không tự refetch phòng offline; giữ query policy TV2. Online lookup luôn hỏi location hiện hành (QR có thể chuyển phòng); downstream query room kiểm membership, không render dữ liệu sai room. Nếu room cache có dữ liệu cũ chứa ID đã bị gỡ, online ID-only phải chờ response location mới và room revalidation trước render (sử dụng shared exact key, chỉ một forced refetch khi cần stale/revision, không fan-out). Explicit slug giữ offline-first nội dung đã cache như #260; HTTP 404 xác thực từ room revalidation không hiển thị stale content với external link. Không biến lỗi mạng thành 404.
- `getDetailStatus` mở rộng nhận `error`/`isFetching`/identity; ưu tiên invalid, restore/loading khi chưa có dữ liệu; exact cached data giữ khi refetch network lỗi trừ public 404 đã xác nhận; membership mismatch báo not-found chỉ sau query đã ổn định. Chuyển public room HTTP non-OK sang `ApiException` giữ fetch/schema và AbortSignal (không thay toàn data layer); 404 không retry; regression test cũ phải giữ nghĩa. Lỗi schema/502 thông báo generic, không lộ raw URL.
- `resolveRoomTarget(intent, room)` trả `{exhibitId?,hotspotId?,invalidTarget}` chỉ từ room đã match slug/id. Key Gallery `${room.id}:${validExhibitId??''}:${validHotspotId??''}:${linkIdentity}`; linkIdentity dựa trên route instance/normalized param, không dựa locale/refetch. Có thể dùng key room + normalized target nếu đủ warm-link test; không reset camera khi locale đổi hoặc cache refresh cùng identity. Với explicit target mới, ưu tiên intent hơn snapshot AR cũ; return AR cùng route không remount; kiểm test E9-04 hiện có. Không thay engine/tour state machine. Warm cùng exact URL không tạo thêm side effect do resolver, navigator có thể giữ màn hiện tại.

## 4. Thiết kế giao diện và localization

Tái sử dụng `CatalogueSurface`, `CatalogueHero`, `CatalogueFeedback`, `CatalogueAction`, `useCatalogueTheme`. Header native giữ localized. Feedback link invalid/not-found có CTA thật về Rooms hoặc Home, lỗi tạm thời retry đúng query, offline cold không spinner vô hạn, restore không báo 404 sớm. Một action tối thiểu 48dp, role alert/progress đúng, focus/keyboard/Back, dark mode, 320–768px, font scale 2. Không làm UI mới cho luồng đã thành công. Dùng namespace `ui.mobile.links.*` với fallback VI; reuse key `ui.common.retry`, `ui.mobile.tabs.rooms`, `ui.mobile.tabs.home`, `ui.mobile.offline.not-cached` khi nghĩa khớp. Thêm literal keys `invalid`, `not-found`, `location-loading`, `location-error`, `offline`, `target-invalid`, `home`, `rooms` nếu chưa có tương đương. Tất cả 6 locale, parameter parity, không override CMS admin. Mỗi commit thêm caller + seed + guard cùng nhau để build/test được.

## 5. Ràng buộc toàn cục và review focus

- Không thêm dependency/đổi API contract; không query room list để scan location online; không tải GLB/audio trước đúng route; 1 location request tối đa in-flight mỗi ID, 0 với slug hợp lệ; chỉ room detail đích.
- Không đổi query keys room, persist 7 ngày, auth, cache audio/GLB, analytics hoặc feature flag mặc định. Không log raw link/token/query, không thêm tracking. Dữ liệu test local/fixture; không mutate CMS/DB production.
- Review 1: `slug=search`, array/empty/conflict, UUID sai → 0 request (DL-02).
- Review 2: QR chuyển phòng / response sai ID / 404 với cache cũ → đúng room hoặc not-found, không lộ stale (DL-03/04/05).
- Review 3: cold offline restore pending, nhiều phòng cache cùng ID → không đoán, không spinner vô hạn (DL-04/05).
- Review 4: warm cùng room khác exhibit/hotspot, AR return, locale đổi → selection đúng, không reset vô cớ (DL-07).
- Review 5: Back khi cold, alias, request A đến sau B, audio session cũ → không loop, không render/auto play nhầm (DL-04/06/08/10).

## 6. File map

| File / nhóm | Trách nhiệm |
|---|---|
| `mobile/src/features/navigation/deepLinkParams.ts` + `.test.ts` | Parser/union pure. |
| `mobile/src/features/navigation/exhibit-location-api.ts` + `.test.ts` | Location contract dùng chung Search/Detail. |
| `mobile/src/features/navigation/useExhibitDestination.ts` + `.test.tsx` | Query resolver + cache offline + lifecycle. |
| `mobile/src/features/navigation/LinkFeedback.tsx` + `.test.tsx` | Feedback/CTA localized. |
| `mobile/app/e/[exhibitId].tsx` | Alias route replace. |
| `mobile/app/exhibit/[exhibitId].tsx`, `detailStatus.ts` + test | Resolve intent, query room, media ownership. |
| `mobile/app/catalogue/[slug].tsx`, `publicRoomApi.ts` + test | Slug/status guard, HTTP status. |
| `mobile/app/room/[slug].tsx`, `roomLinkTarget.ts` + test | Resolve target membership, feature flag, identity; Gallery boundary minimal nếu cần. |
| `mobile/app/_layout.tsx`, `mobile/app/+not-found.tsx` | Anchor/Back/404. |
| `mobile/src/features/search/useSearchNavigation.ts` + test | Reuse API helper, preserve Search behavior. |
| `mobile/src/features/navigation/deep-link-routes.test.tsx`, `deep-link-regression.test.tsx` | Integration tests route/cache/media/Back. |
| `back-end/src/database/seeds/public-ui-strings.ts`, `.spec.ts` | Seed và guard 6 locale. |
| `mobile/README.md` | Lệnh deep link, giới hạn HTTPS, native QA. |

## 7. Checkpoint triển khai

Mỗi checkpoint runtime: viết RED, chạy test tập trung để thấy lỗi đúng nguyên nhân, sửa tối thiểu, chạy GREEN và typecheck/lint; ghi SHA thật. Nếu RED đã xanh ở baseline, ghi no-op hoặc thêm regression có ích, không tạo commit rỗng. Các test dưới đây là tên/điều kiện đề xuất, agent phải viết assertion cụ thể. Lệnh Jest chạy từ `mobile/`; `npm test -- --runInBand <pattern>`; seed test từ `back-end/`.

### DL-01 — Baseline, URL inventory

**Files:** Hai tài liệu Plan/Task; `mobile/README.md` (đọc); WBS, route và ledger #261/#285–287.

**Consumes:** Baseline HEAD, CI, test và contract route hiện tại.

**Produces:** Bảng reproduction, SHA và blocker; chưa sửa runtime.

- [ ] **Bước 1 — RED / kiểm chứng:** Chạy full baseline typecheck/lint/Jest; xác nhận link thiếu slug → not-found, room same-slug selection và unknown route; ghi kết quả thật, kể cả test fail/skip.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm run typecheck && npm run lint && npm test -- --runInBand` (ghi exit code, baseline).. Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Fetch `origin/dev`; tạo branch nếu được giao triển khai, commit 2 docs. Không sửa lỗi nền ngoài scope.
- [ ] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "docs(mob): plan visitor deep link navigation"`. Ghi SHA vào task ledger.

### DL-02 — Parser và route contract

**Files:** Tạo `mobile/src/features/navigation/deepLinkParams.ts` + `deepLinkParams.test.ts`.

**Consumes:** DTO slug Backend, UUID Zod, router params.

**Produces:** `parseRoomSlug`, `parseExhibitId`, `parseExhibitIntent`, `parseRoomIntent` và union §3.

- [ ] **Bước 1 — RED / kiểm chứng:** `rejects invalid and reserved slugs`: search, ../, a/b, chuỗi 121 ký tự, array đều undefined; `distinguishes absent from invalid slug`: absent lookup, empty invalid; `accepts matching aliases only`: cùng slug explicit, conflict invalid; `validates optional targets`: hotspot không exhibit invalidTarget; UUID uppercase normalize.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm test -- --runInBand deepLinkParams`. Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Implement pure parser, không decode lần hai/trim lỏng; phân biệt undefined với invalid present.
- [x] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "feat(mob): validate visitor deep link parameters"`. Ghi SHA vào task ledger.

### DL-03 — Public location API dùng chung

**Files:** Tạo `mobile/src/features/navigation/exhibit-location-api.ts` + `.test.ts`; sửa `mobile/src/features/search/useSearchNavigation.ts` + test.

**Consumes:** Parser DL-02, http, ApiException, Search room map.

**Produces:** `fetchExhibitLocation(id,signal): Promise<{exhibitId:string;roomSlug:string}>`.

- [ ] **Bước 1 — RED / kiểm chứng:** `validates location identity and slug`: id khác/slug search/array → 502; `preserves 404 and abort`: 404 không fallback, signal được truyền; `search uses cached room without lookup`: 0 location call, fallback 1 khi thiếu; `late lookup cannot push`.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm test -- --runInBand exhibit-location-api useSearchNavigation`. Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Thay schema trùng của Search bằng helper; giữ logic state và cancellation, không đổi route, query key hay Search UI.
- [x] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "refactor(mob): share validated public exhibit location lookup"`. Ghi SHA vào task ledger.

### DL-04 — Resolver ID-only và offline

**Files:** Tạo `mobile/src/features/navigation/useExhibitDestination.ts` + `.test.tsx`.

**Consumes:** Intent DL-02, fetchExhibitLocation DL-03, roomKeys, QueryClient, focus/online/restore.

**Produces:** `useExhibitDestination(intent,focused): DestinationState` §3.

- [ ] **Bước 1 — RED / kiểm chứng:** `explicit and invalid never lookup`; `waits for restore`; `online lookup ignores stale cached location`; `404 never falls back`; `offline unique cached room resolves, missing or ambiguous does not`; `aborts A when B arrives`; `429 respects retry-after`; `does not persist location query`.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm test -- --runInBand useExhibitDestination`. Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Implement query exact key, meta.persist:false, gc/stale/retry §3, offline scan cache exact keys only; không fetch list hoặc tất cả room. Gate lỗi trước cached data; khi focus lại revalidate, không reuse response từ A.
- [x] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "feat(mob): resolve exhibit deep links with offline-aware location queries"`. Ghi SHA vào task ledger.

### DL-05 — Exhibit Detail và query state

**Files:** Sửa `mobile/app/exhibit/[exhibitId].tsx`, `mobile/src/features/catalogue/detailStatus.ts` + test, `mobile/src/features/scene3d/publicRoomApi.ts` + test; tạo `LinkFeedback.tsx` + test; seed/spec.

**Consumes:** Destination DL-04, useExhibit/useRoomQuery, existing player focus.

**Produces:** Detail ID-only/explicit, typed HTTP error, localized feedback với retry/CTA.

- [ ] **Bước 1 — RED / kiểm chứng:** `id-only resolves then loads one room`; `explicit wrong room never looks up`; `restoring does not show not-found`; `online location 404 hides cached exhibit`; `room 404 differs from network failure`; `no stale media during identity switch`; `cached offline ready after restore`; `report revision from DTO only`.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm test -- --runInBand detailStatus publicRoomApi LinkFeedback deep-link-routes visitor-routes-i18n`; `npm run test:seed` (Backend). Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Gate query theo ready; online QR revalidate target room trước hiển thị nếu stale, exact shared query; preserve active focus/foreground, media/session và report. HTTP error status qua ApiException; không sửa fetch toàn bộ. Add seed literals/guard.
- [x] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "fix(mob): resolve exhibit routes and distinguish public content errors"`. Ghi SHA vào task ledger.

### DL-06 — QR alias và unknown route

**Files:** Tạo `mobile/app/e/[exhibitId].tsx`; sửa `mobile/app/+not-found.tsx`, `mobile/app/_layout.tsx`; thêm `deep-link-routes.test.tsx`, seed/spec.

**Consumes:** Parser, LinkFeedback DL-02/05, Expo Router typed routes.

**Produces:** Alias `/e/:id` thay thế bằng `/exhibit/:id`; 404 localized, Stack route khai báo.

- [ ] **Bước 1 — RED / kiểm chứng:** `alias replaces once with only validated id`; `invalid alias never redirects or calls API`; `unknown route shows localized home action`; `ignores injected revision and redirect`.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm test -- --runInBand deep-link-routes LinkFeedback`; `npm run test:seed` (Backend). Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Dùng Redirect/replace sau khi validate, không chuyển tiếp params không thuộc contract; không thêm global listener hoặc association HTTPS. Giữ route names khác. Seed + guard.
- [x] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "feat(mob): support stable exhibit aliases and localized link fallback"`. Ghi SHA vào task ledger.

### DL-07 — Room, catalogue và warm selection

**Files:** Sửa `mobile/app/catalogue/[slug].tsx`, `mobile/app/room/[slug].tsx`; tạo `mobile/src/features/navigation/roomLinkTarget.ts` + test; chỉ sửa `GalleryRoomView.tsx`/test nếu boundary key không đủ; seed/spec.

**Consumes:** Parser, usePublicRoom/useRoomQuery, mapRoomDisplays, AR return state.

**Produces:** `resolveRoomTarget(intent, room)` và route guard, normalized identity key.

- [ ] **Bước 1 — RED / kiểm chứng:** `bad room slug never fetches`; `wrong room response never renders`; `warm same-room A to B selects B`; `cross-room id and foreign hotspot do not select`; `valid exhibit invalid hotspot keeps exhibit`; `locale/refetch preserves camera`; `AR return keeps snapshot`; `scene3d disabled never mounts Gallery`.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm test -- --runInBand roomLinkTarget deep-link-routes GalleryRoomView arReturnState visitor-routes-i18n`; `npm run test:seed` (Backend). Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Validate params trước query, identity/membership trước Gallery; show localized invalid-target notice; scene3d flag fallback catalogue/Detail bằng replace. Preserve actual AR return semantics, không refactor engine; test direct and warm route, seed + guard.
- [x] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "fix(mob): validate room links and restore targeted exhibit selection"`. Ghi SHA vào task ledger.

### DL-08 — Cold/warm start, Back và media lifecycle

**Files:** Sửa `mobile/app/_layout.tsx`, route integration tests; `mobile/src/features/navigation/deep-link-regression.test.tsx`.

**Consumes:** Expo Router Stack/Tabs, alias, resolver, existing audio cache/focus.

**Produces:** Anchor `(tabs)` cho cold entry (kiểm Expo Router 4 initialRouteName trong local types); Back CTA an toàn, không reset stack warm.

- [ ] **Bước 1 — RED / kiểm chứng:** `cold detail has home or rooms escape`; `warm search to external detail keeps prior state`; `alias back does not revisit alias`; `A audio unloads when B opens`; `repeated same link does not issue duplicate lookup in flight`; `browser reload and Back do not go into redirect loop`.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm test -- --runInBand deep-link-regression deep-link-routes VisitorTabs useAudioGuide AudioGuidePlayer`. Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Dùng navigator ownership, `unstable_settings.initialRouteName = "(tabs)"` nếu integration chứng minh hỗ trợ, không thêm Linking event handler. Nếu không có history, CTA replace về Rooms/Home. Không autoplay/audio cache regression. RNTL mocks không thay thế test native; kiểm browser direct/reload/back.
- [ ] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "fix(mob): preserve visitor history across cold and warm deep links"`. Ghi SHA vào task ledger.

### DL-09 — Localization, accessibility và lỗi link

**Files:** Sửa tests navigation/LinkFeedback, seed/spec nếu thiếu keys; không đổi global theme.

**Consumes:** LinkFeedback, 6 locales, CatalogueTheme.

**Produces:** Regression locale/theme/focus/feedback.

- [ ] **Bước 1 — RED / kiểm chứng:** `six locales update mounted feedback`; `invalid link has reachable action at 320px`; `offline status is not endless loading`; `retry targets only failed query`; `retry-after not clickable before deadline`; `focus and 48dp controls`.
- [ ] **Bước 2 — Chạy kiểm chứng:** `npm test -- --runInBand LinkFeedback deep-link-routes deep-link-regression`; Backend `npm run test:seed`; FE `npm test -- tests/public-ui-translations.spec.ts`. Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Đối chiếu seed literal keys, placeholder parity, Admin override; test Web keyboard và dark/light; native font 2x chờ thiết bị nếu chưa có. Không thêm chuỗi raw error.
- [x] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "test(mob): cover localized deep link feedback and accessibility"`. Ghi SHA vào task ledger.

### DL-10 — Regression, performance và bàn giao

**Files:** Tests regression; `mobile/README.md`; hai tài liệu evidence.

**Consumes:** Tất cả checkpoint, native #268, Maestro #273.

**Produces:** Quality gates, request trace, manual matrix và README command.

- [x] **Bước 1 — RED / kiểm chứng:** Test 0 network invalid, 0 lookup explicit, 1 lookup ID-only + 1 target room fetch khi cold; same-id concurrent dedupe; no fan-out; fixture và API local chỉ đọc; Home/Rooms/Search/Detail/Report/audio offline/tour/AR regressions.
- [x] **Bước 2 — Chạy kiểm chứng:** Full commands §8, `git diff --check`, `git status --short`. Với runtime checkpoint, ghi failure assertion trước sửa; baseline/no-op ghi evidence thay RED giả.
- [x] **Bước 3 — Implement:** Chạy full gates §8; kiểm native custom scheme cold/warm Android/iOS nếu có build; ghi lệnh/repro, log, SHA, blocker. Không đóng E14-03 hoặc claim HTTPS verified. Không tạo commit rỗng; nếu chỉ docs dùng `docs(mob): record deep link verification evidence`.
- [x] **Bước 4 — GREEN:** chạy lại lệnh Bước 2, Mobile typecheck/lint; nếu seed đổi thì chạy seed/FE translation guard. Expected exit 0, không skip test mới. Ghi blocker có thật riêng.
- [x] **Bước 5 — Commit:** stage đúng file của checkpoint, `git diff --cached --check`, `git commit -m "test(mob): verify visitor deep link navigation and handoff"`. Ghi SHA vào task ledger.

## 8. Quality gates và manual QA

```bash
# Chạy trong checkout được cấp quyền, có .env local, không commit secrets
cd mobile
npm ci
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

Hermes JS budget 4,194,304 bytes/platform như hiện có; nếu Windows `spawnSync npx ENOENT`, ghi lỗi thật rồi export trực tiếp Android/iOS với URL API local và đo `.hbc`, không đổi script TV1. Không dựa số liệu #261 làm PASS mới. CI chạy trên HEAD cuối cùng. Không tự thêm Maestro pipeline vì #273 thuộc TV5.

Manual QA (thay fixture slug/UUID bằng ID public thật được phép; `npx uri-scheme` dùng qua CLI sẵn có, không thêm dependency; nếu chưa có CLI dùng adb/simctl):

```bash
# Android dev build đã cài, cold start
adb shell am force-stop com.auramuseum.mobile
adb shell am start -W -a android.intent.action.VIEW -d 'auramuseum://e/11111111-1111-4111-8111-111111111111' com.auramuseum.mobile
# iOS simulator dev build đã cài (không dùng làm bằng chứng AR thật)
xcrun simctl terminate booted com.auramuseum.mobile
xcrun simctl openurl booted 'auramuseum://e/11111111-1111-4111-8111-111111111111'
```

Chạy warm khi đang ở Search hoặc room A, link room B / cùng room khác exhibit, link sai/404/429, offline cold/cache/ambiguous, Back/Android hardware back, resume, không autoplay. Với Expo Web mở trực tiếp `/e/<uuid>`, `/exhibit/<uuid>?slug=...` trên **origin Expo Web**; kiểm reload và browser Back. Chạy fixture deterministic và API local chỉ đọc tách riêng. Ghi URL đã lược secrets, request counts, screenshot/video, OS/build/SHA, expected vs actual. Device thật cần #268; nếu chưa có build ghi PENDING_DEVICE; HTTPS association PENDING_PLATFORM, không coi Web link là native verified. CMS staging PENDING_ENV nếu chưa được cấp quyền. Handoff TV5 #273 ổn định route/test IDs, không viết flow E14-03 trong PR này.

## 9. Nghiệm thu và thực thi

- AC01–AC12 trong Task là hợp đồng bắt buộc, chưa có evidence thực thi tại thời điểm soạn.
- Rà diff chỉ route/parser/resolver/feedback/seed/docs/tests; cache/audio #287, offline #285, Storage #286 không sửa ngoài regression boundary. Không ghi nhận issue đã hoàn thành thay owner.
- Reviewer kiểm cả spec compliance và code quality theo Superpowers; commit nhỏ, mỗi commit buildable; nếu gộp checkpoint phụ thuộc caller/seed thì ghi rõ SHA và lý do. Fetch dev lại trước PR, chạy lại gate nếu baseline thay đổi. Không tự push/PR.
