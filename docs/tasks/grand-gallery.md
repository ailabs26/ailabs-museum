# AURA Phase 2 · Sáu phòng trưng bày

**Nhánh** `feat/fe-grand-museum-curatorial-redesign` · **Mốc gốc** `a8952b5ac1bb0bc7c80944bdebe1622f9746e5da` trên `origin/dev`.

[Kiểm kê](grand-gallery/inventory.json) · [Ma trận 37 hiện vật](grand-gallery/matrix.md) · [Tọa độ và hộp bao](grand-gallery/presentation.json) · [89 ảnh kiểm tra](grand-gallery/views.md) · [Nguồn ảnh](grand-gallery/media.json) · [Số đo trước](grand-gallery/before.json) · [Số đo sau](grand-gallery/after.json)

## Phạm vi đã xác nhận

Ngày 14/12/2026, NestJS cục bộ ở chế độ chỉ đọc trả về 6 phòng, 37 hiện vật công bố và 25 GLB. Kiểm tra phản hồi danh sách và chi tiết bằng schema của ứng dụng. Tải GLB bằng đường dẫn công khai có version của API và kiểm tra hình học qua renderer. Đây là ảnh chụp dữ liệu của môi trường này. Chưa xác nhận dữ liệu production. Không đổi database, trình biên tập, API, quy tắc xuất bản hoặc ứng dụng native.

| Phòng | Hiện vật | GLB | Điểm nhấn | Home trước và sau |
|---|---:|---:|---|---|
| Quân sự | 5 | 0 | Mẫu la bàn | [Trước](grand-gallery/0-before.jpg) · [Sau](grand-gallery/0-entrance.jpg) |
| Phòng không – Không quân | 0 | 0 | Kết cấu mái, năm bục trống | [Trước](grand-gallery/1-before.jpg) · [Sau](grand-gallery/1-entrance.jpg) |
| Bộ sưu tập 3D | 5 | 5 | Trống đồng Đông Sơn | [Trước](grand-gallery/2-before.jpg) · [Sau](grand-gallery/2-entrance.jpg) |
| Không gian | 7 | 7 | ISS và James Webb | [Trước](grand-gallery/3-before.jpg) · [Sau](grand-gallery/3-entrance.jpg) |
| Lịch sử Việt Nam | 12 | 5 | Trống đồng Đông Sơn / Cẩm Giang | [Trước](grand-gallery/4-before.jpg) · [Sau](grand-gallery/4-entrance.jpg) |
| Nghệ thuật | 8 | 8 | Liên Hoa Đài | [Trước](grand-gallery/5-before.jpg) · [Sau](grand-gallery/5-entrance.jpg) |

Chỉ hai phòng đúng mục tiêu năm hiện vật. Phòng hàng không là V1, năm phòng có nội dung đều là legacy. Giữ toàn bộ danh mục, thứ tự tour và đường dẫn 2D. Không có hotspot do tác giả đặt. Các GLB đều có góc XYZ công bố bằng 0. Bảng kiểm kê giữ nguyên nội dung mô tả của API làm căn cứ chủ đề, không xác nhận độc lập niên đại hoặc tính nguyên gốc của các bản số hóa. Mọi kích thước bên dưới là mét trong không gian trưng bày.

## Thiết kế và lộ trình

Sàn tăng từ 24 × 26 lên 35 × 36 m, tức 624 lên 1.260 m² (2,019×). Trần cao 12 m. Home ở (0, 1,70, 14,40), nhìn về (0, 3,55, −1). Góc nhìn dọc của camera là 60° trên màn hình rộng, tối đa 82° ở màn hình dọc. WebXR tiếp tục sử dụng projection của thiết bị. Các tuyến dưới đây là gợi ý đi tự do. Tour vẫn theo `displayOrder`. [Bảng bố cục](grand-gallery/matrix.md) ghi rõ ý đồ, số đo và điểm quan sát cho từng hiện vật.

