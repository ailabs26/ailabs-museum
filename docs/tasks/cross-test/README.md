# Test chéo toàn hệ thống: đọc trước khi bắt đầu

Kịch bản chia theo mảng chức năng, mỗi mảng một file, làm lần lượt từ trên xuống. Không ai test phần chủ yếu do mình viết.

| Mã ca | File | Phạm vi |
| --- | --- | --- |
| TH-01 đến TH-17 | [01-phong-3d-bai-viet.md](01-phong-3d-bai-viet.md) | Phòng 3D web, bài viết, bình luận, bản tin |
| QU-01 đến QU-17 | [02-dang-nhap-phan-quyen-web-khach.md](02-dang-nhap-phan-quyen-web-khach.md) | Đăng nhập, 2FA, phân quyền, web khách |
| TI-01 đến TI-16 | [03-hien-vat-media-kiem-duyet.md](03-hien-vat-media-kiem-duyet.md) | Hiện vật, media, kiểm duyệt, báo cáo, mobile cơ bản |
| TE-01 đến TE-16 | [04-van-hanh-api-ai-mobile.md](04-van-hanh-api-ai-mobile.md) | Dashboard, audit, phòng, QR, API đối tác, bản dịch, AI, mobile nâng cao |
| Bước 1 đến 14 | [05-luong-chung.md](05-luong-chung.md) | Một luồng từ tạo hiện vật đến khách xem |

Phần lớn ca web đã có script chạy tự động, xem [chay-tu-dong.md](chay-tu-dong.md). Bảng "Kết quả" cuối mỗi file nối từng ca với script của nó.

## 1. Dựng môi trường

Mỗi người chạy trên máy mình, dùng **database riêng để test**. Không dùng database production vì các bài test có xóa dữ liệu và khóa tài khoản.

```bash
git switch dev && git pull
git rev-parse --short HEAD      # cả nhóm phải ra cùng một mã, ghi lại mã này

cd back-end
npm ci
# back-end/.env: kiểm tra DATABASE_URL trỏ đúng database test
npm run migration:run
npm run seed                    # tài khoản admin (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD trong .env)
npm run seed:translations
npm run dev                     # http://localhost:3001, Swagger: /api/docs

# terminal khác
cd front-end && npm ci && npm run dev    # http://localhost:5173
```

Cần thêm: `SMTP_*` để test bản tin; `AI_EMBEDDING_API_KEY` và một nhà cung cấp AI để test trợ lý. Thiếu thì ghi `BLOCKED`, không ghi `PASS`.

## 2. Tạo tài khoản test

Đăng nhập admin tại `/admin/login`, vào **Tài khoản → Tạo tài khoản**:

| Email | Tên hiển thị | Vai trò |
| --- | --- | --- |
| `qa.editor@example.com` | Biên tập thử | editor |
| `qa.mod@example.com` | Kiểm duyệt thử | moderator |
| `qa.khoa@example.com` | Người bị khóa | editor |

Mỗi người tự đặt mật khẩu mạnh, không ghi vào file này vì repo công khai. Muốn đăng nhập nhiều vai trò cùng lúc, dùng mỗi vai trò một profile Chrome hoặc một trình duyệt khác. Hai cửa sổ ẩn danh của cùng trình duyệt dùng chung cookie nên **không** tách được tài khoản.

## 3. Tạo file mẫu

Chép một ảnh JPG dưới 2 MB thành `that.jpg` và một model dưới 10 MB thành `that.glb` vào một thư mục, rồi chạy (Linux, macOS hoặc Git Bash):

```bash
cp that.jpg anh-qua-nang.jpg && head -c 3000000 /dev/zero >> anh-qua-nang.jpg    # quá 2 MB
cp that.glb model-qua-nang.glb && head -c 11000000 /dev/zero >> model-qua-nang.glb # quá 10 MB
head -c 5000 that.glb > model-hong.glb                                            # GLB bị cắt cụt
echo '<html><script>alert(1)</script></html>' > html-gia-anh.png                   # HTML đổi đuôi
: > rong.jpg                                                                       # 0 byte
printf 'WEBVTT\n\n00:00.000 --> 00:03.000\nXin chào\n' > phu-de.vtt
printf 'day khong phai phu de\n' > phu-de-hong.vtt
```

Chuẩn bị thêm một file MP3 dưới 10 MB.

## 4. Cách xem phía sau giao diện

Giao diện trông đúng chưa đủ. Mở **F12** và xem:

- **Network**: bấm vào request, xem `Status` và tab `Response`. 200/201 là thành công, 400/422 dữ liệu sai, 401 chưa đăng nhập, 403 thiếu quyền, 404 không có, 409 xung đột, 413 file quá nặng, 429 gửi quá nhanh. **Mọi mã 5xx đều là lỗi phải báo.**
- **Console**: dòng đỏ xuất hiện khi thao tác thì chụp lại.
- **Network → Offline / Slow 4G**: giả lập mất mạng hoặc mạng chậm.
- **Ctrl+Shift+M**: giả lập màn điện thoại. Chỉ để xem bố cục, không thay được máy thật.

Lấy token để gọi API: Network → bấm một request tới `/api/` khi đang ở CMS → Request Headers → chép phần sau `Authorization: Bearer`. Token sống 15 phút, hết hạn thì lấy lại. Không dán token vào issue.

```bash
API=http://localhost:3001/api
TOKEN='dán token vào đây'
curl -i "$API/users" -H "Authorization: Bearer $TOKEN"
```

## 5. Ghi kết quả

Điền cột **KQ** trong file kịch bản:

- `PASS`: làm đủ bước và thấy **đúng toàn bộ** mục "Phải thấy".
- `FAIL #số-issue`: khác dù chỉ một điểm.
- `BLOCKED`: chưa test được, ghi lý do.

Mỗi lỗi tạo một GitHub issue:

```text
Tiêu đề: [QA][TH-05] Bấm "Về tầm mắt" trên bục thì camera không hạ xuống
Commit / máy / trình duyệt:
Tài khoản (vai trò):
Các bước: 1... 2... 3...
Phải thấy:
Thực tế thấy:
Request lỗi (URL, status, response) và ảnh/video:
Lặp lại được: mấy lần trên mấy lần thử
Mức: Nghiêm trọng / Cao / Thấp
```

- **Nghiêm trọng**: mất dữ liệu, vượt quyền, lộ thông tin, không vào được chức năng chính. Chặn phát hành.
- **Cao**: chức năng sai nhưng còn cách khác.
- **Thấp**: hiển thị, chính tả.

Tìm issue trùng trước khi tạo, nhất là mobile (#268, #270–#284). Người viết phần đó sửa; **người báo lỗi test lại** rồi mới đóng.

## 6. Quy tắc

- Đặt tên dữ liệu test bắt đầu bằng `QA-<mã nhóm ca>-`, ví dụ `QA-TI-`, để dễ tìm và dọn.
- Gặp lỗi thì thử lại một lần từ đầu trước khi báo.
- Các test giới hạn (429) làm cuối buổi, vì sẽ bị chặn từ 1 đến 15 phút.
