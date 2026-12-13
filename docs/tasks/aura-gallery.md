# AURA Museum · Không gian trưng bày 3D

Ngày 13/12/2026 · Nhánh `feat/fe-luxury-museum-gallery` · Mốc đối chiếu `origin/dev` tại `347c726a4674b56492c8daf5625ae363f6309790`.

[![Sảnh nghệ thuật sau thay đổi](aura-gallery/lotus-entrance.jpg)](aura-gallery/lotus-entrance.jpg)

## Kiểm kê phòng công khai

Đọc `GET http://localhost:3001/api/rooms` và `GET /api/rooms/{slug}` trên NestJS cục bộ. Dữ liệu phản ánh môi trường này tại thời điểm chụp. Mỗi phòng giữ nguyên thứ tự và tọa độ đã xuất bản. Không ghi lại dữ liệu, không chạy seed hay migration.

| Tên | ID | Slug | Hiện vật | Bố cục | GLB | Chủ đề và chi tiết chính |
|---|---|---|---:|---|---:|---|
| Phòng Lịch Sử Quân Sự Việt Nam | `a690b931-cf51-461c-a928-475f981f8c80` | `phong-lich-su-quan-su-viet-nam` | 5 | legacy | 0 | Cột rộng màu ô liu, mặt đồng tỏa tia và trần gỗ |
| Phòng Lịch Sử Phòng Không Không Quân | `e8a0dc64-4062-429c-b37e-7c486bf096bc` | `phong-lich-su-phong-khong-khong-quan` | 0 | slotted | 0 | Sườn kim loại, vách xanh xám vát góc, họa tiết cánh |
| Phòng Công nghệ tiên tiến – Chinh phục không gian | `10420297-46a5-4956-9ef0-4fab5047cbee` | `phong-cong-nghe-tien-tien` | 7 | legacy | 7 | Trần phân đoạn, vành xanh băng, hốc quỹ đạo trên nền navy |
| Phòng Lịch sử Việt Nam qua các thời kỳ | `febb0059-f510-42f1-b7de-56d6c8aba6d2` | `phong-lich-su-viet-nam` | 12 | legacy | 5 | Đầu cột gỗ phân tầng, đất nung, đá ấm và diềm hình học |
| Phòng Nghệ thuật Việt Nam | `9e118382-9815-4f84-b649-dd73c859e735` | `phong-nghe-thuat-viet-nam` | 8 | legacy | 8 | Đá ngà, vòm cao, sen trên nền ngọc, viền đồng |
| Bộ sưu tập mô hình 3D | `74b719c0-4828-49d1-bb7b-000000000000` | `bo-suu-tap-glb` | 5 | legacy | 5 | AURA trung tính, vòm, gỗ óc chó và vòng đồng |

Tổng cộng 37 hiện vật gồm 25 GLB và 12 khối minh họa theo dữ liệu. Ba phòng vượt năm hiện vật. Cả hai phòng có đúng năm hiện vật đều dùng tọa độ tự do. Phòng hàng không hiện có năm bục trống. Không có phòng công khai nào lấp đủ năm vị trí V1 trong lần đọc này.

## Tọa độ, chất liệu và tương tác