- **Quân sự.** Nền gỗ sẫm, đá xanh ô liu, cột lớn và hoa văn đồng hướng tâm. Đi giữa hai nhóm hành trang và liên lạc tới vòng la bàn, sau đó rẽ sang hai cánh. Năm khối minh họa nhỏ giữ kích thước cũ. Bố cục tạo một điểm nhìn giữa trục cửa và biển phòng. Dùng tranh núi và đồ họa la bàn do ứng dụng vẽ vì không có bộ ảnh lưu trữ đã xác minh cho nhóm mẫu này.
- **Hàng không.** Giàn chéo, nan thép, ánh sáng xanh xám và nét cánh cách điệu đưa mắt lên mái. Trục vào thông tới bục giữa, bốn bục còn lại so le hai bên. Tâm X,Z của S01–S05 lần lượt là (0, −1.6), (−7.8, −9.4), (8.4, −7.2), (−9.1, 2.5), (7.6, 4.4). Không có máy bay công bố để treo hoặc chụp cận. Không dùng hình giả làm tư liệu.
- **Bộ sưu tập 3D.** Hai tượng Chăm Pa quay vào trong tạo khung nhìn cho trống, bình và cọc tạo hai điểm dừng xa hơn. Có thể đi vòng quanh trống, rồi về theo cánh đối diện. Vách màu đá và tranh phong cảnh trung tính để hình khối và bề mặt GLB nổi bật. Tên và phân loại dựa trên hồ sơ mô hình, không suy diễn nguồn gốc khảo cổ.
- **Không gian.** Tông xanh đậm và bạc, giếng trời tròn và mảng quỹ đạo. Đi giữa Perseverance và Ingenuity, qua dưới ISS, nhìn chéo sang Webb, sau đó rẽ về Hubble hoặc Roman và Gateway. Bảng hai bên minh họa Webb, rover, Hubble và ISS bằng ảnh mô hình đã công bố. Giữ thiết bị có chân, bánh hoặc thân dựng cao ở tầm sàn để người xem tiếp cận chi tiết và tránh lấp kín vòm.
- **Lịch sử.** Phào gỗ nhiều lớp, đất nung và mô típ hình học lấy cảm hứng từ trống đồng. Tiếp cận giữa nghê và tượng gỗ, vòng qua trống đến cánh trái, theo chu vi ra cánh phải. Vách hông gắn hình mộ thuyền và chân đèn. Các nhóm theo thông tin thời kỳ trong hồ sơ, không áp đặt một niên biểu cho toàn bộ mô hình. Bảy hồ sơ chỉ có minh họa vẫn đọc được đầy đủ.
- **Nghệ thuật.** Đá ngà, vách gỗ và khung đồng. Bắt đầu từ Chú Tễu, xem hai tranh vách trái, đi qua đài thờ tới Liên Hoa Đài rồi vòng qua gốm và tranh khổ ngang ở vách phải. Ba tranh quay vào phòng, tâm tranh cách sàn khoảng 4,5 m. Tường chỉ treo các tác phẩm trong bộ sưu tập và biển tên phòng. Những khoảng trống giữa các nhịp tường giữ khoảng lùi cho khán giả.

Năm ảnh concept định hướng vật liệu, nhịp mái và ánh sáng. Cảnh dùng hình học 3D thật, không đặt concept vào phông nền. Mức độ chi tiết còn phụ thuộc GLB và ảnh nguồn, đặc biệt ở hai phòng đầu.

## Không gian, ánh sáng và giá đỡ

