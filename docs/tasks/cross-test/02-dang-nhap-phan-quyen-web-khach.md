# Đăng nhập, 2FA, phân quyền, web khách

Đọc [README](README.md) trước. Dùng 2 trình duyệt, gọi là A và B.

## A. Đăng nhập và phiên

### QU-01 Đăng nhập sai

1. Email đúng, mật khẩu sai. Rồi email không tồn tại, mật khẩu bất kỳ.
2. Admin khóa `qa.khoa@example.com` (Sửa → Trạng thái), đăng nhập bằng tài khoản đó với mật khẩu **đúng**.

**Phải thấy:** hai trường hợp đầu ra **cùng một câu** "Email hoặc mật khẩu không đúng" để người lạ không dò được email; tài khoản khóa báo đã bị khóa và không vào được.

### QU-02 Chính sách mật khẩu

Tạo tài khoản tên `Lan Anh`, email `lananh@example.com`, thử lần lượt:

| Mật khẩu | Phải thấy |
| --- | --- |
| `Abc12345` | Từ chối: dưới 10 ký tự |
| `trongdongngoclu` | Từ chối: phải có cả chữ và số |
| `Password2024!` | Từ chối: quá phổ biến |
| `lananh-47-xyz` | Từ chối: chứa email hoặc tên |
| Chuỗi 73 ký tự có chữ và số | Từ chối: quá dài |
| `Trongdong-Ngoclu-47` | Chấp nhận |

Làm lại 2 dòng bất kỳ ở **Cài đặt → đổi mật khẩu** để chắc luật áp dụng cả hai nơi.

### QU-03 Đổi mật khẩu và thu hồi phiên

1. Đăng nhập `qa.editor` ở A và B. Tại A đổi mật khẩu.
2. Tại B bấm sang mục khác.
3. Đăng nhập lại ở B. Tại A vào phần thiết bị đăng nhập, đăng xuất thiết bị B, rồi thao tác ở B.
4. Đăng nhập lại B, tại A chọn **Đăng xuất tất cả**.

**Phải thấy:** B bị đưa về trang đăng nhập ngay ở thao tác kế tiếp, không cần chờ 15 phút; A vẫn dùng được sau bước 1 và 3; sau bước 4 cả hai phải đăng nhập lại; mật khẩu cũ không dùng được.

### QU-04 Hết hạn token khi đang nhập

1. Editor mở form thêm hiện vật, nhập dở, để yên hơn 15 phút, rồi nhập tiếp và lưu.
2. Mở CMS ở 3 tab cùng lúc, tải lại cả 3.

**Phải thấy:** tự gia hạn, dữ liệu đang nhập còn nguyên, lưu được; không tab nào bị văng ra ngoài.

### QU-05 Xác thực 2 lớp

1. `qa.mod`: Cài đặt → **Xác thực 2 lớp**, quét QR, nhập mã sai, rồi mã đúng. Lưu 10 mã khôi phục.
2. Đăng xuất, đăng nhập lại: nhập mã sai, rồi mã đúng.
3. Đăng nhập bằng **mã khôi phục số 1**. Đăng xuất, dùng **lại mã số 1**.
4. **Tạo mã khôi phục mới**, thử mã số 2 của bộ cũ.
5. Admin → Tài khoản → **Tắt xác thực 2 lớp** cho `qa.mod`.

**Phải thấy:** mã sai không vào được; mã khôi phục dùng lần hai bị từ chối; bộ cũ vô hiệu hoàn toàn; sau bước 5 mọi thiết bị của `qa.mod` bị đăng xuất và lần sau chỉ cần mật khẩu.

### QU-06 Chặn dò mật khẩu (làm cuối)

1. Nhập sai mật khẩu `qa.khoa` 5 lần, lần 6 nhập **đúng** (mở khóa tài khoản trước).
2. Trong lúc đó đăng nhập `qa.editor`.

**Phải thấy:** lần 6 vẫn bị chặn, Network trả 429 kèm `Retry-After`; tài khoản khác không bị ảnh hưởng nếu chưa quá 20 lần/phút từ cùng IP; hết 15 phút đăng nhập được.

## B. Phân quyền

### QU-07 Menu và gõ thẳng đường dẫn

Với từng vai trò, xem menu rồi **gõ thẳng** từng đường dẫn:

| Đường dẫn | Admin | Moderator | Editor |
| --- | --- | --- | --- |
| `/admin/rooms`, `/admin/exhibits`, `/admin/posts` | Vào | Vào | Vào |
| `/admin/media` | Vào | Chặn | Vào |
| `/admin/moderation`, `/admin/post-comments` | Vào | Vào | Chặn |
| `/admin/reports`, `/admin/audit`, `/admin/permissions` | Vào | Vào | Chặn |
| `/admin/users`, `/admin/roles`, `/admin/permission-matrix` | Vào | Chặn | Chặn |
| `/admin/translations`, `/admin/api-keys`, `/admin/ai-assistant` | Vào | Chặn | Chặn |

