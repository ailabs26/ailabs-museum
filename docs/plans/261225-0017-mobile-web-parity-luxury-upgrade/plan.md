# Plan đồng bộ mobile với web khách và nâng cấp giao diện luxury

> **Ngày lập:** 2026-12-25 · **Trạng thái:** chờ duyệt, chưa viết code
> **Phạm vi:** `mobile/`, cộng một thay đổi nhỏ, tương thích ngược ở `back-end/` (Phase 0). Không gồm trang quản trị.
> **Kế thừa:** [plan ngày 12/12](../261212-mobile-luxury-ui-ux-upgrade/plan.md). Phần lớn plan đó đã có trong code; plan này chỉ làm phần còn thiếu.
> **Chi tiết từng phase:** [phases.md](./phases.md)

## 1. Kết luận

Mobile trông sơ sài vì ba lý do:

1. **Khác thương hiệu với web.** Web đã chuyển sang phong cách "Bảo tàng về đêm" (đen ấm, kem, vàng đồng). Mobile vẫn dùng xanh lục, nền trắng và thanh tab có vòng tròn nảy.
2. **Thiếu hẳn 8 nhóm chức năng** mà khách dùng được trên web: bài viết, trợ lý AI, so sánh, ghi chú, chế độ đọc, tham quan 2D có hướng dẫn, bản tin, sơ đồ phòng 3D. API cho các nhóm này đã có sẵn.
3. **Còn lộ chi tiết kỹ thuật:** chữ debug trong phòng 3D, header mặc định của hệ thống, mọi thẻ phòng cùng một ảnh.

Nên làm theo thứ tự: nền tảng thiết kế trước, rồi các màn hiện có, sau đó mới thêm chức năng. Làm ngược lại thì mỗi màn mới phải sửa giao diện hai lần.

## 2. Hiện trạng

Nguồn: đọc code và chụp cả hai bản ở khổ 390×844. Mobile được chụp qua react-native-web với dữ liệu giả, **chưa xem trên máy thật**. Các mục ghi (†) cần xác nhận lại trên thiết bị ở Phase 0.

### 2.1 Vấn đề giao diện

| # | Vấn đề | Nơi sửa |
| --- | --- | --- |
| U1 | Ba nguồn màu song song: `tokens.ts`, `catalogueTheme.ts`, `NAV_PALETTE`. Màu teal cũ `#0D9488`/`#0F766E` còn trong cảnh 3D, icon và splash | `theme/`, `features/catalogue/catalogueTheme.ts`, `FloatingTabBar.tsx`, `app.config.ts` |
| U2 | Mọi thẻ phòng dùng chung một ảnh và không có số hiện vật: app đọc `coverImageUrl`/`exhibitCount` nhưng `GET /rooms` không trả | `RoomCard.tsx`, `rooms.repository.ts` |
| U3 | Màn danh sách, chi tiết, quét QR, báo cáo dùng header trắng mặc định, đè lên phần ảnh hero (†) | `app/_layout.tsx` |
| U4 | Phòng 3D hiện "Bố cục tự do (… too-many-exhibits)" và "Auto: balanced" cho khách | `GalleryRoomView.tsx:431`, `:535` |
| U5 | HUD 3D gồm joystick và 8 nút mũi tên, cộng hai panel sáng màu, che phần lớn cảnh | `TouchNavigationHud.tsx`, `GalleryRoomView.tsx` |
| U6 | Hero trang chủ là thẻ bo góc, chữ 34px, nhãn đồng khó đọc trên nền ảnh; web dùng ảnh tràn màn hình | `HomeHero.tsx` |
| U7 | Trang chi tiết đẩy trình phát audio xuống dưới màn đầu; web đặt nó ngay trong vùng trưng bày | `ExhibitDetailView.tsx` |
| U8 | Tab Tìm kiếm trống nửa màn khi chưa nhập; Cài đặt dành gần nửa màn cho 6 dòng ngôn ngữ | `SearchScreen.tsx`, `LanguageSettings.tsx` |
| U9 | Một số đoạn chữ không dùng font thương hiệu mà rơi về font hệ thống (†) | rà toàn bộ `Text` |
| U10 | Ảnh tải bản gốc, chưa dùng `?w=` với `variantWidths` như web | nơi dùng `expo-image` |
| U11 | Route thử nghiệm `spike-3d`, `glb-preview`, `spike-ar` nằm trong app phát hành; màn AR có tiêu đề "(MOB-E9)" | `app/` |