- Giữ miền CMS **14 × 16 × 5 m**, S01–S05 và dung sai 0,05 m. `resolveGalleryLayout` xác định việc chiếm chỗ trước phép chiếu. Tỷ lệ GLB V1 là 2,1× và 1,7×. `galleryCollection.ts` chỉ áp dụng cấu hình riêng khi slug, ID và checksum khớp, điểm đặt hợp lệ và không có góc xoay mới. Thay tài sản sẽ trở về tọa độ tác giả và tỷ lệ GLB 1,32×. Nếu các bệ cũ và mới xung đột, khôi phục bố cục legacy toàn phòng. Không tự khắc phục các lỗi chồng lấn đã có trong dữ liệu gốc.
- Dùng lại Rotunda, vật liệu PBR, giếng trời bán kính 6,5 m, khung cửa vòm và các chi tiết lặp bằng instancing. Mỗi phòng có tối đa năm đèn rọi ở tier balanced, ba ở low, một nguồn đổ bóng chính. Các phòng dày ưu tiên vật chính, hai chùm rộng và tối đa hai vật phụ. Tâm rọi lấy theo cao độ của mô hình. Sàn và bệ dùng bóng tiếp xúc. Ánh sáng viền và màu vật liệu thay đổi theo chủ đề.
- **19 bục** (12 hình minh họa, 7 GLB), **13 bệ chữ nhật**, **3 khung tranh**, **2 giá treo**. Mỹ Sơn E1 dùng bệ chữ nhật sau khi đo thấy góc mô hình nhô khỏi bục tròn. Đo các đỉnh sau biến đổi của 25 GLB, đối chiếu đáy với mặt đỡ, kiểm tra phạm vi XZ và các cặp hộp bao. Không phát hiện cặp GLB giao nhau trong lần đo. Xem trường `modelMin` và `modelMax` trong [số đo](grand-gallery/presentation.json).
- ISS từ 4,75 đến 8,317 m, Webb từ 5,15 đến 7,295 m. Dầm ngang ở 10,35 m, bốn dây mỗi khung, khớp quay và thanh đỡ áp đáy tại Z cục bộ lần lượt 0,295 và 0,11 trước nhân tỷ lệ. Đáy khung thấp hơn mặt đỡ 0,12 m, còn 4,63 và 5,03 m. Mép dưới của nhãn lớn nhất vẫn trên 3,85 m. Vùng trống đầu người là 2,7 m. Giá đỡ không nhận tia chọn. Các giá treo mô phỏng cách trưng bày tĩnh trong cảnh 3D.
- Vị trí hiển thị đồng nhất giữa model, hotspot, LOD, camera, va chạm, XR, tour, tìm kiếm, dock và sơ đồ. Tọa độ nguồn được xoay theo XYZ, đặt lại tâm và đáy, chuẩn hóa, phóng đồng đều, xoay quanh Y rồi cộng vị trí và chiều cao đỡ. Không sửa geometry dùng chung. Camera ngắm hai mô hình treo từ sàn ở cao độ 1,70 m. Giữ giới hạn dịch chuyển XR 8 m mỗi bước và kiểm tra hướng nhìn tới đích. Các điểm quan sát được kiểm tra khả năng đi tới trên cả màn hình rộng và dọc.

## Ảnh và quyền sử dụng

[Danh sách chín ảnh đã đối chiếu](grand-gallery/media.json) giữ tên tệp trên API, ID, hiện vật, phòng, nguồn, tác giả và giấy phép theo metadata công khai. Không thêm bản sao vào kho hoặc tải trực tiếp từ nguồn ngoài. Nhóm không gian là ảnh minh họa mô hình thuộc hướng dẫn sử dụng của NASA, ghi công cả đối tác theo hồ sơ, không hàm ý bảo trợ. Nhóm lịch sử và nghệ thuật ghi CC0 hoặc CC0 1.0. Ba ảnh của phòng Nghệ thuật chỉ còn trong hồ sơ hiện vật. Số đo tải ảnh tường bên dưới được ghi trước khi bỏ các bảng này. Hai nguồn lịch sử được CMS lưu bằng tên tệp Wikimedia, một tên đã rút gọn. Không tự bổ sung URL chưa kiểm chứng. Cần đối chiếu lại bản quyền khi đổi ảnh hoặc dùng ngoài ngữ cảnh trưng bày hiện tại.

Phòng Nghệ thuật dùng riêng biển tên 1024 × 896 px (512 × 448 px ở low). Các phòng khác có bốn khung hông ở Z ±12,6 m và hai tranh đứng hai bên biển chính. Giới hạn ảnh theo ID, nguồn media, tác giả, giấy phép và variant có sẵn. Dùng biến thể 320 hoặc 640 px, giữ tỷ lệ, canh giữa và thêm tiêu đề bản địa hóa. Biển và sáu khung dùng một atlas 2048 × 1536 hoặc 1024 × 768 ở low. Tranh trang trí gốc còn nguyên khi thiếu ảnh, giải mã lỗi hoặc điều kiện quyền sử dụng không khớp. Các tranh này không phải ảnh tư liệu. Tường không tạo thêm bản ghi hay mục tương tác.

