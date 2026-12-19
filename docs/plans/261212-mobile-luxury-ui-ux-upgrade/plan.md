# Plan Nâng Cấp Toàn Diện UI/UX Luxury Editorial & Chức Năng — Aura Museum Mobile (`mobile/`)

> **Ngày lập:** 2026-12-12  
> **Phạm vi chính:** `mobile/` (và bổ sung nhỏ không phá tương thích ngược ở `back-end/` nếu bật metadata ảnh bìa phòng)  
> **Định hướng thẩm mỹ:** **Luxury Museum Editorial** — đồng bộ ngôn ngữ thiết kế Aura Museum Web (`front-end/src/pages/client/HomePage.module.css`) và chuẩn ứng dụng bảo tàng đẳng cấp quốc tế (The Met, Louvre, MoMA, Bloomberg Connects): nền đá vôi ấm (*Warm Limestone*), chữ serif thanh lịch (*Newsreader*), sắc ngọc lục bảo đậm (*Deep Obsidian Emerald*), điểm nhấn đồng cổ (*Antique Champagne Bronze*), không gian thoáng, ảnh toàn khung (*full-bleed*), kính mờ tinh tế (*frosted glass HUD*) và micro-interaction mượt mà.  
> **Nguyên tắc bắt buộc:** Giữ nguyên & mở rộng hỗ trợ **i18n 6 ngôn ngữ** (`vi`, `en`, `fr`, `zh`, `ko`, `ja`), **Dark Mode**, **WCAG 2.2 AA** (contrast ≥ 4.5:1, vùng chạm ≥ 48dp, screen reader labels), **`useReducedMotion`**, **Offline-first**, và **100% test suite xanh** (`npm run typecheck && npm run lint && npm test`).

---

## 1. Chẩn đoán hiện trạng (Audit thực tế từ code & UI)

### 1.1 Các điểm khiến UI/UX hiện tại còn thô, thiếu cảm giác "luxury hiện đại"
1. **Typography chưa có linh hồn editorial (`catalogueTheme.ts`)**:
   - Đang fallback sang `Georgia` / Android `serif` mặc định với `fontWeight: '700'`, tạo cảm giác chữ dày, cũ (giống Times New Roman in đậm) thay vì **Newsreader** mảnh sang trọng (`400/500/600`, `letterSpacing: -0.03em`) kết hợp **Plus Jakarta Sans** cho body/UI.
2. **Hero Trang chủ đơn điệu & mất cân đối (`HomeHero.tsx`, `CatalogueSurface.tsx`)**:
   - Chỉ là khối chữ nhật màu xanh đen phẳng (`#17221F`) có chữ lớn dễ ngắt dòng xấu (*"hạn."* rớt 1 chữ lẻ).
   - Thiếu ảnh kiến trúc bảo tàng toàn khung (`aura-gallery.webp` + lớp phủ gradient tối editorial) như bản Web.
   - Hai nút CTA cùng dùng `variant="on-hero"` (viền mảnh rỗng ruột), nút trên full-width còn nút dưới (`Tham quan 3D`) co ngắn lệch trái — không có phân cấp Primary CTA vs Secondary CTA.
3. **Thẻ Phòng trưng bày thô kiểu form cũ (`RoomCard.tsx`)**:
   - Chỉ có chữ, không có ảnh bìa / preview hiện vật, không có số lượng hiện vật, không có trạng thái offline tinh gọn.
   - Nhồi **2 nút full-width khổng lồ xếp chồng** (*"Xem danh sách hiện vật"* + *"Tham quan 3D"*) trong từng card → chiếm 70% chiều cao card, gây nặng nề và lặp lại.
4. **Danh sách hiện vật thiếu nhịp điệu thị giác (`HomeFeaturedSection.tsx`, `ExhibitCatalogueCard.tsx`)**:
   - Đang xếp dọc 1 cột toàn màn hình với viền dày `borderWidth: 2`, ảnh dùng `contentFit="contain"` để lộ viền thừa nền cát, chân card là text `Xem chi tiết ↗` thô sơ.
   - Trang chủ chưa có **Carousel trượt ngang** (*editorial snap carousel*) cho "Hiện vật nổi bật"; Catalogue chưa có lưới 2 cột hoặc badge phân biệt hiện vật có `3D` / `Audio` / `AR` / `Hotspots`.
