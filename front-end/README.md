# Aura Museum Web

## Tham quan immersive

Tại `/tour`, **Mở phòng 3D** mở một Portal phủ toàn viewport và xin native fullscreen ngay trong thao tác người dùng. Nếu API không có hoặc bị từ chối, cùng không gian vẫn hoạt động trong fixed overlay. **Thoát tham quan** trả lại trang, scroll và focus; selection trên URL được giữ. Escape ưu tiên modal báo nội dung, phiên XR, chi tiết hiện vật, rồi tour. Trình duyệt có thể dành riêng Escape để kết thúc native fullscreen và đóng tour trực tiếp.

HUD gồm tên/phòng hiện tại, room selector, reset/focus/photo/VR, minimap và dải hiện vật theo thứ tự CMS. Danh mục, điểm tương tác, zoom và hướng dẫn có thể mở khi cần. Panel chi tiết cuộn độc lập trên scene; không đổi kích thước Canvas. Tab được giữ trong tour khi mở, nền inert; không dùng pointer lock. Trong lúc đổi phòng/lỗi renderer, nút thoát và Escape vẫn có hiệu lực.

Không gian trưng bày AURA rộng 35 × 36 × 12 m. [Thiết kế và kiểm chứng](../docs/tasks/grand-gallery.md) mô tả năm chủ đề và giao diện tham quan. CMS/API giữ miền tọa độ 14 × 16 × 5 m. Sau khi xét slot, `presentGallery` chiếu V1 lên năm tâm bục hoặc áp dụng bố cục theo slug, ID và checksum đã kiểm chứng cho các phòng legacy. Bản vẽ tường dùng chung một atlas, chỉ nạp ảnh có ghi nguồn và quyền sử dụng qua API media. Kiến trúc dùng limestone, lime plaster, walnut và bronze với texture tự tạo CC0 tại `public/textures/gallery/` (có script tái tạo và provenance). GLB thực vẫn dùng pipeline kiểm chứng/loading/normalization/fallback hiện có; các hình khối minh họa không phải mô hình lịch sử. Rendering giữ demand loop, ACES/sRGB, môi trường phản xạ được dispose theo renderer và tối đa một shadow map. Tier balanced giới hạn DPR 1.5, shadow 1024, anisotropy 4; tier low dùng DPR 1, contact shadow và anisotropy 2. Không thêm postprocessing. Camera entrance 700 ms nằm trong giới hạn navigation, bỏ qua nếu bị CMS placement chặn hoặc bật reduced motion; lens portrait giới hạn 82° và không ghi đè projection XR.

Regression mới: `npm.cmd test -- museum-fullscreen.spec.ts museum-immersive-ui.spec.ts museum-gallery.spec.ts museum-xr.spec.ts`. Dùng bản build production để đánh giá chính thức (`PLAYWRIGHT_PREVIEW=1`); software WebGL không đại diện GPU/điện thoại/headset thật. Kế hoạch và bằng chứng: [immersive museum redesign](../docs/plans/261026-immersive-museum-redesign/plan.md).

## Phòng GLB từ Storage private

Sau khi backend được cấu hình Storage và seed bộ model đã xác minh (xem `../back-end/README.md`), chạy `npm run dev` và mở `http://localhost:5173/tour.html?room=bo-suu-tap-glb`. Nhấn **Mở phòng 3D**, chờ **Đã tải 5/5 mô hình 3D** rồi chọn hiện vật trực tiếp hoặc từ danh mục.

- Chọn khung 3D rồi dùng **WASD** để đi, giữ **Shift** để đi nhanh. Kéo chuột hoặc dùng phím mũi tên để nhìn quanh. Dùng **+/−** hoặc cuộn chuột để tiến/lùi.
- Giữ **E** hoặc **Space** để nâng góc nhìn, **Q** để hạ. Bấm **PageUp/PageDown** để lên/xuống từng nấc. Thả phím để giữ độ cao; **Thêm điều khiển → Về tầm mắt** đưa về độ cao người đứng. Muốn xem từ trên xuống, nâng lên rồi kéo chuột xuống và dùng **WASD** để di chuyển ngang.
- Trên màn hình cảm ứng, dùng joystick trái để đi, vuốt vùng nhìn để xoay và giữ nút **Nâng góc nhìn** hoặc **Hạ góc nhìn**. Có thể dùng các thao tác này đồng thời. Chạm nhanh vào hiện vật hoặc điểm tương tác để chọn.
- Dùng **F / Tập trung hiện vật** để xem gần, **Home / Góc nhìn ban đầu** để trở về lối vào. **Escape** đóng chi tiết, **Tab** rời khung.