- Miền CMS/API giữ 14 × 16 × 5 m. Phòng hiển thị 24 × 26 × 8 m có diện tích 624 m² so với 224 m². Camera Home từ (0, 2.18, 10.4) nhìn về (0, 2.02, −1), cao độ đi bộ 1,7 m. Giữ FOV dọc 60° trên desktop, giới hạn dọc 82° ở chế độ chân dung và giữ phép chiếu XR.
- `presentGallery` khớp tọa độ V1 trước khi chiếu. Sai số tối đa 5 cm trên từng trục. Giá trị trùng, tọa độ tự do hoặc số lượng trên năm giữ nguyên bố cục legacy. `displayOrder` điều khiển trình tự tham quan. Các mục ngoài phạm vi vẫn đọc được trong DOM.
- Tâm bục hiển thị, bán kính và mốc Y dùng chung cho bố trí, vật cản, đèn, định vị, tìm đường và XR. Khoảng hở mép tròn ngắn nhất giữa hai bục V1 xấp xỉ 2,78 m. Vật cản điều hướng bao cả góc hộp và cộng bán kính người 0,25 m. Bục trống vẫn chắn đường.
- Giữ giới hạn chuẩn hóa 1,8 × 2,2 × 1,8 m và kiểm tra tệp. Nhóm cha áp dụng tỷ lệ đồng nhất sau chuẩn hóa. GLB legacy tăng 32% với mốc Y 0,72 m. Khối minh họa giữ mốc Y 1,14 m. Các tỷ lệ là kích thước trưng bày. Tọa độ hotspot GLB vẫn thuộc mô hình nguồn, dùng cùng offset, scale, đỉnh bục và vị trí nhóm với model, fallback, LOD và camera.
- Một hệ Rotunda dùng chung. `galleryTheme.ts` chọn theo slug và dùng AURA cho phòng mới. Vật liệu PBR dùng lại texture trong `front-end/public/textures/gallery`. Hoa văn, giếng trời và biển phòng vẽ bằng Canvas 2D. Cột, nan, phào và đèn hắt lặp lại dùng instancing. Đèn key duy nhất đổ bóng ở balanced, tối đa năm đèn rọi và hai đèn hắt. Phòng đông hoặc tier low dùng ba đèn rọi rộng. Không thêm ảnh ngoài, hiệu ứng hậu kỳ, thư viện hay dịch vụ.
- Vẫn chỉ một bộ chọn phòng trong chế độ toàn màn hình theo PR #306. Thanh trái mở tìm kiếm, tour, danh mục và điểm tương tác. Các thao tác Home, tập trung, chụp và điều khiển bổ sung nằm bên phải. Chất lượng tiếp tục tự điều chỉnh. Dock cuộn đến lựa chọn, giữ đủ các mục legacy hợp lệ. Minimap lấy vị trí và hướng sau cập nhật camera trong vòng render theo nhu cầu.

| Bục | XYZ lưu | XYZ hiển thị | Bán kính | Scale GLB | Mốc Y GLB |
|---|---|---|---:|---:|---:|
| S01 | [0, 0, −2] | [0, 0, −1] | 2,12 m | 1,60 | 0,48 m |
| S02 | [−4.3, 0, −4.2] | [−5.35, 0, −6.4] | 1,55 m | 1,40 | 0,72 m |
| S03 | [4.3, 0, −4.2] | [5.35, 0, −6.4] | 1,55 m | 1,40 | 0,72 m |
| S04 | [−4.3, 0, 2.1] | [−5.95, 0, 1.5] | 1,55 m | 1,40 | 0,72 m |
| S05 | [4.3, 0, 2.1] | [5.95, 0, 1.5] | 1,55 m | 1,40 | 0,72 m |

## Bằng chứng từ ứng dụng

Ảnh chụp trực tiếp bằng Playwright trên Edge với SwiftShader ở 1440 × 810, balanced và reduced motion. Hai cột đầu dùng góc Home của từng phiên bản. Trên bản mới, các góc giữa, bên và trần đặt camera quan sát trực tiếp lên cảnh đang chạy, dùng cùng góc giữa các phòng. Hai ảnh cận dùng lựa chọn trên dock và đóng chi tiết. Đây là hai hiện vật tiêu biểu của phòng legacy. Hàng không dùng góc cận hai bục trống. Phòng quân sự hiển thị khối minh họa. Các góc camera đo trực tiếp không phát sự kiện đi bộ cho minimap.

