# Cross-test tự động (phần web)

Script chạy 48 ca web trong [cross-test](README.md): mở trình duyệt thật (Playwright), bấm và gõ như người dùng, rồi đối chiếu với phần "Phải thấy" của từng ca. Các ca cần điện thoại hoặc kính VR không nằm ở đây.

## Cần có

- Docker Desktop đang chạy, Node 20 trở lên, Microsoft Edge (hoặc đặt `QA_CHANNEL=chrome`).
- Đã `npm ci` trong `back-end/` và `front-end/`.
- Máy có GPU. Không có GPU thì phòng 3D giật, các ca TH-01 đến TH-09 dễ sai.

## Chạy

Cửa sổ 1, dựng web riêng để test rồi để yên:

```powershell
node tools/cross-test/stack.cjs
```

Cửa sổ 2, khi cửa sổ 1 báo "Sẵn sàng":

```powershell
node tools/cross-test/run.cjs --nhanh
```

| Muốn | Lệnh |
| --- | --- |
| Chạy hết | `node tools/cross-test/run.cjs` |
| Bỏ hai ca phải chờ 15 phút (QU-04, QU-06) | thêm `--nhanh` |
| Chỉ vài ca | `node tools/cross-test/run.cjs TH-06 QU-12` |
| Nhìn trình duyệt chạy | đặt `$env:QA_XEM=1` trước khi chạy |
| Tắt | Ctrl+C ở cửa sổ 1, hoặc `node tools/cross-test/stack.cjs down` |

Dựng một lần rồi chạy lại nhiều lần được. Muốn dữ liệu sạch thì tắt rồi dựng lại `stack.cjs`. Đừng mở hai lượt `run.cjs` cùng lúc: các ca dùng chung dữ liệu và giới hạn 429.

## An toàn dữ liệu

`stack.cjs` tạo database PostgreSQL mới trong Docker, không đọc `back-end/.env`, nên không chạm vào database dùng chung. Mật khẩu và khóa được sinh ngẫu nhiên mỗi lần dựng. Email chỉ ghi ra file. Script test chỉ lấy địa chỉ web từ môi trường này.

Mọi thứ sinh ra nằm trong `tools/cross-test/.data/` (git bỏ qua, xóa mỗi lần dựng lại): `results.jsonl` là kết quả từng điểm kiểm, `shots/` là ảnh chụp, `mails/` là thư, `back-end.log` là log.

## Đọc kết quả

Một ca chỉ PASS khi mọi điểm kiểm đều đạt. Ở lần chạy 24/12/2026 có 11 ca FAIL vì web sai thật, xem [báo cáo](../../plans/reports/qa-261224-1605-cross-test-web-report.md): TH-06, TH-08, TH-15, QU-02, QU-12, QU-14, QU-16, QU-17, TI-05, TI-12, TI-13. Các ca này chuyển sang PASS khi lỗi được sửa.

Gặp FAIL mới thì xem ảnh trong `shots/` và thử tay lại trước khi báo lỗi: giao diện đổi chữ trên nút cũng làm script không tìm thấy nút.

## Cấu trúc `tools/cross-test/`

- `stack.cjs` dựng môi trường, `setup.cjs` tạo dữ liệu mẫu, `run.cjs` chạy và tổng kết.
- `cases/` mỗi file một nhóm ca: `th-*` ([phòng 3D, bài viết](01-phong-3d-bai-viet.md)), `qu-*` ([đăng nhập, phân quyền, web khách](02-dang-nhap-phan-quyen-web-khach.md)), `ti-*` ([hiện vật, media, kiểm duyệt](03-hien-vat-media-kiem-duyet.md)), `te-*` ([vận hành, API đối tác, bản dịch](04-van-hanh-api-ai-mobile.md)). `limits` gom các ca thử giới hạn 429 (TE-07, TH-17, một phần TI-13).
- `lib/` hàm dùng chung, `fakes/` hộp thư và kho mô hình 3D giả.