### 2.2 Ma trận chức năng

✅ có · 🟡 có một phần · ❌ chưa có

| Chức năng | Web | Mobile | API | Phase |
| --- | :-: | :-: | --- | :-: |
| Trang chủ: hero, nổi bật, danh sách phòng | ✅ | 🟡 | có | 2 |
| Số liệu trang chủ, bài viết mới, giới thiệu 3D/audio | ✅ | 🟡 | có | 2 |
| Bộ sưu tập: đổi phòng tại chỗ, sân khấu hiện vật | ✅ | 🟡 | có | 3 |
| Tìm trong phòng và toàn bảo tàng | ✅ | ✅ | có | 3 |
| Lọc chỉ hiện vật đã lưu | ✅ | ❌ | không cần | 3 |
| So sánh 2–3 hiện vật khác phòng | ✅ | ❌ | có | 3 |
| Đã lưu, xem gần đây | ✅ | ✅ | không cần | 3 |
| Chi tiết: ảnh, audio, điểm chú ý, liên quan, báo cáo | ✅ | ✅ | có | 4 |
| Phụ đề đồng bộ với audio | ✅ | ❌ | có | 4 |
| Nguồn và bản quyền | ✅ | 🟡 | có | 4 |
| Chế độ đọc, cỡ chữ 100–150% | ✅ | ❌ | không cần | 4 |
| Ghi chú riêng | ✅ | ❌ | không cần | 4 |
| Bài viết: danh sách, chi tiết, thích, bình luận, chia sẻ | ✅ | ❌ | có | 5 |
| Trợ lý AI có trích nguồn | ✅ | ❌ | có | 6 |
| Tham quan có hướng dẫn 2D, chuyển tiếp sang 3D | ✅ | ❌ | có | 7 |
| Tham quan có hướng dẫn 3D | ✅ | ✅ | có | 7 |
| 3D: tìm hiện vật, sơ đồ phòng, đổi phòng | ✅ | ❌ | có | 7 |
| 3D: chụp ảnh lưu niệm | ✅ | ❌ | không cần | 8 |
| Đăng ký bản tin | ✅ | ❌ | có | 5 |
| Link web tự mở app | – | ❌ | cần file xác minh ở web | 8 |
| Quét QR, AR, tải phòng ngoại tuyến, rung phản hồi | – | ✅ | có | giữ nguyên |

**Không làm:** WebXR (mobile đã có AR), con trỏ tùy biến, hiệu ứng hover, dải chữ chạy, trang xác nhận/hủy bản tin (mở từ email bằng trình duyệt), đồng bộ dữ liệu khách giữa các máy (web cũng chỉ lưu cục bộ).

## 3. Hướng thiết kế: "Bảo tàng về đêm"

Ý tưởng chính lấy từ web: **hiện vật nằm trong vùng tối như tủ kính, phần đọc nằm trên giấy sáng.** Hero, sân khấu bộ sưu tập, đầu trang chi tiết, trình phát audio và phòng 3D luôn tối ở cả hai chế độ. Phần còn lại theo sáng/tối của người dùng.

### 3.1 Bảng màu (lấy từ `front-end/src/layouts/PublicLayout.module.css`)

| Vai trò | Sáng | Tối | Vùng tủ kính |
| --- | --- | --- | --- |
| Nền | `#F2EDE4` | `#0E0D0B` | `#0B0907` |
| Bề mặt | `#FBF8F2` | `#171511` | `#1A140F` |
| Chữ chính | `#16130F` (15,9:1) | `#F3EAD9` (16,3:1) | `#F6EFE2` (17,4:1) |
| Chữ phụ | `#4A433A` (8,4:1) | `#C4B59F` (9,1:1) | `#CDBFA9` (10,1:1) |
| Nút chính / chữ nút | `#16130F` / `#FBF8F2` | `#E6B56F` / `#120F0B` | `#E6B56F` / `#0B0907` |
| Nhấn, đang chọn | `#862C14` (7,6:1) | `#E6B56F` | `#E6B56F` (10,6:1) |
| Nhãn nhỏ | `#7D4F26` (6,0:1) | `#E6B56F` | `#E6B56F` |
| Đường kẻ trang trí | `#D3C7B4` | `#2F2920` | `rgba(246,239,226,.16)` |

