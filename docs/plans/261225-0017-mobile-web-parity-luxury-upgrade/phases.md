# Chi tiết các phase

Đọc [plan.md](./plan.md) trước. Đường dẫn không ghi gốc là tính từ `mobile/src/`. Mỗi gạch "PR" là một pull request vào `dev`.

## Phase 0 — Baseline và sửa lỗi lộ rõ (M)

**PR 0.1 · Back-end: ảnh bìa và số hiện vật**
- `GET /rooms` trả thêm `exhibitCount: number` và `coverImageUrl: string | null`; không đổi trường cũ.
- Chỉ tính hiện vật khách xem được, cùng điều kiện với `GET /rooms/:slug`. Không dùng lại `withLiveExhibitsCount` (nó đếm cả bản chưa xuất bản).
- Ảnh bìa là ảnh của hiện vật công khai đầu tiên theo `displayOrder`; phòng trống trả `null`.
- Lấy bằng một truy vấn gộp, không truy vấn từng phòng. `findPublicRooms` còn phục vụ sitemap nên viết hàm repository riêng cho danh sách phòng.
- Test: phòng trống, hiện vật nháp, hiện vật đã xóa, hiện vật không có ảnh, thứ tự ảnh bìa. Cập nhật OpenAPI trong `docs/api/`.
- Mobile đã đọc sẵn hai trường này (`publicRoomApi.ts`), kiểm lại URL tương đối/tuyệt đối.

**PR 0.2 · Mobile: gỡ phần kỹ thuật**
- `GalleryRoomView.tsx:431`: bỏ `layout.reason` khỏi giao diện, chỉ ghi log. `:535`: đổi "Auto: balanced" thành nhãn dễ hiểu ("Chất lượng: Tự động"), chuyển vào menu.
- Gỡ `spike-3d`, `glb-preview`, `spike-ar` khỏi `app/`; trước khi xóa view phải kiểm file nào còn dùng chung (`SPIKE_CUBE_COLORS`, `GlbArtifactView`).
- Đổi tiêu đề màn `ar-exhibit` thành chuỗi dịch "Xem trong không gian thực".

**PR 0.3 · Baseline**
- Chụp mọi màn trên một máy Android và một iPhone (sáng/tối, tiếng Việt và một ngôn ngữ dài).
- Ghi thời gian mở app, FPS phòng 3D, dung lượng bundle. Xác nhận các mục (†) trong plan.

**Xong khi:** mỗi phòng có ảnh bìa và số hiện vật đúng; không còn chữ debug; có bộ ảnh và số liệu để so sánh.

## Phase 1 — Nền tảng thiết kế và khung app (L)

**PR 1.1 · Token**
- `theme/tokens.ts`: bảng màu mục 3.1, nhóm `night` cho vùng tủ kính, thang chữ, bo góc, thời lượng chuyển động. Xóa `teal*` và emerald.
- `catalogueTheme.ts` ánh xạ từ `tokens.ts`; xóa `NAV_PALETTE`.
- Thêm `Newsreader_500Medium_Italic` vào `theme/editorialFonts.ts`.
- Test tương phản tự động cho mọi cặp chữ/nền của ba bảng màu.

**PR 1.2 · Component nền** (`components/ui/`)

| Component | Việc |
| --- | --- |
| `VitrineSurface` | Vùng luôn tối; con bên trong tự nhận màu `night` qua context |
| `DisplayText` | Tiêu đề lớn, hỗ trợ một từ nghiêng màu vàng |
| `EditorialButton` | Mở rộng bản hiện có: chính, viền, chữ; bản trên nền tối |
| `BottomSheet` | `Modal` + `PanResponder`; bẫy focus, nút đóng, nút Back Android, tránh bàn phím |
| `MuseumImage` | Bọc `expo-image`: chọn `?w=` theo `variantWidths`, nền mờ, trạng thái lỗi |
| `Reveal` | Hiện dần khi vào màn; tắt khi giảm chuyển động |
| `SectionIndex` | Số 01/02/03 và nhãn mục |

**PR 1.3 · Header riêng**
- `MuseumHeader`: trong suốt trên vùng tối, chuyển nền đặc khi cuộn. Thay header mặc định ở danh sách, chi tiết, quét QR, báo cáo, AR.
- Giữ nút quay lại hoạt động khi mở từ link lạnh (`unstable_settings.initialRouteName`).