5. **Trang Chi tiết hiện vật còn rời rạc (`ExhibitDetailView.tsx`)**:
   - Tên phòng ở trên cùng bị vẽ thành một nút khung viền lớn thay vì breadcrumb/pill thanh mảnh.
   - Ảnh hiện vật nằm trong hộp viền thay vì **hero full-bleed** có thanh điều hướng kính mờ nổi phía trên (Back, Share, Yêu thích).
   - Có nút `Tham quan 3D` nhưng **thiếu nút mở AR trực tiếp** (`Xem trong AR`) dù hiện vật có GLB.
6. **Tab Bar & Thanh Tìm kiếm nặng nề (`app/(tabs)/_layout.tsx`, `SearchScreen.tsx`)**:
   - Tab bar phẳng, pill màu cát hơi thô; chưa có lối vào nhanh cho **Quét mã QR** hoặc **Bộ sưu tập đã lưu**.
   - Tab Tìm kiếm gắn cả một khối `CatalogueHero` đen lớn phía trên ô nhập, chiếm gần 1/3 màn hình trên điện thoại.
7. **Không gian 3D bị bóp nhỏ (`GalleryRoomView.tsx`)**:
   - Header bar + `GuidedTourBar` + `selected-card` đang xếp dọc dạng block cứng trên và dưới, đẩy khung 3D còn lại quá nhỏ trên màn hình dọc.
8. **Thiếu Skeleton Shimmer & Pull-to-Refresh**:
   - Khi tải dữ liệu hiện hộp text/spinner thô, chưa có skeleton đồng bộ khung card và chưa có `RefreshControl` kéo xuống làm mới.

### 1.2 Các chức năng cốt lõi còn thiếu cho trải nghiệm khách tham quan bảo tàng
| Mã | Chức năng còn thiếu | Giá trị cho visitor | Phụ thuộc Backend |
| --- | --- | --- | --- |
| **F1** | **Quét mã QR tại hiện vật (`/scan`)** | Khách đứng trước hiện vật thật quét QR → mở thẳng trang chi tiết / thuyết minh / AR | **Đã có sẵn API**: `GET /api/public/exhibits/:id/location` |
| **F2** | **Yêu thích (Bookmark) & Lịch sử đã xem** | Lưu hiện vật quan tâm (hoạt động offline qua `AsyncStorage`, không cần đăng nhập) + mục *"Tiếp tục khám phá"* trên Trang chủ | Không cần BE (local persist) |
| **F3** | **Mini Audio Player toàn app (Persistent)** | Nghe thuyết minh liên tục ngay cả khi quay ra xem hiện vật khác hoặc lướt phòng | Không cần BE (dùng `expo-av` sẵn có) |
| **F4** | **Chia sẻ hiện vật / phòng (Native Share)** | Gửi link hiện vật (`/e/:id`) hoặc phòng (`/rooms/:slug`) qua Zalo/Messenger/AirDrop | Không cần BE (`Share.share`) |
| **F5** | **Mở AR trực tiếp từ Chi tiết hiện vật** | Vào AR chỉ với 1 chạm ngay từ trang chi tiết hiện vật có GLB | Không cần BE (dùng `/ar-exhibit` & `arReturnState` sẵn có) |
| **F6** | **Lọc, Sắp xếp & Đổi Grid/List trong Catalogue** | Lọc nhanh hiện vật có `Audio` / `3D` / `Hotspot`, xem dạng lưới 2 cột hoặc danh sách | Không cần BE (lọc client trên dữ liệu phòng đã cache) |
| **F7** | **Lịch sử tìm kiếm & Gợi ý nhanh** | Lưu 6 từ khóa gần nhất, chip lọc theo loại media + phòng | Không cần BE (`AsyncStorage`) |
| **F8** | **Hiện vật liên quan cùng phòng** | Cuối trang chi tiết gợi ý carousel hiện vật kế tiếp theo `displayOrder` | Không cần BE (đã có trong cache phòng) |
| **F9** | **Cài đặt nâng cao (Haptics, Chất lượng 3D mặc định, Xóa đã lưu/lịch sử)** | Khách tự bật/tắt rung, chọn chất lượng 3D mặc định (`Auto/Cao/Trung bình/Thấp`) | Không cần BE (`AsyncStorage`) |
| **F10** | **Metadata ảnh bìa & số lượng hiện vật cho `GET /rooms` *(Tùy chọn additive)*** | `RoomCard` hiển thị ảnh bìa thật + `"12 hiện vật"` ngay từ lần gọi đầu tiên | Bổ sung additive `coverImageUrl?`, `exhibitCount?` vào `GET /api/rooms` (mobile parse `.optional()`, an toàn 100%) |

---

## 2. Hệ thống Thiết kế Luxury Editorial 2.0 (Design Spec)