| Phòng | Lối vào cũ | Lối vào mới | Toàn cảnh | Chính | Phụ | Kiến trúc | Giếng trời |
|---|---|---|---|---|---|---|---|
| Quân sự | [Trước](aura-gallery/relief-before.jpg) | [Sau](aura-gallery/relief-entrance.jpg) | [Giữa](aura-gallery/relief-overview.jpg) | [Cận 1](aura-gallery/relief-hero.jpg) | [Cận 2](aura-gallery/relief-secondary.jpg) | [Bên](aura-gallery/relief-side.jpg) | [Trần](aura-gallery/relief-ceiling.jpg) |
| Hàng không | [Trước](aura-gallery/wing-before.jpg) | [Sau](aura-gallery/wing-entrance.jpg) | [Giữa](aura-gallery/wing-overview.jpg) | [Cận 1](aura-gallery/wing-hero.jpg) | [Cận 2](aura-gallery/wing-secondary.jpg) | [Bên](aura-gallery/wing-side.jpg) | [Trần](aura-gallery/wing-ceiling.jpg) |
| Không gian | [Trước](aura-gallery/orbit-before.jpg) | [Sau](aura-gallery/orbit-entrance.jpg) | [Giữa](aura-gallery/orbit-overview.jpg) | [Cận 1](aura-gallery/orbit-hero.jpg) | [Cận 2](aura-gallery/orbit-secondary.jpg) | [Bên](aura-gallery/orbit-side.jpg) | [Trần](aura-gallery/orbit-ceiling.jpg) |
| Lịch sử | [Trước](aura-gallery/imperial-before.jpg) | [Sau](aura-gallery/imperial-entrance.jpg) | [Giữa](aura-gallery/imperial-overview.jpg) | [Cận 1](aura-gallery/imperial-hero.jpg) | [Cận 2](aura-gallery/imperial-secondary.jpg) | [Bên](aura-gallery/imperial-side.jpg) | [Trần](aura-gallery/imperial-ceiling.jpg) |
| Nghệ thuật | [Trước](aura-gallery/lotus-before.jpg) | [Sau](aura-gallery/lotus-entrance.jpg) | [Giữa](aura-gallery/lotus-overview.jpg) | [Cận 1](aura-gallery/lotus-hero.jpg) | [Cận 2](aura-gallery/lotus-secondary.jpg) | [Bên](aura-gallery/lotus-side.jpg) | [Trần](aura-gallery/lotus-ceiling.jpg) |
| Sưu tập | [Trước](aura-gallery/aura-before.jpg) | [Sau](aura-gallery/aura-entrance.jpg) | [Giữa](aura-gallery/aura-overview.jpg) | [Cận 1](aura-gallery/aura-hero.jpg) | [Cận 2](aura-gallery/aura-secondary.jpg) | [Bên](aura-gallery/aura-side.jpg) | [Trần](aura-gallery/aura-ceiling.jpg) |

- Đối chiếu [dock năm hiện vật và minimap](aura-gallery/aura-entrance.jpg), [danh mục](aura-gallery/catalogue.jpg), [tìm kiếm](aura-gallery/search.jpg), [tour có hướng dẫn](aura-gallery/guide.jpg) và [tiến độ tải](aura-gallery/loading.jpg).
- Các viewport gồm [820 × 1024](aura-gallery/tablet.jpg), [390 × 844](aura-gallery/mobile.jpg), [320 × 568](aura-gallery/small.jpg) và [844 × 390](aura-gallery/landscape.jpg). Đây là trình duyệt đổi kích thước. Playwright kiểm tra thao tác chạm riêng.
- Hai ảnh sử dụng dữ liệu kiểm thử có kiểm soát gồm [năm GLB thử nghiệm trên S01–S05](aura-gallery/slots-parsed.png) và [một GLB trả lỗi 404](aura-gallery/model-failure.png). Hai ảnh này kiểm chứng bố trí và lỗi tải, không đại diện cho nội dung công khai.

## Hiệu năng

[Dữ liệu đo](aura-gallery/measurements.json) lấy từ `renderer.info`, observer WeakRef trong `tests/fixtures/museumProbe.ts` và sự kiện CDP `Network.loadingFinished`. Mỗi dòng là một lần mở trang mới với cùng trình duyệt, cùng cấu hình, cùng API. Tính từ thao tác mở phòng tới khi texture và số GLB sẵn sàng, hoặc tới khi texture sẵn sàng với phòng không có GLB. Byte là tổng encodedDataLength từ khi mở đến lúc ghi ảnh, gồm cả các tài nguyên được tải lười. Mỗi ô ghi trước → sau.