**PR 1.4 · Thanh tab và điều hướng**
- `FloatingTabBar` phẳng, nền đêm, vạch vàng. Các tab: `index`, `collection`, `tour`, `posts`, `me`.
- Route cũ `/rooms`, `/search`, `/saved`, `/settings` chuyển hướng hoặc thành màn stack. Tab "Bài viết" chỉ bật cùng Phase 5 qua feature flag `posts`; trước đó giữ 4 tab.
- `MiniAudioBar` nằm trên thanh tab, cùng nền đêm.
- Cập nhật `maestro/smoke.yaml` (`tab-search`, `tab-settings`, `tab-rooms`), test deep link và QR.

**Xong khi:** mọi màn cũ chạy với màu mới, không màn nào còn header mặc định, mọi deep link cũ vẫn mở đúng.

## Phase 2 — Trang chủ (M)

- **Hero** cao khoảng 88% màn hình, ảnh tràn viền, phủ tối dần; tiêu đề hai dòng có từ nhấn vàng; nút "Tham quan 3D" vàng và "Xem bộ sưu tập" viền, mỗi nút một dòng để không bị ngắt chữ.
- **Dải số liệu:** số phòng · 6 ngôn ngữ · 3D/2D. Số phòng lấy từ dữ liệu thật, ẩn khi lỗi.
- **Sân khấu hiện vật** (nền đêm): lọc theo phòng, vuốt ngang, chỉ số "01/09", nút trước/sau. Không tự chạy khi bật giảm chuyển động hoặc trình đọc màn hình.
- **01 Hiện vật nổi bật · 02 Phòng trưng bày** (danh sách có số, ảnh nhỏ) **· 03 Cách tham quan** (3D, audio) **· Bài viết mới** (bật sau Phase 5).
- Giữ "Tiếp tục khám phá" cho khách quay lại, đặt ngay sau hero.
- File: `features/home/*`, `app/(tabs)/index.tsx`. Test: tải, lỗi từng phần, không có hiện vật, chữ 200%.

**Xong khi:** đặt cạnh web nhận ra cùng một thương hiệu; một phần dữ liệu lỗi không làm trắng cả trang.

## Phase 3 — Bộ sưu tập, tìm kiếm, so sánh, Của tôi (L)

**PR 3.1 · Bộ sưu tập**
- Gộp màn Phòng và danh sách hiện vật: thanh trên có tên phòng, chạm để mở `BottomSheet` chọn phòng (ảnh bìa, số hiện vật, trạng thái tải ngoại tuyến).
- Sân khấu nền đêm: hiện vật đang xem, dải ảnh nhỏ, nút "Bắt đầu tham quan 2D" (bật ở Phase 7) và "Tham quan 3D".
- Bên dưới là tường hiện vật: ảnh lớn xen lưới 2 cột; giữ lựa chọn lưới/danh sách và bộ lọc có sẵn; thêm lọc "Đã lưu".
- Dùng `FlatList` ảo hóa. `/catalogue/:slug` vẫn mở đúng phòng.

**PR 3.2 · Tìm kiếm** toàn màn hình từ thanh trên: tự focus, tìm gần đây, gợi ý phòng có ảnh, hiện vật vừa xem, lối tắt QR.

**PR 3.3 · So sánh**
- `features/compare/`: store trong phiên, tối đa 3 hiện vật, khác phòng được (như web).
- Khay nhỏ phía trên thanh tab, nhường chỗ cho `MiniAudioBar`. Màn `/compare`: vuốt ngang theo cột, tên hiện vật luôn hiện; gồm ảnh, phòng, mô tả, bản quyền.
- Xử lý: chọn hiện vật thứ 4, hiện vật vừa bị gỡ, còn dưới 2 hiện vật hợp lệ, tải lỗi một phần.

**PR 3.4 · Của tôi:** đã lưu, gần đây, ghi chú (có dữ liệu từ Phase 4), lối vào Cài đặt. Ngôn ngữ rút thành một dòng mở `BottomSheet`.

**Xong khi:** đổi phòng không rời màn; so sánh được hiện vật từ hai phòng; danh sách 100 hiện vật cuộn mượt trên máy tầm trung.

## Phase 4 — Chi tiết hiện vật (L)

**PR 4.1 · Bố cục:** `VitrineSurface` phía trên gồm ảnh trên nền mờ của chính nó, tên, tóm tắt, nút 3D/AR, lưu, chia sẻ, so sánh; trình phát audio nằm ngay trong vùng này. Phần đọc trên nền giấy: câu chuyện, bản thuyết minh, điểm chú ý, bản quyền, ghi chú, liên quan.