## Hiệu năng

Hai lượt Home dùng Edge Chromium, SwiftShader, cùng máy, Vite, viewport 1440 × 810, tier balanced, giảm chuyển động và cùng nội dung. Mở trang mới cho mỗi phòng. Đo từ nút mở 3D tới khi kiểm tra xong vật liệu và trạng thái tải mô hình (có chụp trạng thái đang tải). Đọc `renderer.info` sau khi cảnh nghỉ. Số byte lấy từ CDP `Network.loadingFinished` trong cửa sổ này nên có cả mã dev và yêu cầu UI. Mỗi thời gian mở phòng chỉ là một mẫu đo. Số liệu trong bảng theo thứ tự trước → sau.

| Phòng | Lệnh vẽ | Tam giác | Texture | Geometry | MB truyền | Giây mở |
|---|---:|---:|---:|---:|---:|---:|
| Quân sự | 65 → 66 | 19.474 → 21.950 | 18 → 18 | 64 → 69 | 3,62 → 3,82 | 4,88 → 4,18 |
| Hàng không | 53 → 54 | 11.952 → 15.492 | 13 → 13 | 51 → 52 | 3,62 → 3,76 | 2,67 → 3,59 |
| Bộ sưu tập | 91 → 92 | 840.367 → 840.433 | 32 → 32 | 90 → 95 | 93,46 → 93,54 | 24,01 → 53,56 |
| Không gian | 4.141 → 4.144 | 2.239.508 → 2.238.486 | 95 → 95 | 2.077 → 2.080 | 24,16 → 24,36 | 13,03 → 20,00 |
| Lịch sử | 332 → 317 | 741.942 → 739.562 | 33 → 31 | 331 → 329 | 10,36 → 10,54 | 8,93 → 13,25 |
| Nghệ thuật | 266 → 244 | 238.136 → 236.824 | 32 → 30 | 265 → 261 | 11,91 → 12,03 | 13,36 → 15,70 |

**Tải nội dung.** Yêu cầu GLB lâu nhất trong bộ sưu tập mất 36,43 giây trong lượt 53,56 giây. Một lần kiểm tra live khác đạt 5/5 sau 26,68 giây. Có lượt chụp bổ sung bị ngắt hai luồng GLB với `ERR_CONTENT_LENGTH_MISMATCH`. Đã loại ảnh lỗi khỏi bằng chứng thành công và chỉ dùng lượt tải đủ. Một lượt ghi nhận ảnh thu nhỏ Bia Vĩnh Lăng bị trình duyệt chặn. Đây là ảnh của hồ sơ, không thuộc tập ảnh tường. Các số đo không đủ để kết luận thời gian mở tăng do riêng kiến trúc. Cần theo dõi tốc độ cung cấp các GLB nặng.

Các ảnh tường mới dùng chung biến thể với giao diện. Trong các request 640 px trùng danh sách tường, thời gian dài nhất lần lượt 1,965 / 1,933 / 2,829 giây ở không gian, lịch sử, nghệ thuật. Tổng byte quan sát tương ứng 78.411 / 78.032 / 48.886, gồm cả truy vấn trùng với UI và xác nhận cache. Không thể tách chính xác chi phí tăng thêm của tường. Trước thay đổi chỉ có họa tiết thủ tục và bề mặt dùng chung, không có yêu cầu riêng cho ảnh tường.

**Khung hình.** Mở lần lượt quân sự → hàng không → quân sự → hàng không → quân sự. Ở mỗi lần, bỏ khung đầu rồi đo 12 lần render đồng bộ với `readPixels`. Trung vị quân sự 472,3 → 602,5 ms, hàng không 447,7 → 582,2 ms. Một phép kiểm tra bổ sung dùng mã nguồn tại SHA gốc qua Vite và cùng ảnh chụp dữ liệu phòng, xen kẽ Phase 1 → 2 → 2 → 1. Với 24 mẫu mỗi phiên bản mỗi phòng, trung vị là 478,05 → 586,85 ms (+22,8%) và 484,45 → 571,15 ms (+17,9%). Đây là chi phí kết xuất phần mềm có đồng bộ, không suy ra FPS trên GPU. Không có đủ mẫu khung liên tục cho từng phòng GLB ở cả hai phiên bản.