### 2.1 Bảng màu chuẩn (Light — *Warm Limestone Gallery* & Dark — *Obsidian Night Gallery*)
| Token | Light Mode | Dark Mode | Vai trò |
| --- | --- | --- | --- |
| `canvas` / `background` | `#F6F1E9` | `#0F1715` | Nền trang chính ấm áp, sang trọng |
| `surface` / `paper` | `#FFFCF7` | `#16221E` | Nền card / sheet nổi |
| `surfaceElevated` | `#FFFFFF` | `#1D2C27` | Nền card có shadow / modal |
| `sand` / `surfaceMuted` | `#EAE0D2` | `#22312C` | Nền khung ảnh, chip phụ, skeleton base |
| `obsidian` / `charcoal` | `#111B18` | `#0B1210` | Nền hero tối & HUD overlay |
| `ink` / `text` | `#182320` | `#F4EDE2` | Tiêu đề & nội dung chính (contrast > 12:1) |
| `muted` / `textMuted` | `#5B6059` | `#B8AFA0` | Phụ đề, mô tả, metadata (contrast ≥ 4.8:1) |
| `emerald` / `action` | `#0A4D3C` | `#8ED0B5` | Accent thương hiệu chính |
| `onAction` | `#FFFCF7` | `#0E1A16` | Chữ trên nút primary |
| `bronze` / `gold` | `#B88E56` | `#D4AF7A` | Đường kẻ tóc (*hairline*), số thứ tự, progress audio, badge VIP |
| `bronzeSoft` | `rgba(184, 142, 86, 0.14)` | `rgba(212, 175, 122, 0.16)` | Nền badge / pill đồng nhạt |
| `glassLight` / `glassDark` | `rgba(255, 252, 247, 0.86)` | `rgba(17, 27, 24, 0.82)` | Thanh tab nổi, nút floating trên ảnh & 3D HUD |
| `hairline` / `border` | `rgba(24, 35, 32, 0.10)` | `rgba(244, 237, 226, 0.12)` | Viền mảnh 1px tinh tế (thay cho viền đậm 2px cũ) |

### 2.2 Hệ chữ (Typography Hierarchy)
Cài đặt `@expo-google-fonts/newsreader` và `@expo-google-fonts/plus-jakarta-sans` (load bằng `useFonts` ở `app/_layout.tsx`, giữ fallback `Georgia` / system sans khi đang load hoặc trong Jest):
- **Display Hero**: `Newsreader_500Medium`, `34–38px`, `lineHeight: 40–44`, `letterSpacing: -0.8`
- **Section Heading**: `Newsreader_500Medium`, `24–26px`, `lineHeight: 30–32`, `letterSpacing: -0.4`
- **Card Title**: `Newsreader_600SemiBold`, `19–20px`, `lineHeight: 25`, `letterSpacing: -0.2`
- **Eyebrow / Kicker**: `PlusJakartaSans_600SemiBold`, `11px`, `letterSpacing: 2.2`, `textTransform: 'uppercase'`, màu `bronze`
- **Body**: `PlusJakartaSans_400Regular`, `15px`, `lineHeight: 23`
- **Label / Button**: `PlusJakartaSans_600SemiBold`, `14–15px`, `letterSpacing: 0.2`
- **Caption / Meta**: `PlusJakartaSans_500Medium`, `12px`, `lineHeight: 16`

### 2.3 Nguyên tắc bố cục & Elevation
- **Bỏ viền dày 2px**, dùng viền hairline `1px` kết hợp shadow mềm (`shadowColor: '#111B18'`, `shadowOpacity: 0.07`, `shadowRadius: 16`, `shadowOffset: { width: 0, height: 6 }`, `elevation: 3`).
- **Ảnh hiện vật / phòng**: dùng `contentFit="cover"` trong khung bo góc lớn (`radius: 16–20`) có lớp phủ gradient nhẹ dưới đáy khi đặt chữ/badge; chỉ dùng `contentFit="contain"` bên trong `ImageViewerModal` toàn màn hình.
- **CTA Hierarchy rõ ràng**:
  - Trên Hero tối: Primary CTA nền **Ivory Champagne (`#F6E9D6`)** chữ `#182320` + Secondary CTA dạng **Frosted Glass** viền `rgba(255,250,242,0.35)` xếp **cùng một hàng** (flex row, `gap: 10`), co giãn gọn gàng khi fontScale lớn.
  - Trên Card sáng: Chạm trực tiếp vào toàn bộ Card để xem chi tiết/catalogue; hành động phụ (`3D`, `Offline`, `Bookmark`) đặt dưới dạng **pill / icon button gọn 44–48dp** thay vì 2 nút chữ nhật khổng lồ chồng lên nhau.