| Phòng | Lệnh vẽ | Tam giác | Texture | Geometry | Tải (ms) | Truyền (byte) |
|---|---:|---:|---:|---:|---:|---:|
| Quân sự | 78 → 65 | 15413 → 19474 | 19 → 18 | 73 → 59 | 3275 → 4098 | 3641158 → 3609443 |
| Hàng không | 63 → 53 | 8005 → 11952 | 15 → 13 | 62 → 51 | 1927 → 3371 | 3641158 → 3609443 |
| Không gian | 4164 → 4141 | 2232134 → 2239508 | 96 → 95 | 2090 → 2070 | 17723 → 18199 | 24190545 → 24223308 |
| Lịch sử | 151 → 332 | 370170 → 741942 | 32 → 33 | 339 → 319 | 8354 → 68244 | 10200642 → 10509575 |
| Nghệ thuật | 281 → 266 | 231701 → 238136 | 33 → 32 | 278 → 257 | 9100 → 12007 | 11873389 → 11918172 |
| Sưu tập | 108 → 91 | 834800 → 840367 | 33 → 32 | 103 → 85 | 31355 → 25111 | 93406841 → 93547287 |

- Trên cảnh lịch sử mới đã tải đủ, đổi riêng camera về (0, 2.6, 5.8) nhìn (0, 1.35, 0) cho 135 lệnh vẽ. Góc vào mới cho 332. Đếm các mesh GLB qua `onBeforeRender` cho thấy một hiện vật từ 1 lên 192 lượt vẽ. Khung rộng đưa thêm phần hình học vào vùng nhìn. Không cắt hiện vật hoặc hạ ngân sách kiểm thử. Phòng không gian vẫn tốn 4.141 lệnh vẽ, hơn 2,23 triệu tam giác. Các phòng này cần thử trên GPU thật.
- Độ trễ tải biến động. Phòng lịch sử mất 68.244 ms trong lượt chụp và 13.057 ms khi đo lại. Phòng nghệ thuật có một lượt dừng ở 7/8 sau 90 giây. Ảnh và bảng lấy lượt tải đủ 8/8. Không quy toàn bộ biến động cho renderer.
- Chuyển liên tiếp Quân sự → Hàng không → Quân sự → Hàng không → Quân sự. Sau mỗi lần ổn định, vẽ cùng camera 13 lần, đọc một điểm ảnh để đồng bộ GPU và bỏ lần đầu. Trung vị của 36 mẫu quân sự là 912,2 → 447,7 ms, của 24 mẫu hàng không là 779,7 → 448,9 ms. Tải CPU khác nhau giữa các lượt. Các số này bao gồm chi phí đồng bộ trên trình dựng phần mềm, không dùng để suy ra FPS thiết bị.
- Mỗi mốc giữ một renderer hoạt động. Sau thay đổi, các lượt trở lại phòng quân sự giữ 59 geometry và 18 texture, hàng không giữ 51 và 13. Không thấy tăng qua các lượt lặp. Các ngân sách fixture hiện hành vẫn được kiểm tra độc lập với tải GLB công khai.

## Kiểm chứng ngày 13/12/2026

Các lệnh chạy trong `front-end/` trên Windows. Tên thư mục trong bảng khớp tham số `--output` bên dưới. Các lượt có ca trùng nhau nên không cộng dồn thành tổng số ca độc lập.