Tăng chi phí ở các phòng nhẹ là rủi ro còn lại. Các chi tiết mái, khung và cột tăng số tam giác. Đã dùng instancing, gộp bảy mặt tranh thành một lệnh vẽ và giữ nguyên số texture ở cả hai phòng. Thử vẽ atlas trước, lớp vỏ sau cho kết quả không đồng nhất giữa hai phòng, có sai khác giá trị pixel nên không áp dụng. Vẫn cần đo trên thiết bị đích. Không nâng ngân sách kiểm thử. Phòng không gian vẫn nặng nhất với hơn 4.100 lệnh vẽ. LOD trong tour hiện chỉ có hợp đồng fixture, chưa có bộ LOD xuất bản tương ứng 25 GLB.

**Tài nguyên.** Một context sống sau mỗi lần đổi phòng. Trong mỗi phòng số geometry, texture, material và đối tượng quay về đúng mức lần đầu. Hai lần mở lại bộ sưu tập trong kiểm thử riêng cùng đạt 95 geometry, 31 texture, 92 lệnh vẽ và 840.433 tam giác. Số texture khác một đơn vị so với lượt Home độc lập. Sau khi thoát, bài kiểm thử xác nhận không còn context sống.

## Kiểm chứng

Chạy từ `front-end/`. Không thay đổi backend hoặc native mobile.

| Lệnh | Kết quả |
|---|---|
| `npm run typecheck` | Đạt |
| `npm run test:unit` | 487/487, 74 tệp |
| `npm run lint` | Đạt |
| `npm run build` | Đạt. Vite cảnh báo chunk `parseSelfContainedGlb` 880,20 kB, gzip 238,54 kB |
| `npm test -- …` với `PLAYWRIGHT_PREVIEW=1` | 53 ca ban đầu và một ca lỗi giá treo mới đều có lượt đạt. Chi tiết bên dưới |
| `npm test -- museum-glb-live.spec.ts --trace=off` với `MUSEUM_LIVE_TEST=1` | 3/3. Năm GLB bộ sưu tập, chọn chuột/chạm, mở lại, raycast vào marker của cả ISS lẫn Webb và xác nhận camera cao 1,70 m |

Lượt preview đầu đạt 46/53. Sửa phép đo hộp bao theo từng tấm atlas, đợi camera ổn định sau thao tác đổi cỡ và kiểm tra đích XR bằng hai lần dịch chuyển hợp lệ. Hai ca chạm giới hạn thời gian đã đạt khi chạy lại. Lượt kiểm tra 10 ca tiếp theo đạt 8, gồm cả bảy ca cần chạy lại. Ca mới đợi nhầm bản đồ bóng sàn của phòng chỉ có giá treo và ca chuyển phòng chạm giới hạn thời gian khi máy đang chụp ảnh. Sau khi đợi đúng atlas, chạy riêng `npm test -- museum-grand-gallery.spec.ts museum-resource-budget.spec.ts` đạt 3/3. Không nới ngưỡng hiệu năng hay thời gian. Các ca bao gồm CMS slot picker, bố cục, tour, camera, đi bộ, tìm kiếm, hotspot, HUD, XR mô phỏng, deep link và phương án đọc 2D.

Lượt bổ sung chạy `npm test -- museum-gallery.spec.ts asset-pipeline.spec.ts accessibility-keyboard.spec.ts museum-fullscreen.spec.ts museum-tour.spec.ts` với bộ lọc bên dưới. Tám ca đạt về PBR, bóng tiếp xúc, tải texture, ảnh PNG, fullscreen và điều hướng bằng bàn phím. Hai ca LOD trên trang thử thiếu theme và vị trí trưng bày. Sau khi cập nhật fixture dùng cùng `presentGallery`, theme và tâm ngắm như ứng dụng, chạy `npm test -- asset-pipeline.spec.ts -g "LOD"` đạt 4/4, gồm cả lỗi mạng và đối chiếu ảnh cố định. Tổng cộng 69 ca Playwright khác nhau có kết quả đạt qua các lượt, gồm 54 ca preview, 12 ca bổ sung và 3 ca live. Không cộng trùng lượt chạy lại.