---

## 3. Lộ trình Triển khai Chi tiết (8 Phases)

> Mỗi phase tạo nhánh từ `dev` (hoặc chạy tuần tự từng PR nhỏ vào `dev`), chia commit nhỏ rõ nghĩa theo quy ước `feat(mob): ...`, và bắt buộc xanh `npm run typecheck && npm run lint && npm test` trước khi sang phase kế tiếp.

### Phase 1 — Luxury Design System 2.0, Fonts & Navigation Shell
**Mục tiêu:** Nâng cấp toàn bộ nền tảng thị giác và bộ component dùng chung.
- **Dependencies:** Thêm `@expo-google-fonts/newsreader`, `@expo-google-fonts/plus-jakarta-sans`, `expo-linear-gradient` (tương thích Expo SDK 52; có mock gọn trong `jest-setup.ts`).
- **Files cần cập nhật / tạo mới:**
  - `mobile/src/theme/tokens.ts` & `mobile/src/features/catalogue/catalogueTheme.ts`: bổ sung đầy đủ token màu luxury, shadow presets, radius scale (`12 / 16 / 20 / 999`), typography roles (`displayFont`, `headingFont`, `bodyFont`, `labelFont`).
  - `mobile/app/_layout.tsx`: nạp font Newsreader + Plus Jakarta Sans không chặn render (fallback tức thì khi chưa tải xong).
  - `mobile/src/components/ui/EditorialButton.tsx`: chuẩn hóa 4 biến thể (`primary`, `champagne`, `glass`, `outline`, `ghost`), hỗ trợ icon trái/phải, press scale nhẹ (`0.98`), tối thiểu 48dp, a11y chuẩn.
  - `mobile/src/components/ui/SectionHeader.tsx`: Eyebrow màu đồng + Heading Newsreader + link `"Xem tất cả ›"` bên phải.
  - `mobile/src/components/ui/Skeleton.tsx`: khối skeleton pulse mượt (tắt animation khi `useReducedMotion() === true`).
  - `mobile/src/components/ui/MediaBadge.tsx`: pill badge nhỏ (`3D`, `AR`, `Audio`, `Hotspots`, `Offline`).
  - `mobile/src/components/ui/VisitorIcon.tsx`: bổ sung icon `qr-code-outline`, `heart`, `heart-outline`, `share-outline`, `cube-outline`, `headset-outline`, `sparkles-outline`, `grid-outline`, `list-outline`, `play`, `pause`, `time-outline`, `compass-outline`, `chevron-forward`, `arrow-back`.
  - `mobile/app/(tabs)/_layout.tsx`: nâng cấp Bottom Tab Bar thanh mảnh sang trọng (đường kẻ tóc trên cùng, màu nền `paper` + shadow nhẹ, indicator thanh mảnh màu `bronze`/`action` dưới hoặc trên icon, label `PlusJakartaSans`, thêm tab hoặc nút truy cập nhanh hợp lý — khuyến nghị 5 tab: `Trang chủ`, `Phòng`, `Quét QR` *(nút trung tâm nổi bật)* hoặc giữ 4 tab + `Đã lưu` và đặt nút `Quét QR` nổi bật ở header Trang chủ/Phòng; **khuyến nghị 4 tab sạch: Trang chủ · Phòng · Tìm kiếm · Cài đặt** + nút **Quét QR** và **Đã lưu** ngay thanh top header Trang chủ để giữ tab bar thoáng và không phá test route cũ).
- **Kiểm chứng:** `tokens.test.ts`, `catalogueTheme.test.ts`, `Button.test.tsx`, `visitor-shell-regression.test.tsx`.