Frontend chỉ tải binary qua NestJS bằng http-client. GLTFLoader nằm trong lazy scene chunk; không có Supabase SDK/key/signed URL ở frontend. Chỉ tải model của phòng đang mở, tối đa hai lượt đồng thời, cache chung theo checksum trong vòng đời phòng. Đóng 3D/chuyển phòng hủy tải và dispose tài nguyên; mở lại sẽ tải mới để không giữ vô hạn model cũ. Model lỗi có retry và trạng thái DOM; model lỗi/hình khối thay thế không được tính vào số model tải thành công.

Kiểm thử bản build với backend thật:

```powershell
npm.cmd run build
$env:MUSEUM_LIVE_TEST = '1'
$env:PLAYWRIGHT_PREVIEW = '1'
npm.cmd test -- museum-glb-live.spec.ts --output=tmp/glb-live
```

`museum-glb-live` không intercept API/Storage: kiểm tra năm GLB thật, geometry/PBR, ground/center/dimensions, nested picking, focus toàn bounds, touch/mobile, reset, idle frames và hai vòng resource cleanup. Hai ca delayed-load trong `museum-glb.spec.ts` dùng bản GLB thật đã tải ở `back-end/tmp/glb-assets/`; nếu chưa có file, chúng skip rõ ràng. Các ca permission/corruption/queue/background luôn chạy bằng fixture lỗi, không được tính làm bằng chứng năm model thật. Báo cáo và giới hạn tại `../docs/museum-tour-progress.md`.

Frontend của bảo tàng WebXR, dùng React, TypeScript và Vite. Three.js được tích hợp qua React Three Fiber để scene 3D có thể chia thành component React; Three.js trực tiếp chỉ dùng ở nơi cần API renderer, loader hoặc WebXR cấp thấp.

## Trạng thái hiện tại

Ứng dụng đã có router public/admin và các màn hình quản trị. Tour chạy tại `/tour` hoặc `/tour.html`: tải phòng và hiện vật đã xuất bản từ NestJS API, catalogue DOM, GLB/placeholder, hotspots, chi tiết và scene R3F render theo nhu cầu. Một controller quản lý đi bộ desktop/touch và focus hiện vật; không có orbit controller chạy song song. Collision dùng shell phòng đang render và proxy bảo thủ của bệ/hiện vật; mọi phòng dùng chung vỏ 35 × 36 × 12 m và chủ đề theo slug công khai. Ảnh/audio đã nối vào các view public; WebXR và giới hạn thiết bị được mô tả ở cuối README. Một số file museum khác vẫn là scaffold; không dùng file rỗng làm convention.

Ngoài tham quan, trang khách có thêm:

| Tính năng | Vị trí | CMS | Tài liệu |
|---|---|---|---|
| Bài viết, tim, bình luận | `/posts`, `/posts/:slug` | `/admin/posts`, `/admin/post-comments` | [be/15](../docs/architecture/be/15-posts-and-comments.md) |
| Bản tin email | Cuối trang chủ | Dashboard → **Bản tin email** | [be/16](../docs/architecture/be/16-newsletter.md) |
| Trợ lý AI | Nút hỏi đáp, chỉ hiện khi admin đã bật | `/admin/ai-assistant` | [be/17](../docs/architecture/be/17-ai-assistant.md) |