<details>
<summary>Lệnh chọn các ca kiểm tra trên PowerShell</summary>

```powershell
$env:PLAYWRIGHT_PREVIEW = '1'
npm test -- museum-gallery-slots.spec.ts museum-resource-budget.spec.ts museum-camera.spec.ts museum-navigation.spec.ts museum-xr.spec.ts museum-immersive-ui.spec.ts museum-exhibit-search.spec.ts guided-tour-camera.spec.ts museum-hotspots.spec.ts tour-2d-fallback.spec.ts museum-tour.spec.ts cms-gallery-slot-picker.spec.ts museum-fullscreen.spec.ts tour-exhibit-deep-link.spec.ts -g "template|plinth|legacy|assigned exhibit|free-placement|neutral room|five parsed GLBs|static gallery|repeated room switches|outside-room|centre, wall|reduced-motion focus|a selected delayed|walking cannot|WASD walks|simulated native XR|decorative floor|immersive controls|photo exports|E01|E06|E13/E14|arrival selects in CMS|CMS order wins|a reset command|empty room disables|one 404|touch selects|multiple published annotations|F03.*context|zoom stops|opening 3D from a deep link|cms-gallery-slot-picker"
npm test -- museum-grand-gallery.spec.ts museum-gallery-slots.spec.ts museum-hotspots.spec.ts museum-immersive-ui.spec.ts museum-navigation.spec.ts museum-xr.spec.ts museum-resource-budget.spec.ts -g "failed suspended|free-placement rooms also|legacy GLB room|one 404 GLB|legacy dock scrolls|a selected delayed|decorative floor joints|simulated native XR|static gallery stays|repeated room switches"
npm test -- museum-grand-gallery.spec.ts museum-resource-budget.spec.ts
Remove-Item Env:PLAYWRIGHT_PREVIEW
npm test -- museum-gallery.spec.ts asset-pipeline.spec.ts accessibility-keyboard.spec.ts museum-fullscreen.spec.ts museum-tour.spec.ts -g "local PBR|contact shadow outside|photo exports|decoded gallery finishes|screen-space LOD|slotted gallery preserves|catalogue panel allows|opening fills the viewport|closing details after stopping|opening and stopping the scene"
npm test -- asset-pipeline.spec.ts -g "LOD"
$env:MUSEUM_LIVE_TEST = '1'
npm test -- museum-glb-live.spec.ts --trace=off
```

Các ca live cần API cục bộ kèm chính các mô hình đã kiểm kê. Các ca còn lại dùng dữ liệu thử.

</details>

### Kiểm tra bổ sung trên PR #314

[Lượt CI đầu](https://github.com/ailabs26/ailabs-museum/actions/runs/49228586110) phát hiện ca thoát tour ở nhóm 4/6 kiểm tra nhãn canvas trước khi WebGL sẵn sàng. Tái hiện tại máy 3/3 lần. Ca này giờ đợi một renderer còn hoạt động vẽ được khung đầu tiên theo điều kiện `sceneReady` dùng chung, rồi mới kiểm tra nhãn, giải phóng context và quay về DOM. Giữ nguyên thời hạn toàn ca và các kiểm tra khi thoát. Chạy `npm test -- museum-lifecycle.spec.ts -g "leaving the tour" --repeat-each=3` đạt 3/3 sau sửa. Đây là ca thứ 70 có kết quả đạt tại máy.

## Giới hạn và review

Thiếu máy bay và GLB quân sự, thiếu hotspot tác giả trên dữ liệu thực. Chưa kiểm tra headset, GPU vật lý, điện thoại thật, môi trường production hoặc toàn bộ bộ kiểm thử của kho. Chưa có đánh giá chuyên môn về trưng bày và tư liệu. Các điểm đứng và khoảng trống là kiểm tra hình học trong ứng dụng, không chứng nhận tiêu chuẩn công trình. PR nhắm `dev` và dừng để người phụ trách review trước khi merge.