### Phase 2 — Redesign Trang chủ (`HomeScreen`) theo chuẩn Luxury Editorial
**Mục tiêu:** Biến màn Trang chủ thành điểm nhấn thị giác cao cấp ngay khi mở app.
- **Asset:** Copy `front-end/src/assets/aura-gallery-small.webp` → `mobile/assets/aura-gallery-hero.webp` làm ảnh nền kiến trúc mặc định cho Hero (khi chưa có ảnh hiện vật hoặc kết hợp làm lớp nền kiến trúc sang trọng).
- **Files cần cập nhật / tạo mới:**
  - `mobile/src/features/home/HomeTopBar.tsx`: Header gọn phía trên Trang chủ gồm wordmark `AURA MUSEUM` (Newsreader, tracking rộng) + 2 nút icon tròn kính mờ: **Quét QR** (`/scan`) và **Đã lưu** (`/saved`, có badge số lượng nếu > 0).
  - `mobile/src/features/home/HomeHero.tsx`:
    - Khung bo góc `22px`, tỷ lệ cao thoáng (`minHeight: 380`), ảnh nền kiến trúc bảo tàng (`aura-gallery-hero.webp`) phủ `LinearGradient` tối dần xuống đáy.
    - Eyebrow vàng đồng `BỘ SƯU TẬP DI SẢN SỐ`, tiêu đề Newsreader ngắn gọn cân đối (`textBreakStrategy="balanced"`), mô tả tối đa 2 dòng.
    - Hàng 2 nút CTA ngang cân xứng: Primary nền kem ngà (`Tham quan 3D` kèm icon `cube-outline`) + Secondary kính mờ (`Bộ sưu tập` kèm `arrow-forward`).
    - Nếu có `hero` exhibit, hiển thị **Curator's Pick mini-card kính mờ** ở chân Hero (thumbnail vuông bo góc + tên hiện vật + mũi tên vào chi tiết) thay vì nhét khung ảnh cát to vào giữa khối tối.
  - `mobile/src/features/home/HomeContinueSection.tsx`: Hiển thị khi người dùng có lịch sử đã xem (`historyStore`) — hàng trượt ngang thẻ nhỏ gọn *"Tiếp tục khám phá"*.
  - `mobile/src/features/home/HomeFeaturedSection.tsx`: Chuyển thành **Horizontal Editorial Carousel** (`FlatList horizontal`, `snapToInterval`, `decelerationRate="fast"`), mỗi thẻ rộng ~76% chiều ngang màn hình, ảnh `4:5` hoặc `4:3` `contentFit="cover"`, badge `3D` / `Audio`, nút tim Lưu ở góc trên phải, tiêu đề Newsreader.
  - `mobile/src/features/home/HomeRoomsSection.tsx`: Dùng `RoomCard` phiên bản mới gọn đẹp + `SectionHeader` có nút `"Xem tất cả ›"`.
  - `mobile/src/features/home/HomeExperienceSection.tsx`: Redesign thành 2 thẻ trải nghiệm ngang tinh tế (**Không gian 3D & AR** + **Thuyết minh đa ngôn ngữ**) với icon vàng đồng trong vòng tròn mờ, bỏ giao diện hộp văn bản phẳng cũ.
  - `mobile/app/(tabs)/index.tsx`: Thêm `RefreshControl` (kéo xuống làm mới danh sách phòng & hiện vật nổi bật) + `Skeleton` khi đang tải lần đầu.
- **Kiểm chứng:** Cập nhật & mở rộng `HomeHero.test.tsx`, `HomeRoomsSection.test.tsx`, `HomeFeaturedSection.test.tsx`, `HomeExperienceSection.test.tsx`, `home-route.test.tsx`.

### Phase 3 — Redesign Phòng trưng bày (`RoomsScreen`) & Catalogue (`catalogue/[slug]`) + Bộ lọc
**Mục tiêu:** Loại bỏ cảm giác "card toàn nút", biến màn Phòng & Bộ sưu tập thành tạp chí triển lãm.
- **Optional Additive Backend (khuyến nghị mạnh):**
  - Trong `back-end/src/modules/rooms/`: bổ sung `exhibitCount` và `coverImageUrl` (ảnh hiện vật công khai đầu tiên theo `displayOrder`) vào DTO trả về của `GET /api/rooms`.
  - Trong `mobile/src/features/scene3d/publicRoomApi.ts`: thêm `exhibitCount: z.number().int().nonnegative().optional()` và `coverImageUrl: z.string().nullable().optional()` (100% tương thích ngược).
