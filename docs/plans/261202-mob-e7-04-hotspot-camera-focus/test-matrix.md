# Ma trận kiểm chứng MOB-E7-04

| Nhóm | Bằng chứng tự động cần có |
| --- | --- |
| Hình học | Side authored, near-center fallback, normalized bounds, primitive, portrait/landscape, FOV, chiều cao và các input không hợp lệ. |
| Đường nhìn | Preferred, alternative, mọi view bị chắn, bố cục slotted/legacy, bục trống và loại trừ đúng collider đích. |
| Đường đi | Direct, vòng qua một hoặc nhiều bục, start/destination không an toàn, đích unreachable, điểm đầu trùng điểm cuối, đoạn rất ngắn. Xác nhận từng segment và mẫu vị trí. |
| Controller | Camera và hướng nhìn cuối tại 30/60/120 FPS, yaw/pitch sau focus, delta lớn, reduced motion, đổi aspect, gesture và lệnh tay, thay thế/cancel request và cleanup. |
| Gallery | Marker authored so với mặc định, Trước/Tiếp, trùng hotspot ID, GLB chờ/ready/lỗi và revision, refetch, 2D, room, callback và tài nguyên model/Canvas. |
| Hồi quy | Helper E7-01, marker/raycast alpha E7-02, panel và thông báo E7-03, E6 exhibit focus, AR, GLB loader và quality. |

| Nhóm native | Cách kiểm tra trên fixture |
| --- | --- |
| Framing và tuyến | Từ vị trí bắt đầu phòng, chọn điểm mặt trước và dùng panel đi tới điểm mặt sau. Quan sát camera đi quanh bục, hiện vật đích và tường. Kiểm tra bục trống, view bị vật cản chắn và không có view. |
| Quyền điều khiển | Trong lúc focus, thử drag, pinch, joystick, reset, Trước/Tiếp liên tiếp và đóng story. Kiểm tra rời phòng hoặc đưa app xuống nền. |
| Fallback | Dùng marker mặc định, nút Đến gần, 2D rồi 3D và GLB tải chậm/lỗi. Xác nhận story còn đọc được. |
| Hiển thị | Thử reduced motion, chữ lớn, viewport nhỏ và hai tầng Thấp/Cân bằng. Ghi riêng thiết bị, OS, build, SHA, fixture, kết quả và ảnh/video nếu có. |

Chạy typecheck, lint, Jest theo nhóm, full Jest trong `src app`, Hermes Android/iOS và diff check. So với baseline từ đúng SHA và ghi rõ test fixture skip.
