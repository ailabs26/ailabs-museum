# Kế hoạch triển khai — Mobile Exhibit Detail & Media Redesign (TV3)

> **Hướng dẫn agent:** Bắt buộc dùng `superpowers:executing-plans` hoặc `superpowers:subagent-driven-development`, thực hiện lần lượt từng checkpoint TDD, review diff và kiểm thử trước commit. Đánh dấu `- [ ]` trong Task khi có bằng chứng thật; không đánh dấu nghiệm thu thiết bị nếu chỉ chạy mock.

**Mục tiêu (Goal):** Hoàn thiện màn chi tiết hiện vật, trình xem ảnh, thuyết minh và báo cáo nội dung theo phong cách Contemporary Heritage Editorial; tích hợp audio offline với cache có sẵn khi được TV2 duyệt.

**Kiến trúc (Architecture):** Route giữ query phòng, identity và navigation; `ExhibitDetailView` trình bày dữ liệu published qua các section nhỏ. Dùng lại theme và primitives Catalogue của PR #256; player vẫn dùng `expo-av`, giữ resolver VI/EN của #248 và bổ sung quản lý phiên theo focus. Adapter audio độc lập với cache core, chỉ lưu bản thu do khách chủ động chọn tải.

**Công nghệ (Tech Stack):** Expo SDK 52, React Native 0.76.9, React 18.3.1, Expo Router 4, TanStack Query 5, TypeScript, Zod 3, expo-image 2, expo-av 15, expo-file-system 18, expo-crypto 14, Jest/RNTL, CMS translation 6 locale; không cài thêm dependency.

**Đặc tả:** [PUBLIC_PORTAL_DESIGN.md](../architecture/fe/PUBLIC_PORTAL_DESIGN.md) §4, §8.1–8.7, §11–12; áp dụng phần editorial/2D phù hợp Mobile, không port viewer Web hoặc các tính năng Web chưa có. [Task](../tasks/mobile-exhibit-detail-redesign.md).

**Nhánh:** `feat/mob-exhibit-detail-redesign` → `dev`. **PR title:** `feat(mob): redesign exhibit detail and media experience with heritage editorial layout`.

## 1. Baseline và nguồn đối chiếu