Tỷ lệ tương phản đã tính theo công thức WCAG. Hai điều cần nhớ:
- Vàng `#E6B56F` **không được dùng làm chữ trên nền sáng** (khoảng 1,7:1).
- Màu đường kẻ chỉ để trang trí. Viền ô nhập phải dùng màu đạt tối thiểu 3:1.

### 3.2 Chữ, hình khối, chuyển động

- **Tiêu đề:** Newsreader 500, hero 48–56px, giãn chữ âm; thêm một kiểu nghiêng cho từ nhấn vàng ("Chạm vào di *sản.*"). **Nội dung:** giữ Plus Jakarta Sans.
- **Hình khối:** ảnh và thẻ gần vuông góc (2–4px) như web; nút dạng viên thuốc; sheet bo 20px phía trên. Tách khối bằng đường kẻ và khoảng trắng, bớt thẻ nổi có bóng.
- **Chuyển động:** 180ms cho phản hồi chạm, 320ms cho sheet, 600ms cho ảnh hiện dần. Mỗi màn tối đa một hiệu ứng lớn. Khi bật giảm chuyển động thì đổi trạng thái ngay.
- **Giới hạn bắt buộc:** vùng chạm ≥ 48dp, chữ phóng 200% không vỡ, không dùng màu làm tín hiệu duy nhất.

### 3.3 Điều hướng đề xuất

| Hiện tại | Đề xuất (khớp menu web) |
| --- | --- |
| Trang chủ · Phòng · Tìm kiếm · Đã lưu · Cài đặt | **Trang chủ · Bộ sưu tập · Tham quan · Bài viết · Của tôi** |

- **Tham quan:** chọn phòng 3D, tour có hướng dẫn, quét QR, AR.
- **Của tôi:** đã lưu, gần đây, ghi chú, bản tin; Cài đặt nằm sau biểu tượng bánh răng.
- **Tìm kiếm** là biểu tượng cố định ở thanh trên, mở toàn màn hình.
- **Trợ lý AI** là nút tròn nhỏ phía trên thanh tab. Trên web, nút "Hỏi trợ lý" đang che nút chính ở trang chi tiết và bộ sưu tập; mobile phải chừa chỗ để không lặp lại lỗi này.
- Thanh tab phẳng, nền đêm, mục đang chọn màu vàng kèm nhãn; bỏ vòng tròn 64px.
- Route cũ `/rooms`, `/search`, `/saved`, `/settings` vẫn phải mở được.

## 4. Lộ trình

Cỡ: S = 1 PR nhỏ · M = 2–3 PR · L = 4 PR trở lên.

| Phase | Nội dung | Cỡ | Phụ thuộc | Phát hành |
| --- | --- | :-: | --- | --- |
| 0 | Baseline trên máy thật; ảnh bìa và số hiện vật cho `GET /rooms`; gỡ chữ debug và route thử nghiệm | M | – | OTA |
| 1 | Token hợp nhất, component nền, header, thanh tab, điều hướng mới | L | 0 | OTA |
| 2 | Trang chủ | M | 1 | OTA |
| 3 | Bộ sưu tập, tìm kiếm, so sánh, Của tôi | L | 1 | OTA |
| 4 | Chi tiết: audio + phụ đề, chế độ đọc, ghi chú, bản quyền | L | 1 | OTA |
| 5 | Bài viết và bản tin | L | 1 | OTA |
| 6 | Trợ lý AI | M | 1, 5 (link nguồn tới bài viết) | OTA |
| 7 | Tour 2D; HUD 3D mới, tìm kiếm, sơ đồ, đổi phòng | L | 1, 4 | OTA |
| 8 | Gói native: icon/splash, link web mở app, chụp ảnh 3D; kiểm thử phát hành | M | tất cả | **Build mới** |

Sau Phase 1, các phase 2, 3, 4, 5 có thể chia cho nhiều người vì ít đụng file chung.

**Mốc nghiệm thu:** M1 = Phase 0–2 (app đã mang diện mạo mới) · M2 = Phase 3–5 (đủ chức năng đọc và khám phá) · M3 = Phase 6–8 (ngang web, sẵn sàng phát hành).

## 5. Quyết định kỹ thuật