- **Files mobile cần cập nhật / tạo mới:**
  - `mobile/src/features/catalogue/RoomCard.tsx`:
    - Cấu trúc **Visual Editorial Card**: Phần trên là banner ảnh `16:9` (`coverImageUrl` nếu có, fallback ảnh kiến trúc + gradient thanh lịch), góc trên trái pill số lượng hiện vật (`12 hiện vật`), góc trên phải pill trạng thái Offline (hoặc icon tải offline gọn).
    - Phần thân: Tiêu đề Newsreader + mô tả 2 dòng gọn gàng + chạm toàn card để mở Catalogue hiện vật.
    - Hàng chân card thanh mảnh (chia 1 đường hairline): bên trái link `"Khám phá bộ sưu tập ›"`, bên phải nút pill nhỏ gọn `"Vào 3D"` kèm icon khối 3D (chỉ 1 dòng duy nhất, không chồng 2 nút khổng lồ).
  - `mobile/src/features/catalogue/ExhibitCatalogueCard.tsx`:
    - Hỗ trợ 2 layout: `variant="grid"` (2 cột cho Catalogue) và `variant="list"` / `variant="carousel"`.
    - Ảnh `contentFit="cover"`, overlay góc trên trái: bộ badge năng lực (`3D`, `Audio`, `Hotspots`), góc trên phải: nút tim Bookmark (`heart` / `heart-outline`, có haptic nhẹ).
    - Viền hairline 1px + shadow mềm.
  - `mobile/src/features/catalogue/CatalogueFilterBar.tsx`:
    - Chip lọc trượt ngang: `Tất cả`, `Có thuyết minh`, `Có 3D / AR`, `Điểm khám phá`.
    - Nút chuyển đổi bố cục `Grid 2 cột` ↔ `Danh sách` + thanh tìm nhanh trong phòng.
  - `mobile/app/(tabs)/rooms.tsx` & `mobile/app/catalogue/[slug].tsx`:
    - Header gọn, bỏ khối đen nặng nề ở đầu màn; thêm `RefreshControl` + Skeleton loading.
- **Kiểm chứng:** `RoomCard.test.tsx`, `ExhibitCatalogueCard.test.tsx`, `ExhibitCatalogueList.test.tsx`, thêm `CatalogueFilterBar.test.tsx`.

### Phase 4 — Redesign Chi tiết hiện vật (`ExhibitDetailView`) + Mở AR trực tiếp + Share + Related
**Mục tiêu:** Biến trang chi tiết thành trang đọc chuyên khảo bảo tàng mượt mà, đầy đủ hành động.
- **Files cần cập nhật / tạo mới:**
  - `mobile/src/features/catalogue/ExhibitDetailView.tsx` & `ExhibitDetailMedia.tsx`:
    - **Full-bleed Hero Media** (`aspectRatio: 4/3` hoặc `1/1`, kéo lên mượt) kèm **thanh Floating Action kính mờ** góc trên: nút Quay lại (nếu ẩn header native), nút **Chia sẻ** (`Share.share`), nút **Lưu yêu thích** (Bookmark có haptic). Góc dưới phải ảnh có pill `"Phóng to"` mở `ImageViewerModal`.
    - **Breadcrumb phòng** dạng chip chữ nhỏ màu đồng (`PHÒNG TRƯNG BÀY ›`) thay vì nút viền to đùng.
    - **Tiêu đề Newsreader lớn** + hàng metadata badges (`Mô hình 3D`, `Thuyết minh vi/en`, `X điểm khám phá`) + thông báo dịch gốc tinh tế.
    - **Action Bar 2 cột ngang** (khi khả dụng):
      - Primary: `Tham quan 3D` (mở `/room/[slug]?exhibitId=...`)
      - Secondary/Gold: `Xem trong AR` (hiện khi `exhibit.model` có GLB & `isFeatureEnabled('ar')`, lưu `arReturnState` và mở `/ar-exhibit`).
    - **Hotspot Highlights**: danh sách ngang các điểm khám phá (`exhibit.hotspots`) — chạm vào 1 hotspot nhảy thẳng vào phòng 3D tại đúng `hotspotId` đó!
    - **Audio Guide Card**: thiết kế kiểu máy nghe bảo tàng (nền `obsidian` hoặc `paper` sang trọng, thanh tua vàng đồng, nút tốc độ phát `0.8x / 1x / 1.25x / 1.5x`, chọn ngôn ngữ audio dạng segmented pill, đồng bộ với `GlobalAudioProvider`).
    - **Related Exhibits**: cuối trang hiển thị carousel *"Hiện vật khác trong phòng này"* (`exhibits` cùng phòng khác `exhibit.id`).
  - `mobile/src/features/catalogue/shareExhibit.ts`: helper tạo URL chia sẻ và gọi `Share.share` có xử lý lỗi + fallback copy.
- **Kiểm chứng:** `ExhibitDetailView.test.tsx`, `ExhibitDetailMedia.test.tsx`, `AudioGuidePlayer.test.tsx`, thêm `shareExhibit.test.ts`.