**Phải thấy:** "Chặn" là trang "Không đủ quyền" và menu không có mục đó. Bảng này theo quyền mặc định; nếu ai đã sửa ma trận quyền thì khôi phục trước.

### QU-08 Gọi thẳng API (quan trọng nhất)

Ẩn nút trên giao diện không phải là bảo mật. Lấy token từng vai trò theo README rồi chạy:

```bash
ID=00000000-0000-4000-8000-000000000000
call() { curl -s -o /dev/null -w "%{http_code}  $1 $2\n" -X "$1" "$API/$2" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{}'; }
call GET users; call GET roles; call GET partner-api-keys; call GET ai/providers
call GET audit; call GET reports; call GET moderation/queue; call GET admin/media
call POST admin/exhibits; call POST posts
call POST revisions/$ID/publish; call POST revisions/$ID/reject
call POST exhibits/$ID/hide; call POST posts/$ID/publish
```

| Lệnh | Editor | Moderator |
| --- | --- | --- |
| `users`, `roles`, `partner-api-keys`, `ai/providers` | 403 | 403 |
| `audit`, `reports`, `moderation/queue` | 403 | 200 |
| `admin/media` | 200 | 403 |
| `POST admin/exhibits`, `POST posts` | Không phải 403 | 403 |
| `publish`, `reject`, `hide`, `posts/.../publish` | 403 | Không phải 403 |

"Không phải 403" thường là 400, 404 hoặc 422 vì ID và body là giả. Đặt `TOKEN=''` rồi chạy lại: **tất cả phải 401**. Editor nhận 2xx ở một ô 403 là lỗi **Nghiêm trọng**.

### QU-09 Đổi quyền khi đang đăng nhập

1. `qa.mod` đang mở Báo cáo. Admin bỏ quyền `report:read` của moderator và lưu.
2. `qa.mod` tải lại trang; nếu vẫn vào được thì ghi thời điểm và thử lại sau 15 phút.
3. Khôi phục quyền. Thử bỏ quyền của vai trò Admin.

**Phải thấy:** quyền mới có hiệu lực muộn nhất khi token cũ hết hạn (15 phút); không sửa được quyền vai trò Admin.

### QU-10 Bảo vệ admin và khôi phục tài khoản

1. Khi chỉ còn một admin hoạt động: thử khóa, xóa, bỏ vai trò của chính admin đó.
2. Xóa `qa.khoa`, đăng nhập bằng tài khoản đó, tạo tài khoản mới **cùng email**, rồi khôi phục từ thùng rác.
3. Xóa một vai trò đang gán cho người dùng.

**Phải thấy:** bước 1 đều bị chặn; tài khoản đã xóa không đăng nhập được; báo email đã được sử dụng; khôi phục xong đăng nhập lại được; vai trò đang dùng không xóa được.

### QU-11 Không lộ dữ liệu nhạy cảm

Mở Response của `users`, `auth/me`, `partner-api-keys`, `ai/providers`, tìm (`Ctrl+F`) `hash`, `password`, `secret`, `token`, `apiKey`.

**Phải thấy:** không có mật khẩu, bản băm, khóa bí mật 2FA hay API key đầy đủ. Khóa đã che một phần thì được.

## C. Web khách

### QU-12 Tìm kiếm và danh mục (`/collection`)

1. Gõ tên hiện vật có dấu, không dấu, chữ hoa, thừa khoảng trắng, `%`, `'`, và `zzzz`.
2. Tìm một hiện vật thuộc **phòng khác**.
3. Đổi phòng thật nhanh 5 lần.

**Phải thấy:** bốn cách gõ đầu cho cùng kết quả; `%` không trả về toàn bộ hiện vật; `zzzz` báo không có; có mục kết quả ở phòng khác; danh sách cuối cùng đúng với phòng đang chọn.

### QU-13 Trang chi tiết và đường dẫn

1. Mở một hiện vật, chép link, mở ở trình duyệt khác. Mở `/e/<id hiện vật>`.
2. Sửa vài ký tự trong ID; sửa tên phòng trong link; mở `/khong-co-trang-nay`.
3. Nghe audio, tua, đổi ngôn ngữ audio; mở **Nguồn & bản quyền**.
4. Bấm Back và Forward của trình duyệt.

**Phải thấy:** link mở đúng hiện vật; link ngắn chuyển đúng trang; ID sai có thông báo rõ và lối về, không trắng trang; Back về đúng chỗ.

