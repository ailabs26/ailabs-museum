# Ma trận kiểm thử Mobile trên thiết bị thật (#284)

Phạm vi MOB-E14-05. Rà soát lại tại `dev@314a4b79` sau [PR #296](https://github.com/ailabs26/ailabs-museum/pull/296) và [PR #335](https://github.com/ailabs26/ailabs-museum/pull/335). **Chưa đủ bằng chứng để nghiệm thu internal release.** Chưa có bản cài kèm SHA và kết quả máy thật cho bốn nhóm A1, A2, I1, I2. Các ô này vẫn là `BLOCKED`.

## Thiết bị và môi trường cần ghi nhận

Đây là nhóm thiết bị cần bố trí theo [test plan](../plans/261118-mobile-expo-visitor-app/test-plan.md). Ghi model, OS, RAM, build ID, profile, SHA và tier thực tế từ máy khi chạy. Giữ riêng bản ghi emulator/simulator và máy thật.

| Nhóm | Loại | Model / OS / RAM | Build ID / profile / SHA | Tier / AR | Locale, theme, mạng cần thử |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | Android thật, máy tầm trung | Chờ thiết bị | Chờ #268 | Auto, ghi tier; kiểm tra ARCore | VI/EN, sáng/tối, Wi-Fi, offline, kết nối lại |
| A2 | Android thật, máy đời mới | Chờ thiết bị | Chờ #268 | Auto, so sánh tier thủ công; ưu tiên máy hỗ trợ ARCore | VI/FR, sáng/tối, Wi-Fi, mạng di động, offline |
| I1 | iPhone thật, đời cũ còn được hỗ trợ | Chờ thiết bị | Chờ #268 | Auto, ghi tier và hỗ trợ ARKit | VI/EN, sáng/tối, Wi-Fi, offline, kết nối lại |
| I2 | iPhone thật, đời mới hỗ trợ ARKit | Chờ thiết bị | Chờ #268 | Auto, so sánh tier thủ công | VI/FR, sáng/tối, Wi-Fi, mạng di động, offline |
| EA | Android emulator | Android API 35, x86_64 | Debug, checkout `a4cc762e` | 2D smoke | Fixture #273 |
| SI | iOS simulator | iPhone 16 Pro, iOS 18.5 | Debug, checkout `a4cc762e` | 2D smoke | Fixture #273 |

## Kết quả máy thật

Ghi `PASS` khi có bằng chứng chạy đạt, `FAIL` kèm issue và bước tái hiện khi có lỗi, `BLOCKED` kèm điều kiện thiếu, `NOT_SUPPORTED` khi chính thiết bị xác nhận thiếu capability. Thay từng ô bằng trạng thái kết quả và mã lượt chạy, ví dụ `PASS A1-01`. Với ca `NOT_SUPPORTED` của AR, vẫn chạy và ghi kết quả của luồng 2D dự phòng. `B268` bên dưới nghĩa là `BLOCKED (#268)`.

| Ca | Kỳ vọng cần xác nhận | A1 | A2 | I1 | I2 | Owner / evidence |
| --- | --- | --- | --- | --- | --- | --- |
| Khởi động và visitor 2D | Chạy cold start, mở bốn tab, chọn đúng phòng → Catalogue → Detail. Back về đúng màn và giữ lựa chọn. | B268 | B268 | B268 | B268 | TV5, #273 |
| Search / Settings | Đổi bộ lọc, mở kết quả, Back giữ truy vấn. Đổi locale/theme, tải lại app và kiểm tra cấu hình tương ứng. | B268 | B268 | B268 | B268 | TV3 + TV5, TV3 E14-03 |
| Audio / transcript | Phát, tạm dừng, tua, đổi track, background/foreground. Rời Detail vẫn nghe tiếp qua thanh mini, mở lại không phát lại từ đầu. Ngắt mạng khi đang nghe: bản đã tải phát tiếp đúng chỗ, bản chưa tải báo cần mạng và tắt nút Phát. | B268 | B268 | B268 | B268 | TV3 + TV2, #274 |
| Offline và restart | Tải phòng, bật airplane mode và cold start. Phòng đã tải mở được, phòng chưa tải báo trạng thái. Tắt airplane mode rồi thử lại. | B268 | B268 | B268 | B268 | TV2 + TV5, #275 / #276 |
| Audio đã tải sau restart offline | Tải một bản thu, tắt hẳn app, bật airplane mode rồi mở lại. Bản đã tải phát được từ file. Bản ngôn ngữ khác hoặc hiện vật khác chưa tải thì báo cần mạng, không phát nhầm bản đã tải. | B268 | B268 | B268 | B268 | TV2 + TV3, #274 |
| Mất mạng giữa lúc tải phòng | Bật airplane mode khi tiến độ tải đang chạy. App báo lỗi đã dịch, không ghi phòng là đã tải. Có mạng lại thì tải tiếp được, xong thì mở phòng khi offline. | B268 | B268 | B268 | B268 | TV2, #275 |
| Xóa cache khi đang dùng | Vào Cài đặt xóa lần lượt từng nhóm khi vừa mở phòng 3D và khi audio đang phát từ file (thanh mini còn chạy). App không crash, không mất đăng nhập, trạng thái “đã tải” của phòng và bản thu cập nhật đúng. Ghi rõ audio đang nghe phát tiếp hay dừng trên từng OS. | B268 | B268 | B268 | B268 | TV2 + TV3, #276 / #274 |
| Cache tự dọn khi đầy | Tải vượt hạn mức audio (200 MB) và mô hình 3D (low 64 MB, balanced 150 MB, high 256 MB, ghi tier đang chạy) để app tự dọn. Bản lâu không dùng bị dọn trước. Phòng và bản thu bị dọn quay về trạng thái chưa tải, khi offline thì báo rõ, có mạng thì tải lại được. | B268 | B268 | B268 | B268 | TV2, #274 / #275 / #276 |
| Safe area và font scale | Kiểm tra ở 1×, 1.3×, 2× và cả hai theme. Các nút chạm được, không che bởi system bars hoặc bàn phím. | B268 | B268 | B268 | B268 | TV5, #282 |
| VoiceOver / TalkBack | Duyệt focus, nghe nhãn/trạng thái, xử lý loading/offline, mở và đóng modal, Back trả về đúng vị trí. | B268 | B268 | B268 | B268 | TV5, #282 |
| Phòng 3D và fallback | Model tải được, camera hoạt động, lỗi GLB có lối sang 2D. Ghi model + tier đang chạy. | B268 | B268 | B268 | B268 | TV4 + TV5, #280 / #283 |
| Hotspot và guided tour | Chọn đúng hotspot, kiểm tra story trước/sau và progress. Tour start/pause/next/exit giữ đúng lựa chọn. Bật giảm chuyển động rồi chạy lại. | B268 | B268 | B268 | B268 | TV4 + TV5, #283 |
| AR và vòng đời | Thử quyền camera, đặt model, xoay/zoom, hotspot, mất tracking và quay lại đúng phòng. Thử lần nữa sau khi chuyển app ra nền và quay lại. | B268 | B268 | B268 | B268 | TV4 + TV1, #281 |
| Hiệu năng | Đo cold start native, FPS/p95 khi đi trong phòng 5 model, RAM peak/steady và RAM sau 10 lần vào/ra. | B268 | B268 | B268 | B268 | TV2 + TV4, #277 / #280 |

## Bằng chứng đầu vào

| Đầu vào | Trạng thái khi lập ma trận | Thứ cần nhập |
| --- | --- | --- |
| [Native build #268](https://github.com/ailabs26/ailabs-museum/issues/268#issuecomment-8020816470) | [PR #290](https://github.com/ailabs26/ailabs-museum/pull/290) bổ sung asset và cấu hình. Chưa có bằng chứng bản cài cho cả hai OS. | TV1 cung cấp build ID, profile, SHA, môi trường API và bằng chứng cài/mở theo từng máy. |
| [Maestro #273](https://github.com/ailabs26/ailabs-museum/issues/273) và [E2E 3D #283](https://github.com/ailabs26/ailabs-museum/issues/283) | Android emulator và iOS simulator đạt smoke 2D trên cùng SHA (`EA-03` và `SI-02`). | Đối chiếu riêng kết quả 3D của [PR #404](https://github.com/ailabs26/ailabs-museum/pull/404) và audio/offline từ E14-03 của TV3. |
| [Audit #282](https://github.com/ailabs26/ailabs-museum/issues/282) | [Báo cáo trợ năng](mobile-visitor-accessibility-audit.md) có kiểm tra giao diện. Chưa có lượt chạy bằng trình đọc màn hình. | TV5 ghi clip VoiceOver/TalkBack, bảng focus, cỡ chữ và kết quả Back theo OS. |
| [AR #281](https://github.com/ailabs26/ailabs-museum/issues/281) | Issue đã đánh dấu checklist. Chưa có link evidence kèm model, OS, build ID và SHA trong nội dung issue. | Video/log và bản ghi máy chạy để đối chiếu với build đang nghiệm thu. |
| [Hiệu năng #277](https://github.com/ailabs26/ailabs-museum/issues/277#issuecomment-8020925393) và [tier #280](https://github.com/ailabs26/ailabs-museum/issues/280#issuecomment-7986869619) | Đã có fixture GLB và cấu hình tier. Chưa có số đo trên máy thật cho phòng 5 model. | TV2 và TV4 ghi cold start, FPS, p95 frame time, RAM peak/steady và sau 10 lần vào/ra theo tier, profile, SHA và cache lạnh/ấm. |
| Audio và offline E14-03 | [PR #315](https://github.com/ailabs26/ailabs-museum/pull/315) và [PR #338](https://github.com/ailabs26/ailabs-museum/pull/338) có sửa luồng phát và tải. Chưa có kết quả restart offline trên máy thật cho build nghiệm thu. | TV3 và TV2 ghi phiên bản dữ liệu, bản thu, trạng thái mạng và kết quả sau khi đóng hẳn rồi mở lại app. |

Lưu một bản ghi cho mỗi lượt chạy có mã như `A1-01`, ngày, người kiểm thử, thông tin thiết bị ở bảng trên, phiên bản bộ dữ liệu, trạng thái mạng, danh sách ca chạy, log/clip và issue lỗi. Khi retest, ghi mã lượt mới và SHA bản sửa cạnh kết quả cũ.

### EA-01 · Android emulator

- Android API 35 x86_64, debug build, HEAD PR #294 `da924bb8`, checkout merge `c8e0196a`.
- **PASS 1/1 Maestro flow** trong 25,7 giây. Mở app, kiểm tra bốn tab, vào phòng fixture `smoke-gallery`, mở Catalogue rồi chi tiết hiện vật. Fixture loopback trả HTTP 200 cho dịch, danh sách và chi tiết phòng. [Job CI và artifact JUnit](https://github.com/ailabs26/ailabs-museum/actions/runs/48815370957/job/150089512723)
- Debug build này bỏ Viro trên Android x86_64. Các ô A1, A2, I1, I2 vẫn chờ kết quả native trên máy thật.

### EA-02 và SI-01 · Smoke 2D trên cùng SHA

- HEAD PR #294 `4e56e9a8`, checkout merge `7c93fefd`. Fixture loopback trả HTTP 200 ở cả hai lượt. Build debug QA chạy chế độ 2D với Viro tắt.
- `EA-02` · Android API 35 x86_64 · **PASS 1/1** trong 30,4 giây. [Job CI và JUnit](https://github.com/ailabs26/ailabs-museum/actions/runs/48838549370/job/150171860519)
- `SI-01` · iPhone 16 Pro / iOS 18.5 · **PASS 1/1** trong 191,3 giây. Thời lượng bao gồm tạo JS bundle trên Metro và các bước Maestro. [Job CI và JUnit](https://github.com/ailabs26/ailabs-museum/actions/runs/48838549370/job/150171860938)

### EA-03 và SI-02 · Kiểm tra lại luồng 2D ngày 23/12/2026 (UTC)

Đối chiếu `checkout-sha.txt`, thông tin thiết bị, `fixture.log` và `junit.xml` trong hai artifact của [run 51374545825](https://github.com/ailabs26/ailabs-museum/actions/runs/51374545825). HEAD của PR là `526a7e966f8ea94fe168c693400386a495f4c936`. Hai job cùng build checkout `a4cc762ea0012647c2a90f8e749de2955e986554` với 3D và AR tắt.

| Mã | Thiết bị ảo | Visitor tabs and catalogue | Thời gian testcase | Bằng chứng |
| --- | --- | --- | ---: | --- |
| EA-03 | Android SDK x86_64, API 35 | PASS 1/1 | 28,060 s | [Job Android](https://github.com/ailabs26/ailabs-museum/actions/runs/51374545825/job/158727923484), artifact `17679319523` |
| SI-02 | iPhone 16 Pro, iOS 18.5 | PASS 1/1 | 71,994 s | [Job iOS](https://github.com/ailabs26/ailabs-museum/actions/runs/51374545825/job/158727924099), artifact `17682715609` |

Hai lượt đi qua bốn tab, Catalogue và Detail của phòng `smoke-gallery`. API fixture trả 200 cho bản dịch, danh sách và chi tiết phòng. Thời gian trên tính cả thao tác Maestro. Chưa đo cold start, FPS hoặc RAM. Không dùng kết quả này để điền ô A1, A2, I1, I2 hay xác nhận bản internal khác SHA.

## Điều kiện bàn giao internal release

- Xác nhận build internal đúng SHA trên ít nhất một Android thật và một iPhone thật, cùng evidence kết quả các luồng visitor và trợ năng của hai hệ điều hành. Thực hiện AR trên thiết bị có capability hoặc ghi `NOT_SUPPORTED` và evidence của 2D fallback tương ứng.
- Tổng hợp kết quả E2E Android/iOS và số đo thực tế vào cùng báo cáo. [Kế hoạch hiệu năng](../plans/261118-mobile-expo-visitor-app/performance.md) đặt mục tiêu cold start ≤3 giây và phòng 3D ≥30 FPS trên máy tầm trung. TV2 và lead xác nhận các ngưỡng RAM đề xuất trước khi dùng chúng để chặn release.
- Mọi lỗi chặn luồng visitor và release phải có issue, owner và lượt retest đạt. Ghi rõ ca bị `BLOCKED` và quyết định của người phụ trách release. Bàn giao bảng và evidence vào [checklist internal distribution #272](https://github.com/ailabs26/ailabs-museum/issues/272).