| Lượt | Kết quả và cách đối chiếu |
|---|---|
| `typecheck`, `lint`, `test:unit`, `build` | Đạt. Vitest chạy 462 ca trong 72 file. Vite cảnh báo chunk `parseSelfContainedGlb` khoảng 880 kB sau minify. Giữ nguyên ngưỡng cảnh báo. |
| `baseline-tests` trên mốc gốc | 55/58. Ba kỳ vọng cũ liên quan đến tiêu đề trang chủ, revision và danh mục khi mở từ liên kết. Đã cập nhật các kiểm tra tương ứng, giữ kiểm tra định danh và trạng thái chọn. |
| `scene-tests` | 62/71 ở bước dựng cảnh. Đạt cả 11 ca cho phòng trống, 1/2/5 hiện vật, gỡ khỏi bục, legacy, va chạm, ánh sáng, tài nguyên và biên kiến trúc. Các ca trượt liên quan đến chạm, camera, đổi phòng và thời điểm Canvas sẵn sàng đã chạy lại. |
| `hud-tests` | Dừng giữa chừng sau 28 ca đạt, gồm 18 ca tìm kiếm. Bốn ca lỗi tải hoặc dựng model được kiểm tra lại trong `verify` sau khi chừa chỗ cho nút thử lại và chờ Canvas sẵn sàng. |
| `qa-final` và `verify` | 28/33 rồi 11/13 ở lượt tập trung. Đã kiểm tra chọn và xoay bằng chuột, chạm, joystick, bàn phím, giảm chuyển động, thứ tự tour, liên kết sâu, xuất PNG, khôi phục WebGL, lỗi 401/403/404 và lỗi clone. Cố định riêng Date để kiểm tra cache trong 30 giây rồi xác minh có tải lại sau 31 giây. Hai ca còn lại về chặn camera và XR đã chạy lại. |
| `qa-compat` | 32/35. Đạt chọn bục CMS, thẻ phòng, font, ngôn ngữ vi/en/fr/zh/ko/ja và nội dung dịch CMS. Hai ca mất context chưa kịp mở Canvas. Một ca hủy truy vấn dùng cùng tiêu đề lỗi thời trên nhánh gốc. Cả ba được kiểm tra lại trong `retake`. |
| `xrnext` và `retake` | Xác nhận giới hạn camera ở Z ≈ 1,47 và 12,55 m bằng tọa độ lẫn ảnh. Ba ca XR gặp máy chủ preview đã dừng, một ca nhắm biển tên phía sau bị bục trước che. Chạy riêng `retake` đạt 8/8, gồm chọn biển phía trước và điểm tương tác phía sau, xoay, dịch chuyển, ngắt và kết nối lại theo cả hai thứ tự, khôi phục camera, hủy truy vấn và fallback 2D. |
| `delivery` | 12/12 trên bản build cuối. Gồm năm GLB ở V1, minimap và Home, thử lại sau 404, bốn kích thước HUD, dock quá năm mục, ngân sách tĩnh, chuyển phòng nhiều lần, biên camera và phiên XR mô phỏng. |
| `qa-live` và `live-check` | 4/5 rồi 1/1. Một lượt tải dừng ở 4/5 sau 120 giây. Lượt tiếp theo đã tải đủ nhưng đọc khi camera đang chuyển động. Đợi trạng thái `inspect` thay cho 800 ms cố định, giữ nguyên ngưỡng tâm và biên khung. Đã chọn cả 5 GLB thật bằng chuột và kiểm tra chạm ở chế độ dọc, kiểm tra tải lại riêng một model sau lỗi 502 mô phỏng, đóng/mở lại phòng và giải phóng renderer. |

<details>
<summary>Lệnh kiểm tra và bộ lọc Playwright</summary>

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run build