### Phase 5 — Persistent Mini Audio Player toàn app
**Mục tiêu:** Khách nghe thuyết minh không bị ngắt khi chuyển sang xem hiện vật hoặc phòng khác.
- **Files cần tạo / cập nhật:**
  - `mobile/src/features/audio/GlobalAudioProvider.tsx`: quản lý 1 phiên `Audio.Sound` duy nhất toàn app (`activeTrack: { exhibitId, roomSlug, exhibitTitle, imageUrl, locale }`, `status`, `positionMs`, `durationMs`, `playbackRate`, `play`, `pause`, `seek`, `setRate`, `stop`), tích hợp `audioOfflineCache` sẵn có và tự tạm dừng khi vào AR hoặc màn khác yêu cầu dừng.
  - `mobile/src/features/audio/MiniAudioBar.tsx`: thanh nổi sang trọng (`height: 60`, nền `obsidian` bo góc `16px`, đường progress mỏng `2px` màu `bronze` ở đỉnh) đặt ngay trên Bottom Tab Bar khi có audio đang phát/tạm dừng; gồm thumbnail, tên hiện vật, nút Play/Pause, nút Đóng; chạm vào thân mở lại `/exhibit/[exhibitId]`.
  - Gắn `GlobalAudioProvider` vào `mobile/app/_layout.tsx` và gắn `MiniAudioBar` vào `app/(tabs)/_layout.tsx`.
  - Refactor `AudioGuidePlayer.tsx` đọc/điều khiển trực tiếp qua `GlobalAudioProvider` (giữ tương thích fallback khi test đơn lẻ ngoài provider).
- **Kiểm chứng:** `GlobalAudioProvider.test.tsx`, `MiniAudioBar.test.tsx`, `AudioGuidePlayer.test.tsx`, `AudioGuidePlayer.offline.test.tsx`.

### Phase 6 — Yêu thích (Saved), Lịch sử đã xem & Quét mã QR (`/scan`)
**Mục tiêu:** Hoàn thiện bộ tính năng "đồng hành tại bảo tàng" (*onsite companion*).
- **Dependencies:** Thêm `expo-camera` (cho `CameraView` quét QR, có guard kiểm tra hỗ trợ & web/test fallback).
- **Files cần tạo / cập nhật:**
  - `mobile/src/features/saved/savedStore.ts` + `SavedProvider.tsx` (`AsyncStorage`): lưu danh sách `SavedExhibitRef` (`exhibitId`, `roomSlug`, `name`, `imageUrl`, `savedAt`) và `RecentExhibitRef` (tối đa 12 hiện vật xem gần nhất).
  - `mobile/app/saved.tsx` + `mobile/src/features/saved/SavedScreen.tsx`: màn hình 2 tab nhỏ (`Đã lưu` | `Đã xem gần đây`), danh sách card gọn đẹp, nút xóa từng mục hoặc xóa lịch sử, empty state hướng dẫn khám phá.
  - `mobile/src/features/qr/parseExhibitQr.ts`: phân tích mã QR từ 3 định dạng hợp lệ:
    1. Web short link: `https://.../e/<uuid>`
    2. App deep link: `auramuseum://exhibit/<uuid>?slug=...` hoặc `auramuseum://room/<slug>`
    3. UUID thuần của hiện vật.
  - `mobile/src/features/qr/exhibitLocationApi.ts`: gọi `GET /api/public/exhibits/:id/location` (endpoint đã có sẵn trên `back-end`) để lấy `{ roomSlug, exhibitId }` với validate Zod.
  - `mobile/app/scan.tsx` + `mobile/src/features/qr/QrScannerScreen.tsx`:
    - Giao diện camera toàn màn hình với khung ngắm 4 góc màu vàng đồng (`bronze`), nút bật đèn flash, hướng dẫn ngắn gọn.
    - Xử lý đầy đủ trạng thái: đang xin quyền, từ chối quyền (có nút mở Cài đặt máy), đang tra cứu API, mã QR không hợp lệ/404, và nút nhập mã hiện vật thủ công (hữu ích khi test trên simulator/web).
- **Kiểm chứng:** `savedStore.test.ts`, `SavedScreen.test.tsx`, `parseExhibitQr.test.ts`, `QrScannerScreen.test.tsx`.

