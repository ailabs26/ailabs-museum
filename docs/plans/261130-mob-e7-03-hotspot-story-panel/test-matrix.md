# MOB-E7-03 — Ma trận kiểm thử

| Phạm vi | Kịch bản | Kiểm chứng |
| --- | --- | --- |
| E7-01 | Tọa độ authored/fallback, resolver qua refetch và ID không hợp lệ | Baseline và suites `hotspotStory`, `artifactHotspots` |
| Panel | Tiêu đề, tên hiện vật, nhãn dự phòng, body rỗng/whitespace, xuống dòng và nội dung dài | RNTL với component thật và theme |
| Điều hướng và tiến độ | Điểm đầu/giữa/cuối, điểm duy nhất, đúng thứ tự authored, nút disabled không dispatch, không wrap | RNTL theo role/state; integration với `mapRoomDisplays` |
| Android và iOS | Thông báo mở/đổi điểm và thay đổi tiến độ/label; không lặp khi body, model hoặc theme đổi; heading, nút, disabled | RNTL kiểm tra live region và iOS API; nghe thử riêng TalkBack và VoiceOver khi khả dụng |
| Gallery | Tap marker qua HUD/raycast, prev/next, highlight, 2D, cùng ID ở hiện vật khác, default marker, đóng giữ hiện vật và AR | Gallery integration với mapper và raycast thực |
| Vòng đời | Đổi room, refetch sửa nội dung/thứ tự/số lượng, xóa hotspot/exhibit, 3D↔2D, rời màn hình | Gallery integration với component thật |
| Model/camera | Loading → ready/error; model và viewport giữ vòng đời khi duyệt story; drag, pinch, joystick, reset, alpha mask | Gallery integration, suites picking/HUD/camera/AR, Android fixture |
| Bố cục | Màn hình nhỏ/lớn, font scaling, light/dark, safe area, cuộn body dài, thao tác ngoài panel | Native QA dùng fixture nhiều điểm và một điểm |
| CI | Typecheck, lint, full Jest, Android/iOS Hermes ≤ 4.194.304 byte | Lệnh từ `mobile/` và review diff |