# Lượt đầu dùng bản gốc. Những lượt sau chạy theo từng bước triển khai.
$env:PLAYWRIGHT_PREVIEW='1'
npm.cmd test -- museum-navigation.spec.ts museum-tour.spec.ts museum-audit.spec.ts room-mapping.spec.ts tour-2d-fallback.spec.ts tour-exhibit-deep-link.spec.ts museum-immersive-ui.spec.ts --reporter=list --output=tmp/baseline-tests
npm.cmd test -- museum-gallery-slots.spec.ts museum-camera.spec.ts museum-gallery.spec.ts museum-hotspots.spec.ts museum-resource-budget.spec.ts room-mapping.spec.ts tour-exhibit-deep-link.spec.ts museum-tour.spec.ts --output=tmp/scene-tests --reporter=list
npm.cmd test -- museum-immersive-ui.spec.ts museum-exhibit-search.spec.ts museum-xr.spec.ts museum-resource-budget.spec.ts museum-hotspots.spec.ts museum-tour.spec.ts tour-exhibit-deep-link.spec.ts --output=tmp/hud-tests --reporter=list
npm.cmd test -- museum-immersive-ui.spec.ts museum-gallery-slots.spec.ts museum-resource-budget.spec.ts museum-hotspots.spec.ts museum-xr.spec.ts museum-tour.spec.ts tour-exhibit-deep-link.spec.ts museum-navigation.spec.ts guided-tour-camera.spec.ts museum-gallery.spec.ts museum-fullscreen.spec.ts -g 'immersive controls|neutral room minimap|five parsed GLBs rest|legacy dock|static gallery|repeated room switches|touch selects|a model clone|one 404|simulated native XR|decorative floor|opening 3D from a deep link|opening and stopping|gallery resizes|zoom stops|reduced motion stops|unrecovered context|mouse navigation|arrival selects in CMS|CMS order wins|empty room disables|analog joystick|delayed GLB|photo exports|report modal owns|actual context restores|against the central|focused keyboard|overlay|contact shadow|reduced-motion focus' --output=tmp/qa-final --reporter=list
npm.cmd test -- museum-resource-budget.spec.ts museum-tour.spec.ts tour-exhibit-deep-link.spec.ts museum-xr.spec.ts museum-hotspots.spec.ts museum-gallery-slots.spec.ts -g 'repeated room switches|opening and stopping|zoom stops|simulated native XR|opening 3D from a deep link|one 401|one 403|one 404|a model clone|five parsed GLBs rest|static gallery stays|template rooms use|a room without exhibits' --output=tmp/verify --reporter=list
npm.cmd test -- cms-gallery-slot-picker.spec.ts museum-switching.spec.ts tour-room-picker.spec.ts museum-font.spec.ts guided-tour-locale.spec.ts tour-2d-fallback.spec.ts --reporter=list --output=tmp/qa-compat
npm.cmd test -- museum-tour.spec.ts museum-xr.spec.ts museum-xr-disconnect.spec.ts -g 'zoom stops|simulated native XR|decorative floor|mid-session headset disconnect|visible-blurred' --output=tmp/xrnext --reporter=list
npm.cmd test -- museum-xr.spec.ts museum-xr-disconnect.spec.ts museum-switching.spec.ts tour-2d-fallback.spec.ts -g 'leaving the page|F03.*context failure|simulated native XR|decorative floor|mid-session headset disconnect|F13 blurred' --output=tmp/retake --reporter=list
npm.cmd test -- museum-gallery-slots.spec.ts museum-immersive-ui.spec.ts museum-xr.spec.ts museum-resource-budget.spec.ts museum-tour.spec.ts museum-hotspots.spec.ts -g 'five parsed GLBs rest|neutral room minimap|legacy dock|simulated native XR|static gallery stays|repeated room switches|zoom stops|one 404|immersive controls remain reachable' --output=tmp/delivery --reporter=list

# Dùng Vite ở localhost:5173 và API ở localhost:3001.
$env:PLAYWRIGHT_PREVIEW='0'
$env:MUSEUM_LIVE_TEST='1'
npm.cmd test -- museum-live.spec.ts museum-glb-live.spec.ts museum-hotspots-live.spec.ts --reporter=list --output=tmp/qa-live
npm.cmd test -- museum-glb-live.spec.ts -g 'five actual private' --reporter=list --trace=off --output=tmp/live-check
```

</details>

## Giới hạn và nội dung cần duyệt

- So với ảnh ý tưởng, bản web dùng giếng trời, nhịp cột và hốc tường theo từng phòng, đèn hắt tĩnh và vật liệu có sẵn. Phản xạ và hoa văn được giản lược để giữ ngân sách dựng cảnh. Cần duyệt thẩm mỹ qua các góc thật ở trên.
- Không có GLB công khai để duyệt hiện vật quân sự hoặc hàng không. Bố cục đủ năm GLB ở đúng vị trí V1 mới được xác minh bằng dữ liệu kiểm thử. Khi nhìn chéo hoặc từ cửa, một số hiện vật và bảng tên legacy có thể che nhau. Danh mục và dock vẫn cho phép chọn từng mục.
- Bảng XR đặt chếch trái 45° để giữ trục nhìn và tia chọn đi thẳng. Tia chọn bao phủ phòng, dịch chuyển vẫn giới hạn 8 m trên đoạn đường trống. Cần xác nhận độ thoải mái, đọc chữ và thao tác bằng kính thật.
- Chưa kiểm chứng mục tiêu 60 FPS trên desktop hay 30 FPS trên điện thoại thật, trình đọc màn hình hoặc mọi tổ hợp thiết bị và ngôn ngữ. Chưa đánh giá trên môi trường production. Không thay đổi backend, ứng dụng native, CMS, xác thực, hợp đồng API hay database.
- Dừng ở PR nháp vào `dev` để người phụ trách duyệt hình ảnh, hiệu năng và tương tác trên thiết bị. Chưa merge.