**PR 4.2 · Audio và phụ đề**
- Bộ đọc WebVTT thuần TypeScript, không thêm thư viện: hỗ trợ BOM, CRLF, giờ tùy chọn, nhiều dòng; bỏ thẻ định dạng; cue hỏng thì bỏ qua cue đó.
- Tô sáng câu đang đọc, chạm câu để tua, tự cuộn có thể tắt. Không có phụ đề thì hiện bản thuyết minh như hiện nay.
- Nối vào `GlobalAudioProvider` để `MiniAudioBar` cũng hiện dòng phụ đề. Phụ đề được lưu cùng audio khi tải ngoại tuyến.

**PR 4.3 · Chế độ đọc:** `features/reading/`, khóa `aura:visitor:reading:v1`, `{ enabled, fontScale: 1–1.5 }` như web. Cộng với cỡ chữ hệ thống nhưng chặn trần để không vỡ bố cục. Dùng chung cho bài viết.

**PR 4.4 · Ghi chú:** `features/notes/`, tối đa 100 ghi chú × 2.000 ký tự, tự lưu sau 500ms và khi app vào nền; báo rõ khi lưu lỗi, có thử lại; xác nhận trước khi xóa. Ghi rõ "chỉ lưu trên máy này". Không gửi nội dung vào analytics hoặc Sentry.

**PR 4.5 · Bản quyền và dọn lớp chuyển tiếp:** hiện nguồn, tác giả, giấy phép cho ảnh, audio, model. Gỡ lớp chuyển tiếp của `catalogueTheme.ts`.

**Xong khi:** nghe được audio mà không cần cuộn; phụ đề lệch không quá 300ms; tắt app rồi mở lại ghi chú vẫn còn.

## Phase 5 — Bài viết và bản tin (L)

**API**

| Gọi | Ghi chú |
| --- | --- |
| `GET /public/posts?page&pageSize` | cuộn tải thêm; bài đầu làm bài nổi bật |
| `GET /public/posts/:slug?visitorId` | trả `liked`, `content` dạng TipTap JSON |
| `POST /public/posts/:slug/like` `{ visitorId }` | cập nhật trước, hoàn lại khi lỗi |
| `POST /public/posts/:slug/view` | một lần cho mỗi bài trong một phiên |
| `GET`, `POST /public/posts/:slug/comments` | tên ≤ 80, nội dung ≤ 2.000, trường `website` luôn rỗng |
| `POST /public/newsletter/subscribe` | `{ email, locale: vi\|en, consent, website }`, trả 202 |

Các lệnh ghi giới hạn 30 lần/phút/IP; gặp 429 thì báo khách chờ, không tự gửi lại.

- **PR 5.1:** `features/posts/` (schema zod, API, query), `visitorId` ngẫu nhiên lưu trên máy (`expo-crypto`, khớp `^[A-Za-z0-9-]{16,64}$`), màn `/posts`, bật tab.
- **PR 5.2:** `PostRenderer` cho: đoạn văn, tiêu đề 2–4, danh sách lồng nhau, trích dẫn, khối mã, đường kẻ, ảnh (thường/rộng/tràn viền, chú thích, phóng to), YouTube. Mark: đậm, nghiêng, gạch chân, gạch ngang, mã, tô sáng, link. YouTube hiện ảnh bìa và mở ứng dụng ngoài vì app chưa có WebView. Chép luật `safeHref`/`youtubeId` của web kèm test chung bộ mẫu.
- **PR 5.3:** thích, chia sẻ, bình luận. Gửi xong hiện "chờ bảo tàng duyệt", giữ lại nội dung khi lỗi.
- **PR 5.4:** form bản tin trong "Của tôi" và cuối trang chủ; đồng ý phải do khách tự chọn; sau khi gửi báo kiểm tra email. Không ghi email vào log hoặc analytics.
- Link: `/posts/:slug` vào `deepLinkParams.ts` và `parseExhibitQr.ts`; khối "Bài viết mới" ở trang chủ.

**Xong khi:** một bài thật có đủ loại khối hiển thị đúng thứ tự so với web; node lạ không làm crash; đọc lại được bài đã mở khi mất mạng.

## Phase 6 — Trợ lý AI (M)

