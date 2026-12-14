# Ảnh nghiệm thu AURA Phase 2

[Báo cáo chính](../grand-gallery.md) · [Ma trận bố cục](matrix.md)

Ảnh chụp từ ứng dụng ở 1440 × 810, trừ hai ảnh dọc 390 × 844. Cột trước và sau dùng Home tương ứng. Các góc tổng thể, trần, tường và khung treo dùng camera kiểm tra trong cùng cảnh. Các ảnh chọn, tour, tìm kiếm và catalogue dùng giao diện thật. Không có hiện vật tại phòng hàng không nên hai ảnh cận là bục trống. Các vật thể đơn sắc trong phòng quân sự và một phần phòng lịch sử là hình minh họa của dữ liệu công bố.

| Phòng | Trước | Sau | Giữa phòng | Mặt bằng | Trái | Phải | Vách cuối | Trần | Cận chính | Cận phụ | Lối đi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Quân sự | [Home](0-before.jpg) | [Home](0-entrance.jpg) | [Tổng thể](0-overview.jpg) | [Từ cao](0-layout.jpg) | [Trái](0-left.jpg) | [Phải](0-right.jpg) | [AURA](0-focal.jpg) | [Trần](0-ceiling.jpg) | [Chính](0-hero.jpg) | [Phụ](0-secondary.jpg) | [Lối đi](0-walk.jpg) |
| Hàng không | [Home](1-before.jpg) | [Home](1-entrance.jpg) | [Tổng thể](1-overview.jpg) | [Từ cao](1-layout.jpg) | [Trái](1-left.jpg) | [Phải](1-right.jpg) | [AURA](1-focal.jpg) | [Trần](1-ceiling.jpg) | [Chính](1-hero.jpg) | [Phụ](1-secondary.jpg) | [Lối đi](1-walk.jpg) |
| Bộ sưu tập 3D | [Home](2-before.jpg) | [Home](2-entrance.jpg) | [Tổng thể](2-overview.jpg) | [Từ cao](2-layout.jpg) | [Trái](2-left.jpg) | [Phải](2-right.jpg) | [AURA](2-focal.jpg) | [Trần](2-ceiling.jpg) | [Chính](2-hero.jpg) | [Phụ](2-secondary.jpg) | [Lối đi](2-walk.jpg) |
| Không gian | [Home](3-before.jpg) | [Home](3-entrance.jpg) | [Tổng thể](3-overview.jpg) | [Từ cao](3-layout.jpg) | [Trái](3-left.jpg) | [Phải](3-right.jpg) | [AURA](3-focal.jpg) | [Trần](3-ceiling.jpg) | [Chính](3-hero.jpg) | [Phụ](3-secondary.jpg) | [Lối đi](3-walk.jpg) |
| Lịch sử | [Home](4-before.jpg) | [Home](4-entrance.jpg) | [Tổng thể](4-overview.jpg) | [Từ cao](4-layout.jpg) | [Trái](4-left.jpg) | [Phải](4-right.jpg) | [AURA](4-focal.jpg) | [Trần](4-ceiling.jpg) | [Chính](4-hero.jpg) | [Phụ](4-secondary.jpg) | [Lối đi](4-walk.jpg) |
| Nghệ thuật | [Home](5-before.jpg) | [Home](5-entrance.jpg) | [Tổng thể](5-overview.jpg) | [Từ cao](5-layout.jpg) | [Trái](5-left.jpg) | [Phải](5-right.jpg) | [AURA](5-focal.jpg) | [Trần](5-ceiling.jpg) | [Chính](5-hero.jpg) | [Phụ](5-secondary.jpg) | [Lối đi](5-walk.jpg) |

## Trưng bày trên cao

| Mô hình | Toàn cảnh | Gối đỡ | Từ dưới | Bên hông | Tour | Chọn và marker | Khoảng trống |
|---|---|---|---|---|---|---|---|
| ISS | [Toàn cảnh](3-iss-full.jpg) | [Dầm và cáp](3-iss-support.jpg) | [Mặt dưới](3-iss-under.jpg) | [Cạnh](3-iss-side.jpg) | [Tour](3-iss-guide.jpg) | [Chọn](3-iss-selected.jpg) | [Đáy](3-iss-clearance.jpg) |
| James Webb | [Toàn cảnh](3-webb-full.jpg) | [Dầm và cáp](3-webb-support.jpg) | [Mặt dưới](3-webb-under.jpg) | [Cạnh](3-webb-side.jpg) | [Tour](3-webb-guide.jpg) | [Chọn](3-webb-selected.jpg) | [Đáy](3-webb-clearance.jpg) |

Hai hiện vật có marker mặc định. Không có tọa độ hotspot do tác giả cung cấp. Độ cao trong ảnh phối cảnh chỉ mang tính minh họa, xem số đo đỉnh GLB trong [presentation.json](presentation.json).

## Giao diện và lỗi

- [HUD, sơ đồ và thanh chọn có dấu hướng lên](3-entrance.jpg) · [Điện thoại](5-mobile.jpg) · [Tour dọc](3-mobile.jpg).
- [Danh mục](2-catalogue.jpg) · [Tìm kiếm](2-search.jpg) · [Tour](2-guide.jpg) · [Đang tải](3-loading.jpg).
- Playwright trả 404 cho GLB ISS và các ảnh media trong riêng lượt kiểm tra này. Xem [trạng thái lỗi](3-failure.jpg), [chọn ISS khi lỗi](3-failure-selected.jpg) và [tranh dự phòng khi ảnh không tải được](3-wall-failure.jpg). Sáu GLB còn lại được tải từ API.