Bảng route đầy đủ: [screens-and-demo.md](../docs/architecture/fe/screens-and-demo.md#route-đang-chạy). Bảng điều khiển 3D: [museum-experience.md](../docs/architecture/fe/museum-experience.md#điều-khiển-đang-chạy).

Quy tắc đặt tên nằm tại [docs/architecture/fe/coding-conventions.md](../docs/architecture/fe/coding-conventions.md). Thành viên và AI agent phải đọc tài liệu đó trước khi thêm code mới.

## Chạy local

Yêu cầu Node.js 24 (phiên bản CI và Docker dùng).

```sh
cd front-end
npm install
npm run dev
```

Vite mặc định chạy tại `http://localhost:5173`.

Sao chép `.env.example` thành `.env.local` nếu cần chỉnh API URL. Mặc định frontend gọi `http://localhost:3001/api`; backend phải chạy với `.env` hợp lệ và `FRONTEND_ORIGIN=http://localhost:5173`. Frontend không kết nối database/storage trực tiếp. Không commit `.env`; không tự chạy migration/seed để cung cấp nội dung test.

## Quality gates hiện có

```sh
npm run typecheck
npm run lint
npm run build
```

Browser smoke tests dùng Playwright:

```sh
npm test
```

Windows mặc định dùng Edge đã cài. Trên hệ điều hành khác, cài Chromium bằng `npx playwright install chromium`; có thể chọn browser channel qua `PLAYWRIGHT_CHANNEL`. Tests dùng software WebGL (SwiftShader), không thay thế kiểm thử GPU/điện thoại thật. Ảnh desktop/mobile nằm trong `test-results/` sau bài `gallery resizes`.

Kiểm tra bản build bằng PowerShell:

```powershell
npm.cmd run build
$env:PLAYWRIGHT_PREVIEW = '1'
$env:CI = '1'
npm.cmd test
Remove-Item Env:PLAYWRIGHT_PREVIEW
Remove-Item Env:CI
```

Nếu PowerShell chặn `npm.ps1`, dùng `npm.cmd` cho các lệnh trên. Test server dùng cổng 4173; dừng server cũ ở cổng này trước khi đổi giữa dev và preview.

Các test mặc định dùng fixture công khai khớp `ExhibitsService`, không chứng minh database thật có phòng/hiện vật. Test live được bỏ qua mặc định. Để kiểm tra backend thật đang chạy (không mock, không migration/seed), dừng Vite cũ ở cổng 5173 rồi chạy:

```powershell
$env:MUSEUM_LIVE_TEST = '1'
$env:CI = '1'
npm.cmd test -- museum-live.spec.ts
Remove-Item Env:MUSEUM_LIVE_TEST
Remove-Item Env:CI
```

Live test chạy frontend trên `http://localhost:5173` để khớp CORS local hiện có. Nếu API trả `[]`, test chỉ chứng minh trạng thái rỗng; cần nội dung đã xuất bản để kiểm chứng phòng/hiện vật live.

## Minh họa hiện vật 2D dùng chung

- `ExhibitPreview` dựng hình bằng DOM/CSS từ shape/color API, dùng ở collection, featured, catalogue tour và panel. Caption **Hình minh họa thay thế** / **Chưa có ảnh** phân biệt rõ với ảnh hiện vật thật.
- Hình không cần WebGL/Canvas hoặc file ảnh; không seed/upload thêm. Renderer Three.js vẫn dựng khối 3D riêng từ cùng dữ liệu. API box và mapper cube hiển thị cùng minh họa hộp.
- `shared/components/media/ExhibitImage` hiển thị URL ảnh API ở home/collection/detail/catalogue/panel; thiếu ảnh hoặc tải lỗi dùng `ExhibitPreview`. URL mới sau lỗi được thử lại; không đoán URL Storage.
- Focused tests: `npm.cmd test -- exhibit-preview.spec.ts collection.spec.ts home-featured.spec.ts museum-interaction.spec.ts museum-font.spec.ts`. API thật: bật `MUSEUM_LIVE_TEST=1`, chạy `npm.cmd test -- exhibit-preview-live.spec.ts`, rồi bỏ biến; không mock/DB writes.
- Fixtures nội dung public dùng 401 cho `/auth/me` và `/auth/refresh`, theo bản sửa khôi phục phiên ẩn danh của Day 4. Regression kiểm tra query public không bị khởi động lại khi bootstrap ẩn danh thất bại; live test chạy luồng thực tế riêng.
- Task/plan: [shared-exhibit-preview.md](../docs/tasks/shared-exhibit-preview.md), [shared-exhibit-preview-plan.md](../docs/plans/shared-exhibit-preview-plan.md).

## Hiện vật nổi bật trên trang chủ

- Trang `/` lấy phòng đầu tiên theo danh sách API, sắp xếp hiện vật theo `displayOrder` rồi ID và hiển thị tối đa 3 mục. Đây là quy tắc giới thiệu tạm thời, chưa phải cờ nổi bật trong CMS.
- Phòng đầu rỗng thì báo rỗng; không tải các phòng khác để điền đủ 3 thẻ. Có 1–2 mục thì hiển thị đúng số lượng; giữ nguyên nhãn mẫu và nội dung từ API.
- Thẻ dùng chung `ExhibitGrid` với collection; media null hiển thị **Chưa có ảnh**. Link **Xem bộ sưu tập của phòng này** giữ slug qua URL. Hero/giới thiệu vẫn đọc được khi API lỗi; có trạng thái tải/lỗi/rỗng và thử lại, không thay bằng demo fallback.
- Tests: `npm.cmd test -- home-featured.spec.ts collection.spec.ts public-tour-navigation.spec.ts`. Live API: bật `MUSEUM_LIVE_TEST=1`, chạy `npm.cmd test -- home-featured-live.spec.ts`, rồi bỏ biến. Test live không interception/seed/database writes; khi API rỗng chỉ chứng minh trạng thái rỗng.
- Task/plan: [home-featured-exhibits.md](../docs/tasks/home-featured-exhibits.md), [home-featured-exhibits-plan.md](../docs/plans/home-featured-exhibits-plan.md).

## Bộ sưu tập 2D

- Mở `/collection` hoặc `/collection?room=<slug>`. Chọn phòng để đọc tên/mô tả hiện vật đã xuất bản qua cùng API public của tour.
- Lựa chọn được giữ trong URL; liên kết **Tham quan phòng này trong 3D** mở tour đúng phòng. Trang collection không tải scene hoặc Canvas.
- Thẻ hiển thị ảnh API và alt text tiếng Việt; thiếu/lỗi ảnh hiển thị **Chưa có ảnh**. Danh sách, số lượng và thứ tự lấy từ API, không giới hạn cứng 5.
- Đang tải, không có phòng/hiện vật, lỗi/schema không hợp lệ và retry có trạng thái riêng; **Làm mới** cập nhật nội dung. API lỗi không được thay bằng mẫu.
- Focused tests: `npm.cmd test -- collection.spec.ts public-tour-navigation.spec.ts`. API thật (cần backend đang chạy và dữ liệu seed): đặt `MUSEUM_LIVE_TEST=1`, chạy `npm.cmd test -- collection-live.spec.ts`, rồi bỏ biến môi trường. Live collection test không mock hoặc ghi database, yêu cầu phòng lịch sử quân sự và 5 hiện vật mẫu đã seed.
- Task/plan: [client-collection.md](../docs/tasks/client-collection.md), [client-collection-plan.md](../docs/plans/client-collection-plan.md).

## Chi tiết hiện vật 2D

- Thẻ collection và hiện vật nổi bật có **Xem chi tiết**, mở `/collection/:roomSlug/exhibits/:exhibitId`. URL mở trực tiếp/reload được, đọc hiện vật public trong chi tiết phòng API hiện có, không gọi endpoint admin.
- Trang DOM hiển thị tên/phòng, ảnh API hoặc minh họa CSS, mô tả và transcript/điểm chú ý nếu có. Hotspots sắp xếp displayOrder/ID; nội dung render text, không chèn HTML. Player dùng audio vi của API; thiếu nguồn hiện trạng thái không có audio và nút disabled, không đoán URL.
- Link **Quay lại bộ sưu tập của phòng này** giữ slug; URL sai/phòng không công khai/ID không thuộc phòng có thông báo riêng. HTTP/schema lỗi có **Thử lại**, không dùng dữ liệu mẫu/cache lỗi thời thay lỗi.
- Heading nhận focus khi chuyển route hoặc trạng thái lỗi/phục hồi; background refetch thành công không giành focus khỏi link người dùng. Không cần WebGL và không tải scene/Canvas.
- Tests: `npm.cmd test -- exhibit-detail.spec.ts`. Live read-only: bật `MUSEUM_LIVE_TEST=1`, chạy `npm.cmd test -- exhibit-detail-live.spec.ts`, rồi bỏ biến. Live rỗng được annotate, không tự seed; rich transcript/hotspots được chứng minh bằng fixture nếu API thật chưa có nội dung đó.
- Lượt này chưa chuyển tour/SceneFallback sang trang 2D; đường chuyển giữ selected exhibit sẽ triển khai riêng.
- Task/plan: [exhibit-detail-2d.md](../docs/tasks/exhibit-detail-2d.md), [exhibit-detail-2d-plan.md](../docs/plans/exhibit-detail-2d-plan.md).

## Chuyển tour 3D sang 2D khi renderer lỗi

- Khi người dùng đang xem panel của một hiện vật, **Đọc chi tiết 2D** mở đúng `/collection/:roomSlug/exhibits/:exhibitId`. Khi chưa chọn hiện vật, fallback có link **Tiếp tục đọc trong giao diện 2D** tới `/collection?room=<slug>`.
- Áp dụng cho WebGL không khả dụng, context loss và lỗi tải chunk; không tự redirect, vẫn giữ danh mục DOM và link **Đọc nội dung phòng trưng bày**.
- Lỗi tải một GLB riêng lẻ không làm hỏng renderer: giữ hình khối thay thế và nút thử lại trong `ModelLoadingStatus`.
- Tests fallback: `npm.cmd test -- tour-2d-fallback.spec.ts`. Live read-only khi backend đang chạy: bật `MUSEUM_LIVE_TEST=1`, chạy `npm.cmd test -- tour-2d-fallback-live.spec.ts`, rồi bỏ biến. Không seed hoặc ghi database.
- Nếu fallback chuyển vào collection với state từ tour, trang collection chỉ đưa focus tới h1 khi navigation state báo từ fallback; refetch nền không giành focus.

## Audio guide qua API

- `AudioPlayer` tại `src/shared/components/media/AudioPlayer.tsx` nhận `src`, `label`, `subtitleUrl?`, `locale?: 'vi' | 'en'`. Trang chi tiết 2D/panel tour truyền URL audio/subtitle từ API đã validate. Public hiện chọn vi, thiếu vi không phát en; preview CMS theo locale đang chọn.
- Component hỗ trợ Phát, Tạm dừng và Tiếp tục trên cùng native audio element; Resume giữ vị trí hiện tại. Nguồn rỗng/thiếu bị disabled, lỗi phát có thông báo và retry thủ công, kết thúc cho phép phát lại.
- UI dùng Mantine/theme hiện có, có trạng thái live cho screen reader, keyboard focus và target điều khiển tối thiểu 44px. Đổi nguồn hoặc unmount sẽ pause, tháo source và dọn tải nguồn cũ.
- Có timeline **Tua âm thanh**, thời gian hiện tại/tổng thời lượng (`mm:ss`, từ một giờ dùng `hh:mm:ss`), **Dừng** về đầu, thanh **Âm lượng** gọn và bật/tắt WebVTT qua TextTrack. Giữ `preload="none"`: trước khi Phát hoặc chưa có metadata hợp lệ, hiện `00:00 / --:--` và khóa tua; không tải audio chỉ để lấy duration. Tua bằng click/kéo hoặc Arrow/Home/End, bước 1 giây; tua khi paused/đã kết thúc không tự phát, khi đang phát giữ playback. Server/browser phải hỗ trợ seek; UI đọc lại vị trí native, không giả lập tiến trình.
- Dừng giữ duration đã tải và xóa cue; tua khi paused đồng bộ cue mới. Header/trạng thái → timeline → nhóm Phát/Dừng và âm lượng → phụ đề, tự wrap trong panel hẹp; cue trống không tạo hộp rỗng. Hai slider có tên riêng, thời gian không phải live region; theme sáng/tối giữ chữ thời gian/trạng thái đủ tương phản cả trong panel tour/CMS.
- Transcript luôn đọc được khi playback/phụ đề lỗi. Không autoplay, không tải audio trên mỗi thẻ catalogue; chỉ một guide player phát trong cùng document. Đổi item/phòng/route/locale hoặc đóng panel dừng nguồn cũ; tháo riêng Canvas không cắt audio của panel còn mở. Chưa có playlist/spatial audio/headset captions.
- Browser fixture standalone tại `tests/fixtures/audio-player.html` tạo WAV/Range response trong test, không phải audio asset sản phẩm. Focused tests từ `front-end/`: `npm.cmd test -- audio-player.spec.ts audio-player-layout.spec.ts public-audio.spec.ts public-image-audio.spec.ts`; không cần backend. Live opt-in phía dưới kiểm cả tua native khi paused rồi Resume với API thật, chỉ đọc.
- Task/plan: [audio-player-01.md](../docs/tasks/audio-player-01.md), [audio-player-01-plan.md](../docs/plans/audio-player-01-plan.md).
- Seek/layout và evidence mới: [audio-player-seek-ui.md](../docs/tasks/audio-player-seek-ui.md), [audio-player-seek-ui-plan.md](../docs/plans/audio-player-seek-ui-plan.md).

Ví dụ dùng component trong một page đã có URL audio hợp lệ:

```tsx
import { AudioPlayer } from '@/shared/components/media/AudioPlayer';

<AudioPlayer src="/audio/exhibit-01.mp3" label="Bản thuyết minh hiện vật" />
```

Ví dụ trên minh họa component standalone. Luồng sản phẩm truyền `audio.vi.audio.url` và `audio.vi.subtitle.url` từ API public, không đặt asset thay thế trong `public/`. Fixture Playwright tạo WAV trong test và không phải asset sản phẩm.

Kế hoạch/task tích hợp: [public-image-audio-plan.md](../docs/plans/public-image-audio-plan.md), [public-image-audio.md](../docs/tasks/public-image-audio.md). `public-image-audio.spec.ts` kiểm ảnh, `public-audio.spec.ts` kiểm API fixture + native playback/captions/lifecycle; live opt-in: `MUSEUM_LIVE_TEST=1 PLAYWRIGHT_PREVIEW=1 npm test -- public-image-audio-live.spec.ts` (PowerShell đặt env như hướng dẫn ở trên). Live chỉ đọc, không upload/seed/publish. Xác nhận mới nhất ngày 23/10/2026: URL ảnh/MP3/VTT thật đều trả **HTTP 200**, live test **1/1 passed** (không skip), ảnh decode, playback và phụ đề hoạt động; người dùng đã kiểm thử và xác nhận OK. Chi tiết lịch sử kiểm chứng nằm ở task, không còn blocker media live ở lần xác nhận này.

## Tham quan Day 1–4

### Hotspots và mô hình không khả dụng

Hotspot 3D dùng cùng ID/selection với mesh, danh mục và panel. Chạm/click marker để đọc chi tiết; Tab tới các nút **Điểm tương tác** bên dưới canvas rồi Enter/Space để chọn bằng bàn phím. Marker có depth test nên bị che bởi vật thể; nút DOM vẫn truy cập được. Hover hiện tên/nhãn từ API; không có animation liên tục.

Tọa độ hotspot GLB được hiểu là **source-model local**, trước scale/pivot normalization; áp dụng góc XYZ của tác giả → offset → tỷ lệ chuẩn hóa → tỷ lệ và góc xoay trưng bày → chiều cao giá đỡ → vị trí hiển thị. Với GLB, S01 dùng 2,1× và đỉnh bệ 0,48 m, S02–S05 dùng 1,7× và 0,72 m. Legacy chưa cấu hình dùng 1,32× và 0,72 m. Các giá đỡ đã đo riêng được khai báo trong `helpers/galleryCollection.ts`. Hotspot của hình khối không có GLB dùng display-local mét/Y up. API hiện chưa có trường coordinate-space; đây là quy ước frontend cần dùng khi tác giả bổ sung tọa độ. Chưa có cấu hình thì dùng marker trên normalized bounds. Khi không có bounds hoặc tọa độ ngoài phòng, dùng vị trí an toàn; không suy đoán transform từ GLB hỏng. Metadata đổi qua **Làm mới** cập nhật marker/panel mà không tải lại GLB nếu descriptor không đổi.

Lỗi tải/parse/normalize chỉ thay model đó bằng biểu tượng 3D có nhãn **Mô hình 3D không khả dụng**. Pedestal, hotspot, chi tiết và camera focus vẫn hoạt động. Mesh lỗi sau parse được cách ly trước khi tính bounds; nếu không còn mesh hợp lệ thì fallback cả artifact. Không thể phục hồi mesh từ GLB mà parser không đọc được, và React boundary không bắt mọi lỗi driver/WebGL. Context loss dùng quy trình phục hồi có giới hạn ở phần WebXR bên dưới.

**Thử lại** chỉ tải asset lỗi; backend tạo signed URL private mới cho mỗi request, frontend không giữ signed URL hoặc gọi Storage trực tiếp. Mỗi lần mở 3D cho phép ba lần retry thủ công: lần đầu ngay, hai lần sau chờ 1/2 giây nếu lỗi tiếp diễn; không tự lặp request. Lỗi render/clone dùng boundary riêng và retry dựng lại instance từ asset đã tải, không tải lại các model khỏe. Chia sẻ asset checksum vẫn giữ instance/selection riêng; owner của phòng dispose tài nguyên dùng chung sau teardown.

Kiểm chứng: `npm.cmd run test:unit`, `npm.cmd test -- museum-hotspots.spec.ts museum-glb.spec.ts`. Khi backend được cấu hình sẵn và đang chạy, bật `MUSEUM_LIVE_TEST=1` rồi chạy `museum-glb-live.spec.ts museum-hotspots-live.spec.ts`. Live failure test chỉ chặn một request trong browser, không sửa/xóa file Storage. Kết quả thực tế và giới hạn ở [museum-tour-progress.md](../docs/museum-tour-progress.md).

- Mở `/tour.html`, chọn phòng rồi **Mở phòng 3D**. Scene chỉ tải sau thao tác này; **Thoát tham quan** tháo Canvas. `?room=<slug>` hỗ trợ mở trực tiếp một phòng; **Làm mới** cập nhật danh sách/chi tiết, **Thử lại** xử lý lỗi.
- Kéo chuột hoặc vuốt để nhìn, dùng WASD hoặc joystick để đi. Giữ E/Space để lên, Q để xuống hoặc dùng hai nút nâng hạ. Home trở về lối vào. Tab chuyển đến điều khiển DOM.
- Phòng dùng kiến trúc Rotunda chung. Gallery có tường inset, ceiling coffers, đá/plaster/bronze và bệ tròn/vuông theo hình khối. Số hiện vật, tên, mô tả, hình khối, màu và vị trí đến từ phòng đang chọn; không suy đoán hình dáng thật của hiện vật từ tên.
- Day 3: chọn hiện vật trực tiếp trong scene hoặc bằng **Xem chi tiết** trong catalogue (Enter/Space). Nhãn/hover/selection liên kết cùng ID với panel không modal; tên, mô tả, transcript và điểm chú ý là text backend đã xuất bản. Escape/Đóng trở về trigger và đưa focus vào vùng nhìn thấy. Nội dung DOM vẫn dùng được khi chưa mở 3D hoặc renderer lỗi.
- Camera tìm góc nhìn và đường đi tránh vật cản khi chọn hiện vật. Dùng **Tập trung hiện vật** hoặc F để xem lại. Điều khiển thủ công hủy chuyển động đang chạy. Reduced motion chuyển tức thời. Hiện vật ngoài miền tọa độ vẫn đọc được trong DOM.
- Thanh công cụ trái mở bộ chọn phòng, tìm kiếm, tour, danh mục và điểm tương tác. Thanh phải có Home, tập trung, chụp ảnh và thêm điều khiển. Dock cuộn theo lựa chọn, hỗ trợ phím trái/phải và Home/End. Sơ đồ hiển thị hướng nhìn và vị trí khách.
- Các chi tiết lặp lại dùng instancing. Biển tên dùng CanvasTexture 512 × 128, vẽ lại trên cùng texture khi đổi lựa chọn và dispose khi unmount. Đèn và vật liệu theo chủ đề. Các phòng chưa có chủ đề dùng AURA trung tính.
- Scene lỗi hoặc mất context vẫn giữ catalogue DOM. Sau lỗi tải chunk, tải lại trang nếu muốn thử tải module lại.
- `GET /api/rooms` là array không phân trang; `GET /api/rooms/:slug` trả chi tiết kèm `exhibits`. `museum.service.ts` dùng Axios client chung và Zod kiểm tra envelope/payload/identity; `useMuseumRooms` dùng React Query + AbortSignal. Chỉ tải phòng đang chọn, cache theo ID/slug; không preload phòng/asset khác hoặc thay lỗi API bằng mẫu.
- Vị trí backend giữ nguyên; thiếu toàn bộ tọa độ dùng layout xác định theo displayOrder + ID. Hiện vật nằm ngoài shell giữ thông tin trong DOM, có thông báo riêng và không dựng geometry ngoài phòng. Tọa độ sai/thiếu một phần bị từ chối.
- Media public có thể là descriptor hoặc null theo nội dung đã xuất bản. URL ảnh/audio/VTT do NestJS trả, model giữ tuyến API GLB hiện có. Phòng/danh sách rỗng, lỗi, phòng không hợp lệ và chuyển phòng đều có trạng thái riêng; nội dung phòng cũ không xuất hiện sau lỗi/chuyển chọn.

Tiến độ, lịch sử commit và giới hạn: [museum-tour-progress.md](../docs/museum-tour-progress.md).

## WebXR immersive VR và phục hồi 3D

Trên HTTPS hoặc localhost tin cậy, **Enter VR** xuất hiện khi API thực tế xác nhận hỗ trợ `immersive-vr`. Chỉ thao tác bấm nút mới yêu cầu phiên. Three.js 0.170 WebXRManager cùng cầu nối XR sẵn có của R3F 8 dùng lại Canvas/scene/GLB; không thêm dependency hay render loop. Thiết bị không hỗ trợ hoặc từ chối VR vẫn dùng 3D web. Thoát VR qua hệ thống, nút DOM hoặc nút **Exit VR** trong headset sẽ khôi phục điều khiển web và giữ lựa chọn.

Controller dùng ray/reticle để chọn hotspot và đọc panel trong không gian VR. Ngắm sàn trống rồi chọn để teleport tối đa 8 m trên đoạn đường an toàn; cần điều khiển bên phải xoay từng bước 30° với các profile đã xác minh. Thiếu gamepad/profile vẫn chọn và teleport bằng native select. Không có controller thì nhìn giữ 1,5 giây để chọn/thoát, không tự teleport. Desktop WASD/chuột và mobile joystick/vuốt tạm dừng trong phiên XR.

Mất WebGL context giữ Canvas, dừng tương tác và chờ tối đa 8 giây; chỉ trở về 3D sau khi đã render frame mới. Cho phép hai lần phục hồi, sau đó dùng catalogue/chi tiết 2D; hai lượt **Thử lại 3D** thủ công trong mỗi lần tham quan tránh vòng lặp. Phòng, hiện vật đang chọn và cache API được giữ. Ảnh đã xuất bản hiển thị trong catalogue/panel, ảnh lỗi có hình thay thế. Không tự vào lại VR sau phục hồi.

Kiến trúc, controller mapping, workaround khởi tạo Three r170, lệnh kiểm thử, commit và giới hạn: [tour-webxr.md](../docs/tasks/tour-webxr.md). Kiểm thử browser dùng Edge/SwiftShader và API XR mô phỏng với native Three/R3F; chưa kiểm chứng headset thật, comfort hoặc frame rate VR trên thiết bị.

## Cấu trúc

- `src/`: application source theo layered hybrid architecture.
- `public/`: static file cần URL cố định.
- `docs/`: tài liệu frontend, bao gồm coding convention.
- `tests/`: dành cho test ngoài source khi test strategy được chốt; không tạo placeholder.
- `tools/`: script/tooling nội bộ khi có nhu cầu thật; không tạo placeholder.

Xem [coding-conventions.md](../docs/architecture/fe/coding-conventions.md) để biết quy tắc đặt tên.

## Phạm vi kiến trúc đã chốt

- Frontend chỉ gọi NestJS API; không kết nối Supabase/PostgreSQL/Storage trực tiếp.
- API response phải được Zod kiểm tra trước khi dùng.
- Nội dung hiện vật đến từ CMS qua API.
- DOM accessible/fallback là phần bắt buộc song song với scene 3D và WebXR.
- Không tuyên bố tính năng hoặc kết quả kiểm thử đã hoàn thành nếu code/bằng chứng chưa tồn tại.

### Kiểm chứng Day 4 và profiling

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run test:unit
$env:CI = '1'
$env:PLAYWRIGHT_PREVIEW = '1'
npm.cmd test -- --output=tmp/day4-final --reporter=line
# Backend localhost:3001 đang chạy; chỉ đọc nội dung đã xuất bản, không seed.
$env:MUSEUM_LIVE_TEST = '1'
npm.cmd test -- museum-live.spec.ts --output=tmp/day4-live-final --reporter=line
Remove-Item Env:MUSEUM_LIVE_TEST
Remove-Item Env:PLAYWRIGHT_PREVIEW
Remove-Item Env:CI
```

Live preview dùng localhost:5173 để khớp CORS backend. Chạy suite production và live tuần tự; không reuse server cũ. Dev server phải transform module nên có thể chậm trên máy local; production tests là gate cho build. Ảnh và profile JSON nằm trong output `tmp/` đã chọn (ignored, chỉ có trên máy chạy tests). Chứng cứ là Edge/SwiftShader và touch emulation, không phải GPU/điện thoại/VR thật.

Để đo riêng, giữ `CI=1`, `PLAYWRIGHT_PREVIEW=1` và chạy `npm.cmd test -- museum-performance.spec.ts museum-resource-budget.spec.ts museum-startup.spec.ts --output=tmp/day4-profile --reporter=line`. Bỏ `PLAYWRIGHT_PREVIEW` để chạy `museum-performance.spec.ts` trong dev/React StrictMode. Probe chỉ nằm trong test, thu draw calls, geometry/texture/material/object counts, idle frames, FPS quan sát và CDP heap; không đo RAM GPU vật lý.

Day 4 xác nhận 84 production tests pass (4 live tests skip), 13 unit tests, 2 live museum tests và 2 focused StrictMode tests pass. Main bundle giảm 1378.74 → 826.97 kB; draw calls cùng góc nhìn giảm 77 → 39. Heap còn tăng qua các chu kỳ nên chưa có bằng chứng tuyệt đối về leak RAM. Chart engine chỉ tải khi dashboard render chart; public room cache không bị xóa khi anonymous refresh thất bại. Thay đổi cache phiên cần người review trước merge. Không thêm GLB/audio/WebXR; xem báo cáo tiến độ để biết số đo, ledger và giới hạn đầy đủ.
