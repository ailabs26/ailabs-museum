# Luồng chung: cả nhóm làm cùng lúc

Dùng **một** môi trường chung. Thành ghi kết quả, mỗi người một vai. Làm sau khi bốn file riêng không còn lỗi Nghiêm trọng.

| Vai | Người |
| --- | --- |
| Editor | Quang |
| Moderator | Tiến |
| Khách web và 3D | Thi |
| Khách mobile | Thắng |
| Admin, ghi kết quả | Thành |

| # | Ai | Làm gì | Mọi người kiểm tra | KQ |
| --- | --- | --- | --- | --- |
| 1 | Editor | Upload ảnh, GLB, MP3, VTT; điền đủ quyền sử dụng | Admin: audit có ghi | |
| 2 | Editor | Tạo `QA-Chung-Trống đồng`, 2 hotspot, gửi duyệt | Khách: **chưa** thấy ở đâu | |
| 3 | Moderator | Từ chối: `Sai niên đại` | Editor: có thông báo và thấy lý do | |
| 4 | Editor | Sửa, gửi lại | Moderator: so sánh thấy đúng chỗ sửa | |
| 5 | Moderator | Xuất bản | Khách web: có ở bộ sưu tập, tìm kiếm, phòng 3D | |
| 6 | Admin | In QR hiện vật | Khách mobile: quét, mở đúng hiện vật | |
| 7 | Khách web | Nghe audio, mở hotspot, chạy tour | Nội dung giống mobile | |
| 8 | Admin | Hỏi trợ lý AI về hiện vật mới (lập lại chỉ mục nếu cần, ghi rõ có phải làm tay không) | Trả lời đúng, có nguồn | |
| 9 | Admin | Gửi bản tin | Email có hiện vật mới, link mở đúng | |
| 10 | Khách mobile | Gửi báo cáo sai nội dung | Moderator: nhận báo cáo đúng hiện vật | |
| 11 | Moderator | Ẩn hiện vật, đóng báo cáo | Web, 3D, mobile (làm mới), QR, link cũ: **không còn** | |
| 12 | Admin | Hỏi lại trợ lý AI về hiện vật đã ẩn | Không còn trả lời từ nội dung đã ẩn; nếu còn, ghi sau bao lâu thì hết | |
| 13 | Moderator | Bỏ ẩn | Mọi nơi hiện lại đúng bản cũ | |
| 14 | Admin | Mở audit | Đủ bước 1 đến 13 của phía quản trị, đúng người và giờ | |

## Điều kiện cho phát hành

- Không còn lỗi Nghiêm trọng; lỗi Cao đã sửa hoặc nhóm đồng ý hoãn, có ghi lý do.
- Bước 1 đến 14 đều `PASS` trên cùng một commit.
- Mọi ca `BLOCKED` có lý do và người chịu trách nhiệm.
- Lỗi đã sửa được **người báo lỗi** test lại.
- Test tự động đạt trên commit đó: `npm test` ở `back-end/`; `npm run test:unit` và `npm test` ở `front-end/`; `npm test` ở `mobile/`.