- Mốc khảo sát ngày 09/12/2026: `dev@2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec`; PR #259 Homepage đã merge (20:37 giờ VN). Kế thừa #248 i18n, #256 Catalogue và #259 Homepage; #254 bổ sung metadata ảnh WebP ở backend, #255 sửa cấu hình API URL cho Mobile CI.
- GitHub check-runs tại mốc này: Backend, Frontend, Frontend E2E, Mobile đều success. Đây là trạng thái CI từ GitHub, không phải kết quả tự chạy của kế hoạch. Khi thực thi phải fetch lại và ghi HEAD mới; không ép reset/rebase nhánh có thay đổi người dùng.
- [ExhibitDetailView](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/features/catalogue/ExhibitDetailView.tsx): title, ảnh 4:3 cover, mô tả, audio, transcript, report; chưa có fallback ảnh lỗi rõ ràng. [Route](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/app/exhibit/%5BexhibitId%5D.tsx): nhận slug hoặc roomSlug, đọc `useExhibit`, loading dựa isFetching nên cần test restore cache, chuyển report mới truyền exhibitId.
- [ImageViewerModal](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/features/catalogue/ImageViewerModal.tsx): Modal, PanResponder, pinch/pan/double tap, accessibility adjustable, close/reset khi đóng; giữ MIN=1 MAX=4, STEP=.5, double tap 2.5, 280ms từ `image-zoom.ts`. Cần kiểm image error, resize, identity, focus và font lớn.
- [AudioGuidePlayer](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/features/catalogue/AudioGuidePlayer.tsx), [useAudioGuide](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/features/catalogue/useAudioGuide.ts): lựa chọn bản thu theo app locale, override theo exhibit/locale, `createAsync` khi URI đổi với `shouldPlay:false`, ±10s, unload khi unmount; chưa có retry load rõ ràng hay lifecycle blur. Không dùng âm thanh giả hoặc thêm slider giả.
- [ContentReportForm](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/features/catalogue/ContentReportForm.tsx): 4 enum cố định, max 2000, toast dùng translator mới nhất, API hỗ trợ `reportedRevisionId` nhưng caller chưa truyền.
- [FileCache](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/core/cache/file-cache.ts): `get(kind,key)`, `getOrDownload(url,{kind,key})`, `remove`, `getUsage`, `enabled`; native cache tệp, dedup theo key, không AbortSignal cho download, web trả URL gốc. [Cache policy](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/core/cache/cache-policy.ts): audio 200 MiB, LRU giữ file mới kể cả quá hạn mức; ảnh memory-disk. Không tự đổi contract/service.
- [Public DTO mapper](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/back-end/src/modules/exhibits/mappers/public-exhibit.mapper.ts): audio có id/url/mimeType/sizeBytes/rights; image thêm width/height/variantWidths; `revisionId` published. Mobile mediaRefSchema passthrough giữ metadata audio runtime nhưng type chưa khai báo. `media-url.service.ts` tạo public URL tuyệt đối không ký; không dùng URL CMS preview. `localizeContent.ts` và `exhibit-detail.ts` đã có fallback nội dung, transcript và alt.
- [Catalogue theme](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/features/catalogue/catalogueTheme.ts), [CatalogueSurface](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/features/catalogue/CatalogueSurface.tsx), [CatalogueFeedback](https://github.com/ailabs26/ailabs-museum/blob/2d9bd2e8757df2f2937bd749e3b1cdcfbe14bdec/mobile/src/features/catalogue/CatalogueFeedback.tsx) là chuẩn tái sử dụng. Không đổi ThemeProvider, RootStack, Tabs, Homepage/Room List vì PR này.

## 2. Ràng buộc chung

- Phạm vi TV3: MOB-E5-01/02/03/04 (cải tiến, không tính lại SP đã merge); phần copy/i18n tiếp nối MOB-E10. Audio cache là tích hợp MOB-E3-05/06 và E12, cần review TV2. Không tự sửa module do TV2 sở hữu; nếu không được duyệt, giữ stream hiện có và ghi `PENDING_TV2`, PR UI vẫn độc lập.
- Không sửa backend runtime/API/DB, CMS, global theme, 3D/AR engine, deep-link navigation framework, app release, Maestro harness. Backend chỉ bổ sung seed UI và guard test. Không chạy seed DB thật khi chưa được phép.
- Chỉ published DTO, không bịa năm, chất liệu, lịch sử, credits, thời lượng, waveform hay ảnh. Không thêm Web on-demand viewer, favorite, notes, hotspot tương tác, subtitle engine hoặc Reading Mode mới. Các mục Web chưa có trên Mobile để backlog riêng. Có thể hiển thị credits ảnh/audio từ DTO nếu thực có, không suy diễn.
- Một ScrollView dọc, CatalogueSurface maxWidth 600dp, edges bottom/left/right khi Stack header đang có; padding 16, gap 24; không lồng FlatList. Không thêm navigation stack hay footer che nội dung. Đổi locale không remount màn, không refetch phòng vì locale.
- 6 locale VI/EN/FR/ZH/KO/JA, UI qua `t`/seed, dữ liệu qua helper hiện có; không dịch enum, ID, URI. Audio chỉ bản thu VI/EN tồn tại. Fallback ngôn ngữ phải ghi rõ; transcript độc lập với track, không giả là phụ đề đang đồng bộ.
- Giữ source và cache bằng ID; không đọc URL riêng tư, không đưa token/raw error/đường dẫn file lên UI/log. Không mở GLB/Canvas/audio trên Home/Catalogue; Detail không GLB trừ khi vào route phòng bằng hành động thật. Không autoplay kể cả khi resume, đổi locale hoặc retry.
- Chạy TDD RED→GREEN (hoặc chứng minh test đã pass nếu chỉ giữ contract), code + seed + regression test cùng commit. Các checkpoint phụ thuộc có thể gộp để không tạo commit hỏng hoặc UI nút chết; ghi lý do và SHA thực, không commit rỗng. Không push/PR/merge tự động.

## 3. Thiết kế đã đề xuất cho V1

### 3.1 Bố cục và màu sắc

```text
[ Back | Chi tiết hiện vật ]    (Stack hiện có)
[ Tên phòng / quay lại Catalogue ]
Tên hiện vật (serif)
[ Nhãn nội dung gốc nếu thiếu dịch ]
┌──────── charcoal, ảnh contain 4:3 ────────┐
│           Ảnh CMS thật                     │
│            Xem ảnh phóng to                │
└────────────────────────────────────────────┘
[ Tham quan trong phòng 3D ] (khi hợp lệ + flag)
[ Thuyết minh audio ]  VI / EN nếu có 2 track
[ Thời gian thực ] — progress — [ tổng ]
[ −10 giây ] [ Phát / Tạm dừng ] [ +10 giây ]
[ Tải bản thu để nghe offline ] (native, đủ contract)
Câu chuyện hiện vật (mô tả đầy đủ)
Bản thuyết minh (nếu có; nhãn nguồn)
Nguồn ảnh/bản thu (nếu có)
[ Báo cáo nội dung sai ]
```

- Dùng `useCatalogueTheme()`: light #F5EFE5/#FFF9F0, ink #1B2723, muted #555A53, action #064735; charcoal #17221F, onCharcoal #F2E9DB, bronze #B28B56 trang trí. Dark #121C1A/#1B2824, ink #F2E9DB, muted #D1C5B2, action #A9D5BD. Giữ token contrast và font `headingFont` hiện có; không tải font mạng. H1 30–32dp/line-height 38, H2 22–24/30, body 16–17/26–28, caption 14/20. Không cắt story/transcript/title; cho text wrap, không đặt chiều cao cố định toàn section.
- Media frame width 100%, 4:3, radius 16, contain, charcoal, tối đa chiều rộng theo surface 600dp; ảnh lỗi/missing giữ khung, motif + thông báo dịch. Không nút mở ảnh nếu URI trống; lỗi ảnh có retry thật; đổi URI/ID reset, không reset theo locale/theme. Dùng ảnh gốc hiện có, không tự nối `?w=`; responsive variants tối ưu riêng sau khi có test contract. Không fetch ảnh full modal khi chưa mở (test native/web). Một target hình ảnh có alt/hint, CTA phóng to nằm trong cùng target, không nested button.
- Room context lấy `query.data.name` qua `localizeRoom`, không request mới; back CTA tới `/catalogue/[slug]` khi slug thật. CTA 3D dùng `/room/[slug]` params `{slug, exhibitId}` với `scene3d` flag và room hợp lệ, không bắt buộc model riêng; route phòng có fallback của TV4. Không tuyên bố máy hỗ trợ GL. Giữ native Stack Back; không thay deep link contract.
- Player nằm trong paper card, không sticky; hai nút tua và play/pause 48dp, wrap khi font lớn, tiến độ hiển thị từ status thật (không kéo), mm:ss từ `formatDuration`; duration chưa biết hiển thị dấu —, không tạo thời lượng. Audio không có track thì không player. Loading/failed/offline miss có thông báo + retry thật. Không reset bản thu khi chỉ đổi bản dịch UI; đổi exhibit/locale reset override như #248.
- Fullscreen image modal luôn charcoal; thanh điều khiển − / % / + / Đóng, reset vừa khung nếu thêm nút reset thì thực hiện ngay; giữ zoom 1–4, step .5, double tap 2.5/280ms, pinch và pan. Clamp lại khi frame resize; không đổi zoom khi locale thay đổi. Back Android/onRequestClose, keyboard Escape nếu Expo Web hỗ trợ, focus về ảnh nếu platform hỗ trợ, không tạo listener toàn app. Reduced motion không fade. Lỗi ảnh có fallback và retry/close; alt đọc đúng nguồn; nếu thiếu alt dùng tên hiện vật như #248.
- Story từ description plain text, giữ xuống dòng; transcript `resolveTranscript(exhibit, locale)` và `toBcp47` cho nguồn thực, giữ cảnh báo VI fallback. Không cắt bằng numberOfLines. Credits source/author/license chỉ khi không trắng từ media hiện tại; render text thường, không tự mở URL. Report dưới cùng, form giấy ấm + radio/label/input, giữ draft/category khi đổi locale, counter thật `formatNumber(message.length, locale)` nếu thêm; không gửi lặp, không ghi raw lỗi. Giữ max 2000 và toast locale mới nhất.

### 3.2 Contract trạng thái và identity

- Route chuẩn hóa `slug ?? roomSlug`, không đổi precedence, không thêm deep link resolution. Kiểm string không rỗng và không array, không query khi thiếu slug; route invalid hiển thị not-found và đường về `/rooms`. Không thêm yêu cầu UUID cứng phá fixture đang có. Không đổi useRoomQuery/roomKeys. `useIsRestoring` hoặc `isPending` khi có slug và chưa có data → loading; `isWaitingForNetwork` trước loading → offline; query có data thắng lỗi refresh; không thấy exhibit trong payload hợp lệ → not-found. `query.data.slug` phải khớp, không render nhầm phòng.
- `DetailStatus = 'loading'|'offline'|'error'|'not-found'|'ready'`; helper thuần quyết định từ query snapshot và exhibit; `ExhibitDetailView` giữ props cũ `exhibit/loading/errorMessage/onRetry/onReport` cho tests/caller, thêm `status?`, `room?: PublicRoomPayload`, `active?: boolean` mặc định true và `onVisitRoom?/onOpenCatalogue?` hoặc href từ slug. Không render error raw; caller truyền copy dịch. Scope UI riêng `detail` không thay GalleryRoomView.
- `detailIdentity = roomId:exhibitId:revisionId-or-empty`. Khi identity đổi reset modal/audio/draft thuộc hiện vật, không reset khi theme/locale. Modal key thêm URL ảnh; chỉ mount khi open; state `viewerIdentity` so với identity + URL hiện tại, clear cũ không tự mở lại. Route `useFocusEffect` set active true/false; blur (sang Report/3D/khác), background/unmount stop & unload sound, đóng modal nếu blur; app foreground chỉ chuẩn bị lại, không tự phát. Sử dụng AppState subscription cục bộ, không đổi global provider. Test pending native load trả muộn phải dispose đúng một lần, không phát track cũ.
- Report route vẫn `/report/[exhibitId]`; truyền `reportedRevisionId` nếu có từ revision đã xem, đọc và xác thực UUID ở report route (không có thì omit; dữ liệu không hợp lệ không gửi trường đó), giữ API `submitContentReport` hiện có. Đây là bổ sung trường tùy chọn đã hỗ trợ, không đổi backend. Không lấy revision mới khi người dùng đã mở form.

### 3.3 Tích hợp audio cache (có điều kiện TV2 review)

**Chọn phương án:** giữ playback tự chuẩn bị URI trên Detail active như hiện tại (`shouldPlay:false`); kiểm cache trước khi tạo Sound, chỉ tải file offline khi bấm CTA tải bản thu. Không download cả VI/EN khi mở trang; không đổi `room-prefetch.ts` (hiện chỉ tải DTO + GLB). Cache native là best effort, OS/LRU/Settings có thể xóa. Không hứa mọi ảnh/audio đã tải cùng phòng.

- Public audio ref hiện type chỉ url/mimeType; bổ sung optional `id`, `sizeBytes`, `rights` cho audio/image từ mapper hiện tại, validation optional tolerant legacy (metadata mới lỗi → không đủ điều kiện cache/credits, không làm mất phòng); không thêm field vào backend. Dữ liệu cache cũ thiếu id/revision/size → vẫn stream khi online, không download, không suy diễn ID. Cache key `sha256(JSON.stringify([roomId, exhibitId, revisionId, trackLocale, media.id, media.url, media.sizeBytes]))` bằng `expo-crypto` (64 hex an toàn với SAFE_KEY). Dùng nguyên public URL đã validate http(s) không userinfo, không URL preview ký (exp/sig); không bỏ query bừa bãi. ID/version/track/url thay đổi → key khác, không trả bản cũ. Chỉ cache khi có id/revision hợp lệ, size nguyên dương ≤ 50 MiB (đề xuất V1, thấp hơn hạn mức 200 MiB); size không rõ vẫn stream. Review TV2 xác nhận điều kiện, file-size metadata và budget trước bật.
- `audioCacheSource.ts`: `describeAudioCache(input: AudioSourceInput): Promise<AudioCacheDescriptor | null>`; input gồm `roomId, exhibitId, revisionId?, trackLocale, media` (media type mở rộng); descriptor `{key,url,sizeBytes}`. `lookupAudioSource(input, online, deps): Promise<{kind:'local'|'remote'; uri:string}|{kind:'unavailable'}>`: nếu cache enabled và descriptor đủ, gọi `fileCache.get('audio',key)`, kiểm size bằng metadata + file tồn tại theo service; lệch size hoặc thiếu file coi miss (không phát local; không xóa bừa trong lookup). Online miss → remote URL gốc; offline miss → unavailable, không request audio. Web `fileCache.enabled=false` → remote khi online, unavailable khi offline; không giả cache local. Lỗi đọc cache không chặn stream online.
- `downloadAudioSource(descriptor,deps)` chỉ gọi `getOrDownload(url,{kind:'audio',key})` khi native enabled + online + explicit click, kiểm kết quả uri local/sizeBytes đúng. Nếu cache entry sai kích thước, loại đúng key qua `remove` rồi tải lại khi user yêu cầu (không vòng retry vô hạn); lỗi file mới không báo thành công. Không dùng auth header. Không tự đổi core cache, LRU hoặc namespace Settings. Nếu mismatch cleanup có nguy cơ xóa file active thì báo lỗi và yêu cầu TV2 review, không xóa tài nguyên đang phát.
- `useAudioSource` sở hữu lookup theo identity + active session + retry nonce; bỏ kết quả muộn khi đổi track/blur/unmount, không setState từ phiên cũ. `AudioSourceState = 'checking'|'ready'|'offline-miss'|'error'` kèm uri, local/remote; capture source ổn định trong phiên đang phát. Download state riêng `'idle'|'downloading'|'saved'|'error'` theo descriptor. Một promise theo key nhờ service, khóa tap trùng trước await; không render % giả vì FileCache không có progress. Service không hỗ trợ abort: rời màn thì chỉ bỏ cập nhật UI, download đã bấm có thể hoàn tất ở nền, không nói đã hủy. Không tự gọi remove khi unmount, không cập nhật player cũ khi promise resolve. Nút tải thành công thông báo dùng được lần mở/phát lại sau khi cache được kiểm; không chuyển URI đang phát, không auto play. Kiểm lại file khi focus/retry; khi đang phát mà mạng đổi không reload/auto pause trừ lỗi native, retry/phiên mới mới chọn lại source. Khi offline mất file hoặc lỗi phát local, báo lỗi + retry, không tự fetch khi offline. Không đảm bảo file tồn tại vĩnh viễn.
- `useAudioGuide(uri, options?: {active?:boolean; sessionKey?:string; retryKey?:number})` giữ API cũ; phiên ownership theo uri + sessionKey/retry + active. `active=false` unload kể cả route vẫn mounted. Giữ `disposeSound` unload trước detach (test hiện có); chặn callback cũ, chặn lệnh song song/nhấn nhanh; lệnh play/seek chỉ khi Sound đúng phiên. Retry explicit reset error/reload `shouldPlay:false`, không tự phát. Cần dùng status thật khi createAsync resolve, không cho callback báo ready trước khi Sound owner gán. `AudioGuidePlayer` thêm optional `sourceContext` (roomId/revisionId) và active; khi không đủ metadata vẫn chạy contract cũ. Nếu TV2 chưa duyệt, triển khai MD-07/09 với URI remote có gate offline và retry, không gọi fileCache, ghi MD-08 pending.

### 3.4 I18n, accessibility và review focus

- Tái sử dụng chính xác fallback của `ui.exhibit.*`, `ui.mobile.exhibit.*`, `ui.audio.*`, `ui.mobile.audio.*`, `ui.mobile.image.*`, `ui.report.*`; thêm key `ui.mobile.detail.*` và `ui.mobile.audio.cache-*` chỉ khi thiếu. `t('ui...','VI literal')` và seed đủ 6 locale + placeholder parity, cập nhật allowlist `MOBILE_VISITOR_FILES`. Không overwrite bản Admin. Các key mới đi cùng caller; không làm test seed yếu đi.
- Chữ thường contrast ≥4.5:1, chữ lớn/control/focus ≥3:1; 48dp targets, keyboard focus rõ, role radio/selected/disabled, progressbar không announce mỗi tick, image modal adjustable, status/error live region vừa phải. 320/360/390/430/768dp; font scale 1/1.3/2, portrait/landscape, VI/EN/FR/ZH/KO/JA, theme light/dark. Không ép accessibilityLanguage sai cho copy fallback; native screen reader cần nghiệm thu thật.
- Review focus: cache restore giả not-found (MD-11), đổi ảnh/resize modal khi đang zoom (MD-06), blur hoặc đổi track khi Sound tải chưa xong (MD-09), cache stale/size mismatch/web/late download (MD-08), đổi locale lúc report đang gửi/nhấn nhanh (MD-10). Test tại task sở hữu. Không lấy Expo Web hay mock để tuyên bố pinch/VoiceOver/Hermes thật pass.

## 4. File map và ranh giới sở hữu

| File (trong repo) | Trách nhiệm |
|---|---|
| `mobile/app/exhibit/[exhibitId].tsx`, `mobile/app/report/[exhibitId].tsx` | MD-03/05/09/10/11: query, context, focus, report route |
| `mobile/src/features/catalogue/ExhibitDetailView.tsx`, `.test.tsx` | MD-03–05/09/11/12: bố cục, section, fallback, view state |
| `mobile/src/features/catalogue/ExhibitDetailMedia.tsx`, `.test.tsx` (mới) | MD-04: frame ảnh, identity, retry, modal trigger |
| `mobile/src/features/catalogue/ExhibitStorySection.tsx`, `.test.tsx` (mới) | MD-05: story/transcript/credits |
| `mobile/src/features/catalogue/ImageViewerModal.tsx`, `.test.tsx`; `image-zoom.ts`, `.test.ts` nếu cần | MD-06: modal style, gesture/resize, a11y |
| `mobile/src/features/catalogue/AudioGuidePlayer.tsx`, `.test.tsx`; `useAudioGuide.ts`, `.test.tsx` | MD-07/09: audio UI, retry, ownership |
| `mobile/src/features/catalogue/audioCacheSource.ts`, `.test.ts`; `useAudioSource.ts`, `.test.tsx` (mới) | MD-08: adapter và source session, review TV2 |
| `mobile/src/features/scene3d/museumTypes.ts`, `publicRoomApi.ts`, `publicRoomApi.test.ts` | MD-08/05: optional published media metadata; không đổi engine |
| `mobile/src/features/catalogue/ContentReportForm.tsx`, `.test.tsx` | MD-10: form, draft, revision, submit guard |
| `mobile/src/features/catalogue/detailStatus.ts`, `.test.ts` (mới); `detail-route.test.tsx` (mới) | MD-11/13: state helper, route integration |
| `mobile/src/features/catalogue/visitor-routes-i18n.test.tsx` | MD-05/10/12/13: mounted 6 locale, navigation contract |
| `back-end/src/database/seeds/public-ui-strings.ts`, `.spec.ts` | Mỗi slice có key mới: seed và guard |
| `docs/plans/mobile-exhibit-detail-redesign-plan.md`, `docs/tasks/mobile-exhibit-detail-redesign.md` | MD-01/14: kế hoạch, evidence và bàn giao |

Chỉ tái sử dụng `catalogueTheme`, `CatalogueSurface`, `CatalogueAction`, `CatalogueFeedback`; nếu cần primitive detail riêng thì giữ trong feature Catalogue, không override global. Không sửa `core/cache/*`, `OfflineRoomButton`, `room-prefetch`, `content-report-api` (trừ test contract nếu cần), `GalleryRoomView`, Home, Search, Settings, Web source.

## 5. Checkpoint triển khai

Các đường dẫn tương đối dưới đây dùng prefix `mobile/src/features/catalogue/` khi không ghi đầy đủ; lệnh Jest chạy từ `mobile/`, backend seed từ `back-end/`. Mỗi bước test phải ghi RED/GREEN thật. Sau mỗi slice chạy typecheck và lint file liên quan hoặc toàn mobile; seed test khi có thay đổi key.
### MD-01 — Baseline & inventory

**Files:** Hai file Plan/Task; đọc source và test ở §1.

**Tiêu thụ / tạo ra (Consumes / Produces):** Tiêu thụ dev mới nhất; tạo baseline SHA và bảng inventory/ảnh trước thay đổi.

- [ ] Viết ca kiểm thử hoặc baseline: Fetch origin, kiểm branch/working tree, xác định commit merge #259 và CI; chạy baseline đầy đủ, ghi actual pass/fail/skip. Chụp Detail, Viewer, Report light/dark và audio có/không track nếu môi trường cho phép.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Đối chiếu key/caller, route, media types và cache API; trao đổi TV2 về cache key/size/eviction, ghi quyết định. Không đụng code ngoài docs.
- [ ] Chạy lại: `cd mobile && npm run typecheck && npm run lint && npm test -- --runInBand`; backend `npm run test:seed`.. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Baseline thật và blocker, không claim native. Nếu docs đã commit thì no-op.
- [ ] Review diff, stage đúng file của slice và commit: `docs(mob): plan exhibit detail and media redesign`. Không commit rỗng.

### MD-02 — Heritage Design System

**Files:** `ExhibitDetailView.tsx`, `.test.tsx`, route exhibit; seed nếu cần.

**Tiêu thụ / tạo ra (Consumes / Produces):** Dùng CatalogueSurface/Action/theme, tạo shell detail giữ props cũ.

- [ ] Viết ca kiểm thử hoặc baseline: Render title role header, đúng theme light/dark, ScrollView duy nhất, không double padding; assert route giữ Stack header. Test đổi theme không mất modal/audio state.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Áp dụng shell edges bottom/left/right và maxWidth 600; style section scoped, typography §3.1. Giữ chức năng hiện có (ảnh/audio/report) trong commit này.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/catalogueTheme.test.ts src/features/catalogue/CatalogueSurface.test.tsx`. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Không global theme change, contrast token và controls đạt test.
- [ ] Review diff, stage đúng file của slice và commit: `feat(mob): reuse heritage catalogue surfaces for exhibit details`. Không commit rỗng.

### MD-03 — Exhibit Detail Layout

**Files:** `ExhibitDetailView.tsx`, `.test.tsx`, `mobile/app/exhibit/[exhibitId].tsx`, `detail-route.test.tsx` (mới).

**Tiêu thụ / tạo ra (Consumes / Produces):** View props cũ + room?/active?; route truyền room từ query, chưa thay behavior source.

- [ ] Viết ca kiểm thử hoặc baseline: Test cùng cache room có tên localized, title/ảnh/audio/story/transcript/report theo thứ tự; thiếu description/audio không render khối rỗng. Test route params slug hoặc roomSlug, không gọi room detail mới ngoài query.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Bố trí context → title → media → action → audio → story → report; dùng section có sẵn trước khi tách; bỏ truncate tên/story. Không thêm button chưa hoạt động.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/detail-route.test.tsx`. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Layout theo §3.1, giữ navigation và data contract.
- [ ] Review diff, stage đúng file của slice và commit: `feat(mob): organize exhibit detail into editorial sections`. Không commit rỗng.

### MD-04 — Media Hero & fallback

**Files:** `ExhibitDetailMedia.tsx`, `.test.tsx`, `ExhibitDetailView.tsx`, seed/spec.

**Tiêu thụ / tạo ra (Consumes / Produces):** Tạo `ExhibitDetailMedia({exhibit,active=true}: {exhibit:PublicRoomExhibitPayload;active?:boolean})`; dùng resolveAltText và ImageViewerModal.

- [ ] Viết ca kiểm thử hoặc baseline: Test image null/blank/404 → placeholder cùng aspectRatio 4/3; URI mới reset lỗi; locale đổi không reset; ảnh contain, không mount modal trước click, onPress đúng ID. Test retry một lần và alt fallback.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Frame charcoal, Image source URI published + recyclingKey ID/revision/URL; state failure theo identity; khi lỗi không mở modal, retry reset frame mount bằng nonce. Modal chỉ mount khi visible, identity guard và active; nút mở ảnh là một target.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/ExhibitDetailMedia.test.tsx src/features/catalogue/ExhibitDetailView.test.tsx` + seed. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Không crop hiện vật, không GLB, giữ chiều cao khi lỗi.
- [ ] Review diff, stage đúng file của slice và commit: `feat(mob): present full exhibit images in a resilient media frame`. Không commit rỗng.

### MD-05 — Context, CTA & story

**Files:** `ExhibitDetailView.tsx`, `ExhibitStorySection.tsx`, `.test.tsx`, route exhibit, `museumTypes.ts`/`publicRoomApi.ts`/test nếu cần credits, seed/spec.

**Tiêu thụ / tạo ra (Consumes / Produces):** Tạo `ExhibitStorySection({exhibit}: {exhibit:PublicRoomExhibitPayload})`; localized room context, `CatalogueAction` href đúng slug; giữ resolveTranscript.

- [ ] Viết ca kiểm thử hoặc baseline: Test scene3d true/false, route `/room/[slug]` params slug/exhibitId; context đúng `/catalogue/[slug]`, không room thì không CTA sai. Story và transcript dài nguyên vẹn, VI fallback đúng và alt/media credits optional, legacy DTO parse không fail.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Dùng room.name localized, link catalogue; CTA 3D độc lập với GLB, chỉ có khi flag và room hợp lệ. Story plain text, transcript riêng, source locale. Credits chỉ khi có dữ liệu published, dùng optional metadata như §3.3 và không tự link URL.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/ExhibitStorySection.test.tsx src/features/catalogue/detail-route.test.tsx src/features/scene3d/publicRoomApi.test.ts` + seed. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Không metadata giả, không đổi engine hoặc thêm API.
- [ ] Review diff, stage đúng file của slice và commit: `feat(mob): add exhibit context and preserve published storytelling`. Không commit rỗng.

### MD-06 — Fullscreen Image Viewer

**Files:** `ImageViewerModal.tsx`, `.test.tsx`, `image-zoom.ts`/`.test.ts` nếu cần, seed/spec.

**Tiêu thụ / tạo ra (Consumes / Produces):** Giữ `ImageViewerModal({visible,uri,alt,onClose})` và toán zoom hiện tại.

- [ ] Viết ca kiểm thử hoặc baseline: Test +/− 1→4 clamp, double tap 2.5, pinch→pan, resize clamp, đổi URI khi zoom, locale giữ 200%, close/reopen reset 100%, error/close, reduced motion, accessibility increment/decrement.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Dùng charcoal root, controls 48dp wrap, % locale, ảnh contain, caption thật. Reset gesture refs khi đóng/đổi URI, clampPan khi layout đổi; tránh stale tap. Focus return/Back/keyboard nếu platform hỗ trợ; native gesture không claim chỉ từ mock.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/ImageViewerModal.test.tsx src/features/catalogue/image-zoom.test.ts src/features/catalogue/ExhibitDetailMedia.test.tsx` + seed. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Viewer hoạt động thật trên native mới nghiệm thu pinch; web fallback bằng nút.
- [ ] Review diff, stage đúng file của slice và commit: `feat(mob): refine fullscreen exhibit image viewing controls`. Không commit rỗng.

### MD-07 — Audio Guide UI

**Files:** `AudioGuidePlayer.tsx`, `.test.tsx`, `useAudioGuide.ts`, `.test.tsx`, seed/spec.

**Tiêu thụ / tạo ra (Consumes / Produces):** Giữ resolver VI/EN và override; bổ sung loading/retry state, dùng hook cũ mở rộng retryKey.

- [ ] Viết ca kiểm thử hoặc baseline: Test VI+EN/EN-only/VI-only/none; no autoplay, progress 0/unknown không NaN, ±10s, play/pause/replay, retry load không tự phát, locale đổi đúng URI, copy đổi không reload.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Player paper card; nút play/pause có label thật, ±10s wrap, progress không kéo, duration — khi chưa biết. Hiển thị load error + retry thật (nonce), track radio ≥48dp. Giữ các tests #248 và cleanup.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/AudioGuidePlayer.test.tsx src/features/catalogue/useAudioGuide.test.tsx src/features/catalogue/audioLocale.test.ts` + seed. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: UI mới đầy đủ, stream được như trước; không phụ thuộc cache chưa duyệt.
- [ ] Review diff, stage đúng file của slice và commit: `feat(mob): redesign audio guide controls and playback feedback`. Không commit rỗng.

### MD-08 — Audio Offline Cache (TV2 review)

**Files:** `audioCacheSource.ts`, `.test.ts`, `useAudioSource.ts`, `.test.tsx`, `AudioGuidePlayer.tsx`, `.test.tsx`, `museumTypes.ts`, `publicRoomApi.ts`, `.test.ts`, seed/spec.

**Tiêu thụ / tạo ra (Consumes / Produces):** Contract §3.3: descriptor, lookup/download, sourceContext, source state, shared fileCache; không sửa core.

- [ ] Viết ca kiểm thử hoặc baseline: Test hash key ổn định, khác revision/locale/id/URL, 50 MiB cap, legacy missing, invalid URL, size mismatch, native hit/miss/evicted, web passthrough, offline miss 0 network, explicit click dedup, late resolve sau blur/đổi track, cache fail stream vẫn được. Test URI local dùng đúng Sound và download không autoplay/switch đang phát.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Sau TV2 duyệt, giữ optional DTO metadata; implement adapter và source hook theo §3.3, key sha256, chỉ tải bản thu explicit. Nút tải có trạng thái thật, không cancel/progress giả. Nếu TV2 chưa duyệt, bỏ commit này (no-op pending), giữ stream và ghi blocker.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/audioCacheSource.test.ts src/features/catalogue/useAudioSource.test.tsx src/features/catalogue/AudioGuidePlayer.test.tsx src/features/scene3d/publicRoomApi.test.ts src/core/cache src/features/offline/room-prefetch.test.tsx` + seed. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Không đổi LRU/Settings/room prefetch. Native offline đã tải mới được claim sau test thật.
- [ ] Review diff, stage đúng file của slice và commit: `feat(mob): connect explicit audio downloads to existing file cache`. Không commit rỗng.

### MD-09 — Audio & modal lifecycle

**Files:** `useAudioGuide.ts`, `.test.tsx`, `AudioGuidePlayer.tsx`, `.test.tsx`, `ExhibitDetailMedia.tsx`, `ExhibitDetailView.tsx`, route exhibit, `detail-route.test.tsx`.

**Tiêu thụ / tạo ra (Consumes / Produces):** `useAudioGuide(uri,options?)` và active prop §3.2–3.3; nếu MD-08 có thì gate cả source hook.

- [ ] Viết ca kiểm thử hoặc baseline: Test blur khi play, app background, unmount, same URI khác exhibit, VI→EN→VI pending, stale callback, play/seek reject, fast tap, focus return không autoplay. Assert unload trước detach và một lần cho từng owner; modal đóng khi blur.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Route useFocusEffect + AppState active; scope session key theo detail/track, retry generation; dispose sound đúng owner, vô hiệu lệnh cũ; không giữ player phát dưới report/3D. Nếu không có cache integration, offline miss không tự load remote, retry khi online.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/useAudioGuide.test.tsx src/features/catalogue/AudioGuidePlayer.test.tsx src/features/catalogue/detail-route.test.tsx src/features/catalogue/ExhibitDetailMedia.test.tsx`. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Một owner active, không autoplay hoặc stale state; test native blur vẫn pending nếu thiếu thiết bị.
- [ ] Review diff, stage đúng file của slice và commit: `fix(mob): isolate media sessions across detail focus and identity changes`. Không commit rỗng.

### MD-10 — Content Report Redesign

**Files:** `ContentReportForm.tsx`, `.test.tsx`, route report/exhibit, `detail-route.test.tsx`, seed/spec.

**Tiêu thụ / tạo ra (Consumes / Produces):** Giữ props form và SubmitReportInput; truyền optional reportedRevisionId đúng DTO, không sửa API service.

- [ ] Viết ca kiểm thử hoặc baseline: Test 4 category enum, trim/2000 max, empty, rapid double submit (1 API), locale đổi pending giữ draft/toast mới nhất, failure giữ message, success back một lần, revision có/không/sai UUID.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Paper surface, radio rows 48dp, label/input rõ, counter locale nếu cần; keyboard/safe area; submit ref guard đồng bộ trước await, disabled/busy, tránh back/toast stale sau unmount nếu phù hợp contract. Route giữ revision đã xem, không tự fetch.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/ContentReportForm.test.tsx src/features/catalogue/detail-route.test.tsx src/features/catalogue/visitor-routes-i18n.test.tsx` + seed. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Payload đúng enum/revision, không duplicate, không tự submit offline.
- [ ] Review diff, stage đúng file của slice và commit: `feat(mob): refine content report form and retain published revision context`. Không commit rỗng.

### MD-11 — Loading, Error, Offline & cache restore

**Files:** `detailStatus.ts`, `.test.ts`, route exhibit, `ExhibitDetailView.tsx`, `.test.tsx`, `detail-route.test.tsx`, seed/spec.

**Tiêu thụ / tạo ra (Consumes / Produces):** `DetailStatus` §3.2, pure helper `resolveDetailStatus({slug,exhibitId,query,exhibit,isRestoring}): DetailStatus`; dùng CatalogueFeedback.

- [ ] Viết ca kiểm thử hoặc baseline: Test missing route params, restore isPending+idle, paused miss, error miss, stale ready+error, room mismatch, not found thật, retry đúng query. Không lộ raw server error, no audio/modal khi no data.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Phân nhánh §3.2; dùng scoped feedback cùng surface, not-found heading + đường về Rooms/Catalogue khi hợp lệ; giữ cached ready khi refresh fail. Không thay global query provider.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue/detailStatus.test.ts src/features/catalogue/detail-route.test.tsx src/features/catalogue/ExhibitDetailView.test.tsx src/features/catalogue/room-queries.test.tsx` + seed. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Không false empty/not-found khi khôi phục cache, không loop retry.
- [ ] Review diff, stage đúng file của slice và commit: `fix(mob): preserve cached exhibit detail across query state transitions`. Không commit rỗng.

### MD-12 — Responsive, Dark Mode, i18n & A11y

**Files:** Các file Detail/Media/Player/Report đã sửa, `visitor-routes-i18n.test.tsx`, seed/spec.

**Tiêu thụ / tạo ra (Consumes / Produces):** Theme scoped và 6 locale thật; dùng roles và helper format hiện có.

- [ ] Viết ca kiểm thử hoặc baseline: Mounted VI→EN→FR→ZH→KO→JA, title, image hint, transcript, audio label, report draft; không refetch query vì locale, không reset zoom, không reload audio cùng URI; contrast ≥4.5/3, touch 48, focus/disabled/busy, no overflow.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Cho control wrap, không crop title/story, safe area, clear focus states, source locale cho transcript. Guard seed mỗi file mới có literal, không đổi global; test fontScale 2, long text, CJK, dark.
- [ ] Chạy lại: `npm test -- --runInBand src/features/catalogue src/features/home src/core/i18n` + backend seed. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Mọi copy mới đủ 6 locale; device font/reader pending nếu không có thiết bị.
- [ ] Review diff, stage đúng file của slice và commit: `fix(mob): harden detail accessibility and localization across themes`. Không commit rỗng.

### MD-13 — Regression & Performance

**Files:** `detail-route.test.tsx`, các test feature liên quan; docs evidence.

**Tiêu thụ / tạo ra (Consumes / Produces):** Toàn bộ slice đã hoàn tất hoặc MD-08 pending được ghi rõ.

- [ ] Viết ca kiểm thử hoặc baseline: Test real route mocks Home/Rooms/Catalogue→Detail→Viewer→Report/3D, đúng slug/id, no extra detail query do locale, cache restored, no GLB/audio ở Home/Catalogue, chỉ một Sound owner, 0 tự download cache, ảnh lỗi và 6 locale; test fixture 1 có/không audio, 150 exhibits.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Chạy full gates; test Expo Web Chromium 320/390/768 light/dark và fixture/native nếu có. Đo baseline/after cùng dữ liệu/máy, request counts, bundle Hermes 4 MiB/platform, scroll/frame/RAM nếu thiết bị. Không claim FPS hoặc native từ Jest.
- [ ] Chạy lại: Mobile typecheck/lint/Jest/perf:bundle; backend typecheck/lint/test:seed; frontend translation regression `npm test -- tests/public-ui-translations.spec.ts`. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Không regression mới; baseline fail ghi rõ, budget và native trace có evidence hoặc pending.
- [ ] Review diff, stage đúng file của slice và commit: `test(mob): verify exhibit media lifecycle cache and visitor regressions`. Không commit rỗng.

### MD-14 — Visual QA & handoff

**Files:** Hai file Plan/Task; log/screenshot ngoài Git.

**Tiêu thụ / tạo ra (Consumes / Produces):** Bàn giao ledger đầy đủ và PR title.

- [ ] Viết ca kiểm thử hoặc baseline: Review diff toàn nhánh, test tất cả AC và review focus. Kiểm live Expo Web/dev API được phép; native pinch/zoom, background, cache offline sau restart, report keyboard, VoiceOver/TalkBack.
- [ ] Chạy ca tập trung trước sửa; ghi RED đúng nguyên nhân (hoặc baseline xanh đối với contract đã có).
- [ ] Thực hiện: Ghi SHA, lệnh, exit code, pass/fail/skip, screenshot/trace thật. Thiếu TV2/device/CMS → pending đúng. Kiểm Git status/diff, không commit generated artifacts/env/private media, không push.
- [ ] Chạy lại: `git diff origin/dev...HEAD --stat`; `git diff --check`; `git status --short`; các gate cuối. Kỳ vọng không có lỗi mới; ghi số thực tế vào Task.
- [ ] Nghiệm thu: Tài liệu khớp thực tế, không đánh dấu hoàn tất các blocker; bàn giao người dùng review.
- [ ] Review diff, stage đúng file của slice và commit: `docs(mob): record exhibit detail and media verification evidence`. Không commit rỗng.

## 6. Quality gates chung

```bash
# Từ repo root; npm ci từng project nếu thiếu dependency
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

- Cấu hình `mobile/.env` theo `.env.example` với `EXPO_PUBLIC_API_URL` đúng môi trường được phép; Expo Web backend `MOBILE_WEB_ORIGIN` đúng origin; không commit env. CI #255 đã sửa thiếu biến API URL, không mặc định lỗi cũ vẫn còn.
- Nếu Windows `perf:bundle` gặp `spawnSync npx ENOENT`, ghi failure thật, chạy `node node_modules/expo/bin/cli export --platform android --platform ios --dump-sourcemap --output-dir <thư-mục-tạm>` (kiểm `--help` đúng SDK), đo tổng `.hbc` theo `mobile/scripts/bundle-budget.json` 4.194.304 byte mỗi nền tảng. Không coi export trực tiếp là script pass. Xóa output tạm.
- Baseline #259 ledger 581 pass/2 skip, seed 16/16, frontend translation 22/22 là tham chiếu lịch sử, không phải nghiệm thu nhánh mới; phải chạy lại. Không chạy seed vào staging/production; kiểm API translation thật khi môi trường được cấp phép.

## 7. Nghiệm thu và bàn giao

Đối chiếu AC-01–14 tại Task. Các mục thiết bị, download cache thực và CMS phải có evidence riêng. Cần review TV2 trước merge MD-08; nếu chưa, PR vẫn có thể review phần UI với trạng thái pending và không claim offline audio hoàn chỉnh. Không sửa cache policy để đạt KPI giả. Sau khi merge chuyển Mobile Deep Link Navigation, Web–Mobile Helper Parity và Visitor E2E khi Maestro Harness sẵn sàng. Web on-demand viewer tiếp tục tạm hoãn.