- `GET /public/ai/status` quyết định có hiện nút hay không; lỗi thì ẩn.
- `POST /public/ai/ask` `{ question: 2–500 ký tự, locale, scope? }`. `scope` là hiện vật (`id`) hoặc bài viết (`slug`) đang xem.
- Giao diện: `BottomSheet` gần toàn màn hình, câu gợi ý theo ngữ cảnh, hội thoại giữ trong phiên, nhãn "Câu trả lời do AI tạo". Ẩn nút trong 3D, AR và quét QR.
- `[n]` thành nút mở nguồn. Hàm `webPathToMobileRoute()` đổi `/collection/:room/exhibits/:id` và `/posts/:slug` sang route mobile; đường dẫn khác thì không mở.
- Đủ trạng thái: `answered`, `no_context`, `limited`, `disabled`, `error`, 429, mất mạng (giữ câu hỏi để gửi lại). Đọc câu trả lời cho trình đọc màn hình.
- Không ghi nội dung câu hỏi vào analytics hoặc Sentry.

**Xong khi:** hỏi từ trang hiện vật nhận câu trả lời có nguồn, chạm nguồn mở đúng màn, quay lại vẫn còn hội thoại.

## Phase 7 — Tham quan 2D và 3D (L)

**PR 7.1 · Tách `GalleryRoomView.tsx`** (850 dòng) thành màn, HUD và hook. Không đổi hành vi; test cũ phải đạt trước khi làm tiếp.

**PR 7.2 · Tour 2D:** đưa `GuidedTourProvider` lên trên màn 2D và 3D để giữ tiến độ khi chuyển qua lại. Thanh điều khiển ở trang chi tiết: trước, dừng/tiếp, sau, thoát, bắt đầu lại, "Tiếp tục trong 3D". Bắt đầu từ bộ sưu tập hoặc từ hiện vật đang xem. Dùng lại `guidedTourReducer`.

**PR 7.3 · HUD mới:** cảnh 3D tràn màn hình; thanh trên mỏng (quay lại, tên phòng, menu). Một joystick, kéo để nhìn. Các nút mũi tên chuyển vào tùy chọn "Điều khiển bằng nút", **tự bật khi có trình đọc màn hình**. Thẻ hiện vật thu gọn, vuốt lên xem thêm. Màu `night`, bỏ teal trong `GalleryRoomComponents`, `ArtifactHotspot3D`, `TouchNavigationHud`.

**PR 7.4 · Tìm, sơ đồ, đổi phòng:** tìm hiện vật rồi đưa camera tới; sơ đồ vẽ bằng `View` (không cần SVG), chấm hiện vật bấm được với vùng chạm 48dp khi phóng to; đổi phòng trong cảnh, giải phóng model cũ qua `roomModelManager`.

**PR 7.5 · Tab Tham quan:** chọn phòng bằng ảnh lớn như web; lối vào tour, QR, AR.

**Xong khi:** HUD ở trạng thái nghỉ che không quá 25% màn hình; đổi phòng 10 lần không tăng bộ nhớ liên tục; FPS không thấp hơn baseline quá 10%; chuyển 2D ↔ 3D giữ đúng bước.

## Phase 8 — Gói native và phát hành (M)

- **Nhận diện:** icon, adaptive icon, splash theo nền đêm và biểu tượng vàng của web (`app.config.ts` đang dùng `#0F766E`).
- **Link web mở app** (cần D4): `associatedDomains`, `intentFilters`; file `apple-app-site-association` và `assetlinks.json` phục vụ từ web. Ánh xạ `/e/:id`, `/collection/:room/exhibits/:id`, `/posts/:slug`. QR đã in vẫn mở web khi chưa cài app.
- **Chụp ảnh 3D:** ảnh từ `expo-gl`, xem trước, chia sẻ qua `expo-sharing` (module mới, chọn bản hợp Expo SDK 52). Không xin quyền thư viện ảnh.
- Tăng `version`, build mới; bản OTA sau đó chỉ tới người dùng bản này.
- Rà khai báo quyền riêng tư: email bản tin, bình luận và câu hỏi AI là dữ liệu mới được gửi đi so với bản hiện tại.
- **Kiểm phát hành:** ma trận thiết bị, TalkBack/VoiceOver toàn luồng, chữ 200%, mạng yếu/mất mạng, 6 ngôn ngữ, sáng/tối. Mở rộng Maestro: mở bài viết, lưu hiện vật, so sánh, hỏi AI bằng API giả.
- Cập nhật `docs/architecture/`, `docs/guides/` và nhật ký `docs/tasks/`.

**Xong khi:** bản build ứng viên đạt mọi điều kiện ở mục 7 của plan và so sánh với baseline Phase 0 không kém đi ở thời gian mở app và FPS.