### QU-14 Dữ liệu lưu trên trình duyệt

1. Yêu thích 2 hiện vật, viết ghi chú, xem 3 hiện vật, so sánh 2 hiện vật ở hai phòng.
2. Tải lại, đóng hẳn trình duyệt rồi mở lại.
3. Nhờ moderator ẩn một hiện vật đã yêu thích, tải lại trang.

**Phải thấy:** dữ liệu còn nguyên sau bước 2; hiện vật bị ẩn không còn lộ nội dung ở yêu thích, đã xem hay so sánh.

### QU-15 Sáu ngôn ngữ

Với từng ngôn ngữ vi, en, fr, zh, ko, ja, đi qua trang chủ, bộ sưu tập, chi tiết, bài viết, tour, chân trang, form báo cáo.

**Phải thấy:** nút và menu đúng ngôn ngữ; chỉ **nội dung hiện vật** chưa dịch mới được hiện tiếng Việt kèm ghi chú; chữ dài (fr) không tràn nút; tải lại vẫn giữ ngôn ngữ. Lỗi ngôn ngữ gộp một issue cho mỗi trang, kèm ảnh.

### QU-16 Trình duyệt, màn hình, bàn phím

1. Rộng 360, 768, 1440 px trên Chrome, Firefox, và Safari nếu có.
2. Bỏ chuột: từ trang chủ, chỉ dùng `Tab`, `Shift+Tab`, `Enter`, `Esc` để mở một hiện vật, phát audio, mở rồi đóng form báo cáo.
3. Zoom trình duyệt 200%.

**Phải thấy:** không có thanh cuộn ngang; luôn thấy viền ở phần tử đang chọn; `Tab` không thoát khỏi hộp thoại đang mở; đóng hộp thoại thì quay về đúng nút vừa bấm.

### QU-17 Mạng chậm và API chết

1. Chọn **Slow 4G**, tải lại trang chủ và bộ sưu tập.
2. Tắt back-end (`Ctrl+C`), tải lại các trang, bật lại, bấm **Thử lại**.

**Phải thấy:** có trạng thái đang tải; báo lỗi dễ hiểu kèm nút thử lại; bật lại là dùng tiếp được.

## Kết quả

**Script** mở đoạn mã chạy ca đó, **Tự động** là kết quả lần chạy 24/12/2026 ([báo cáo](../../plans/reports/qa-261224-1605-cross-test-web-report.md)). **KQ** để người test tay điền.

| Mã | Script | Tự động | KQ | Ghi chú / issue |
| --- | --- | --- | --- | --- |
| QU-01 | [qu-auth](../../../tools/cross-test/cases/qu-auth.cjs) | PASS | | |
| QU-02 | [qu-password](../../../tools/cross-test/cases/qu-password.cjs) | **FAIL** | | |
| QU-03 | [qu-auth](../../../tools/cross-test/cases/qu-auth.cjs) | PASS | | |
| QU-04 | [qu-session](../../../tools/cross-test/cases/qu-session.cjs) | PASS | | |
| QU-05 | [qu-auth](../../../tools/cross-test/cases/qu-auth.cjs) | PASS | | |
| QU-06 | [qu-lockout](../../../tools/cross-test/cases/qu-lockout.cjs) | PASS | | |
| QU-07 | [qu-auth](../../../tools/cross-test/cases/qu-auth.cjs) | PASS | | |
| QU-08 | [qu-api](../../../tools/cross-test/cases/qu-api.cjs) | PASS | | |
| QU-09 | [qu-api](../../../tools/cross-test/cases/qu-api.cjs), [qu-web](../../../tools/cross-test/cases/qu-web.cjs) | PASS | | |
| QU-10 | [qu-api](../../../tools/cross-test/cases/qu-api.cjs) | PASS | | |
| QU-11 | [qu-api](../../../tools/cross-test/cases/qu-api.cjs) | PASS | | |
| QU-12 | [qu-web](../../../tools/cross-test/cases/qu-web.cjs) | **FAIL** | | |
| QU-13 | [qu-web](../../../tools/cross-test/cases/qu-web.cjs) | PASS | | |
| QU-14 | [qu-web](../../../tools/cross-test/cases/qu-web.cjs) | **FAIL** | | |
| QU-15 | [qu-locales](../../../tools/cross-test/cases/qu-locales.cjs) | PASS | | |
| QU-16 | [qu-web](../../../tools/cross-test/cases/qu-web.cjs) | **FAIL** | | |
| QU-17 | [qu-outage](../../../tools/cross-test/cases/qu-outage.cjs) | **FAIL** | | |
