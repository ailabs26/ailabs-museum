# MOB-E7-03 — Commit plan

| Thứ tự | Thay đổi độc lập | Kiểm chứng trước commit |
| --- | --- | --- |
| 1 | Audit phụ thuộc và thiết kế | Base SHA, merge history, source contracts, diff check |
| 2 | Ma trận và kế hoạch commit | Đối chiếu WBS, AC, CI và diff check |
| 3 | Nội dung, điều hướng và bố cục panel điều khiển từ bên ngoài | Test component, typecheck, lint |
| 4 | Thông báo tiến độ theo nền tảng | Test Android/iOS, cập nhật và bỏ qua rerender, typecheck, lint |
| 5 | Nối panel vào selection của Gallery | Test luồng 3D/2D, marker active, đóng, callbacks, typecheck, lint |
| 6 | Hồi quy vòng đời dữ liệu và model có độ trễ | Test tích hợp refetch, room, mode và GLB |
| 7 | Sửa bố cục hẹp và font lớn theo phát hiện trên Android | LDPlayer 600 × 960 px, font 150%, test gallery/HUD, typecheck, lint |
| 8 | Kết quả quality gates, native QA và ledger | Review toàn bộ diff, status và log từ base |

Stage từng file hoặc hunk theo nhóm. Mỗi commit code đi cùng kiểm chứng cần thiết để đứng độc lập và build được. Giữ lịch sử một nhánh, một PR vào `dev`, tối đa 30 commit. SHA của commit ghi kết quả cuối được ghi trong bàn giao.