### Phase 7 — Nâng cấp Tìm kiếm (`SearchScreen`) & Cài đặt (`SettingsScreen`)
**Mục tiêu:** Gọn gàng, tức thì, mang cảm giác ứng dụng native cao cấp.
- **Files cần cập nhật / tạo mới:**
  - `mobile/src/features/search/recentSearchStore.ts`: lưu tối đa 6 từ khóa tìm gần nhất (`AsyncStorage`).
  - `mobile/src/features/search/SearchScreen.tsx` & `SearchResultCard.tsx`:
    - Bỏ khối `CatalogueHero` đen khổng lồ ở đầu trang; thay bằng header sáng thanh lịch + thanh search bo tròn pill (`icon search`, nút `x` xóa nhanh, nút `Quét QR` bên phải).
    - Khi ở trạng thái `idle`: hiển thị **Tìm kiếm gần đây** (có nút xóa từng mục) + **Khám phá theo phòng** dạng chip gọn đẹp.
    - Nâng cấp `SearchResultCard` thành thẻ ngang gọn (`thumbnail 76x76` bo góc + tên Newsreader + tên phòng màu đồng + badge Audio/3D + chevron).
  - `mobile/src/features/settings/`:
    - Bọc các mục thành **Inset Grouped Cards** sang trọng (nền `paper`, viền hairline, divider mảnh giữa các dòng, icon trong ô vuông bo tròn mềm).
    - Thêm `PreferencesSettings.tsx`: công tắc **Phản hồi rung (Haptics)** (`hapticsPreferenceStore` nối vào `core/haptics/haptics.ts`) và chọn **Chất lượng 3D mặc định** (`Auto / Cao / Trung bình / Thấp` nối vào `useSceneQuality`).
    - Thêm dòng lối tắt tới **Hiện vật đã lưu & Lịch sử** kèm số lượng.
- **Kiểm chứng:** `SearchScreen.test.tsx`, `SearchResultCard.test.tsx`, `recentSearchStore.test.ts`, `SettingsScreen.test.tsx`, `PreferencesSettings.test.tsx`.

### Phase 8 — 3D Gallery Immersive Floating HUD & Hoàn thiện Polish / Regression
**Mục tiêu:** Giải phóng không gian hiển thị 3D trên màn hình điện thoại và chốt chất lượng toàn app.
- **Files cần cập nhật:**
  - `mobile/src/features/scene3d/GalleryRoomView.tsx`:
    - Chuyển chế độ 3D sang bố cục **Full-bleed Canvas** (`flex: 1` chiếm tối đa diện tích màn hình).
    - **Top Floating Glass Bar** (overlay phía trên với `SafeAreaInsets`): nút Quay lại, tên phòng + badge số hiện vật, pill chọn chất lượng 3D gọn, nút chuyển `2D`.
    - **Bottom Floating Glass Dock**: gộp gọn `GuidedTourBar` (dạng pill nhỏ khi idle, mở rộng mượt khi đang chạy) và thẻ hiện vật đang chọn (`selected-card` / `HotspotStoryPanel`) với nút hành động gọn (`Chi tiết`, `AR`, `Đến gần`) — đảm bảo không che khuất tầm nhìn trung tâm 3D.
    - Giữ nguyên toàn bộ `testID` và `accessibilityLabel` quan trọng để không phá 27+ test trong `GalleryRoomView.test.tsx`.
  - **Regression & A11y Pass:**
    - Kiểm tra contrast cả Light & Dark mode, fontScale 1.0–2.0, `useReducedMotion`, không hardcode chuỗi tiếng Việt ngoài `t(...)`, cập nhật keys i18n mới có fallback tiếng Việt & 6 locale defaults.
    - Chạy toàn bộ `npm run typecheck`, `npm run lint`, `npm test`, và `npm run perf:bundle` để đảm bảo bundle size vẫn trong ngân sách.

---

## 4. Ma trận Kiểm chứng & Rủi ro cần phòng ngừa

| Rủi ro | Cách phòng ngừa |
| --- | --- |
| Đổi cấu trúc UI làm vỡ 80+ unit/RNTL test hiện có | Giữ nguyên `testID`, `accessibilityRole`, `accessibilityLabel` và props công khai hiện tại; cập nhật test có chủ đích khi thay đổi layout/luồng |
| Thêm `@expo-google-fonts/*`, `expo-linear-gradient`, `expo-camera` gây lỗi Jest/Expo Web | Khai báo mock chuẩn trong `mobile/jest-setup.ts`, kiểm tra `Platform.OS === 'web'` với camera QR (hiện fallback nhập mã thủ công) |
| Chậm render khi danh sách phòng nhiều ảnh | Dùng `expo-image` với `cachePolicy="disk"`, `transition={200}`, `recyclingKey`, và `FlatList` ảo hóa |
| Bundle size vượt ngân sách (`MOB-E11-03`) | Chỉ import đúng weights cần dùng của font (`Newsreader` 400/500/600, `Plus Jakarta Sans` 400/500/600/700), chạy `npm run perf:bundle` sau Phase 1 & Phase 8 |
| Rò rỉ `Audio.Sound` khi chuyển màn hoặc tắt app | Quản lý tập trung duy nhất 1 instance trong `GlobalAudioProvider` với `unloadAsync()` sạch sẽ khi đổi track hoặc unmount |