1. **Phase 0–7 không thêm module native.** Dùng `Animated`, `Modal`, `PanResponder`, `expo-image`, `expo-linear-gradient` sẵn có, nhờ vậy phát hành được qua OTA. Repo hiện chưa có reanimated, gesture-handler và expo-blur; chỉ cân nhắc thêm nếu đo trên máy thật thấy giật. Nền "kính mờ" dùng màu bán trong suốt.
2. **Mọi thay đổi native gom vào Phase 8** và tăng `version` một lần, vì runtime OTA đi theo `appVersion`.
3. **Ngân sách bundle:** đo ngày 25/12/2026 là 3,62 MB trên trần 4,00 MB cho cả Android và iOS, còn dư khoảng 0,38 MB. Vì vậy không thêm thư viện lớn (markdown, SVG, WebVTT, carousel) và ghi số đo vào từng PR. Tách code theo route không giúp giảm số này trên native. Nếu chạm trần thì dọn code thừa trước, nâng trần phải có lý do riêng.
4. **Một nguồn token.** `tokens.ts` là gốc; `useCatalogueTheme()` tạm giữ làm lớp chuyển tiếp để 42 file đang dùng không phải đổi cùng lúc, rồi gỡ ở cuối Phase 4.
5. **Tái dùng khóa dịch của web** (`ui.posts.*`, `ui.ai.*`, `ui.compare.*`, `ui.notes.*`, `ui.reading.*`, `ui.guided2d.*`, `ui.minimap.*`, `ui.newsletter.*`). Khóa mới dạng `ui.mobile.*` phải seed đủ 6 ngôn ngữ. Câu nhắc "trình duyệt này" cần bản riêng cho mobile.

## 6. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Vượt trần bundle khi thêm bài viết, AI, so sánh, tour 2D (còn dư 0,38 MB) | Đo ở mỗi PR; gỡ route thử nghiệm từ Phase 0 |
| Đổi màu và tab làm vỡ nhiều test, Maestro | Giữ `testID`; cập nhật `smoke.yaml` trong cùng PR đổi tab |
| `exhibitCount` đếm cả bản chưa xuất bản: hàm sẵn có `withLiveExhibitsCount` chỉ lọc `isDeleted` | Viết truy vấn riêng theo đúng điều kiện công khai của `GET /rooms/:slug`; có test với bản nháp |
| Nội dung bài viết chứa link hoặc node lạ | Chỉ dựng node đã biết; chỉ mở `http(s)`/`mailto`; bỏ qua node lạ mà không crash |
| Thêm HUD làm phòng 3D giật | Sơ đồ cập nhật ngoài vòng render React, tối đa 10 lần/giây; đo FPS trước và sau |
| Nền tối làm ảnh hiện vật chìm | Kiểm bằng ảnh thật từ CMS, không chỉ ảnh mẫu |
| Bình luận trên app store là nội dung người dùng | Giữ kiểm duyệt trước khi hiện; rà lại khai báo quyền riêng tư ở Phase 8 |

## 7. Điều kiện hoàn thành chung

- `npm run typecheck`, `npm run lint`, `npm test -- --ci`, `npm run perf:bundle` đều đạt; Maestro smoke đạt.
- Mỗi màn có đủ trạng thái: đang tải, trống, lỗi có nút thử lại, ngoại tuyến.
- Kiểm trên ít nhất một máy Android tầm trung và một iPhone: sáng/tối, chữ 200%, TalkBack/VoiceOver, giảm chuyển động.
- Không còn màu viết tay ngoài `theme/` (trừ vật liệu cảnh 3D), không còn chữ kỹ thuật hiện cho khách.
- Mỗi PR có ảnh trước/sau, đi từ nhánh `feat/mob-…` vào `dev`.

## 8. Cần chốt trước khi làm

| # | Câu hỏi | Đề xuất | Chặn |
| --- | --- | --- | --- |
| D1 | Bỏ xanh lục, dùng bảng màu đêm/vàng của web? | Có | Phase 1 |
| D2 | Đổi 5 tab theo mục 3.3? | Có | Phase 1 |
| D3 | Cho bình luận bài viết trên mobile ngay bản đầu? | Có, vì API đã kiểm duyệt trước | Phase 5 |
| D4 | Tên miền chính thức và tài khoản ký app cho link web mở app? | Cần cung cấp | Phase 8 |
| D5 | Có bật AR ở bản production không? (`ar` hiện tắt ở staging và production) | Giữ tắt đến khi kiểm xong trên máy thật | Phase 8 |
