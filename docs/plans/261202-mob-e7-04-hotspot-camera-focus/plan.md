# MOB-E7-04 · Camera focus cho hotspot trên mobile

Nhánh `feat/mob-e7-04-hotspot-camera-focus` từ `origin/dev` tại `65d45d01837a99475bb3419945529d90900751b1`. WBS giao TV5, P4, 5 SP. Điều kiện nghiệm thu là “Camera lia tới điểm, không chắn” khi visitor chọn authored hotspot. [WBS](../261118-mobile-expo-visitor-app/task-breakdown.md)

## Phụ thuộc đã có trên base

| Phụ thuộc | Bằng chứng | Contract dùng lại |
| --- | --- | --- |
| E6-05 | `50dee625` | `TouchCameraController` sở hữu camera, HUD chuyển input touch và lệnh điều hướng. |
| E6-06 | `17b4a4c3` | Collider gallery, khôi phục vị trí, visibility graph, route và sampler của camera. |
| E7-01 | PR #229, `23825f58` | Story identity, world target và bounds của hiện vật. |
| E7-02 | PR #231, `90d047f6` | Tap qua HUD, raycast marker, tọa độ render và normalization theo asset. |
| E7-03 | PR #233, `65d45d01` | Gallery giữ selection, panel Trước/Tiếp/Đóng, chế độ 2D và callback. |

[PR #229](https://github.com/ailabs26/ailabs-museum/pull/229) · [PR #231](https://github.com/ailabs26/ailabs-museum/pull/231) · [PR #233](https://github.com/ailabs26/ailabs-museum/pull/233) · [Kiến trúc mobile](../../architecture/mobile/README.md)

## Thiết kế

| Web | Tích hợp mobile |
| --- | --- |
| `museumCamera.getExhibitView` | Tách hình học thuần và dùng `Vec3Tuple`. Framing theo bán kính normalized và góc nhỏ hơn của hai nửa FOV. Dùng các mốc phòng, bục, trần và primitive hiện hành. |
| `guidedCameraPath.getGuidedView` | Ưu tiên phía authored target so với model center trong mặt phẳng XZ. Thử vị trí ưu tiên, điểm an toàn gần nhất và 4 vòng × 48 góc. Xếp hạng theo khoảng cách đến vị trí ưu tiên. Từ chối tọa độ ngoài phòng, FOV, aspect và bounds không hợp lệ. |
| `artifactHotspots` | Resolve target qua helper đang có từ display thực tế render. Phòng slotted dùng tâm bục, phòng legacy dùng vị trí tự do. GLB dùng offset/scale và bounds của asset đúng revision. |
| `getGalleryColliders` và navigation | Camera đứng và đi với toàn bộ collider. Đường nhìn XZ chỉ bỏ collider hiện vật đích bằng `exceptId`, giữ bục trống. Dùng visibility graph và sampler hiện có. Nếu view hoặc route trả null, camera giữ pose hiện tại. |
| `MuseumControls` | Controller native dùng một `useFrame`, lấy aspect từ kích thước Canvas và FOV thực của camera. Transition lấy mẫu theo thời gian, kết thúc ở đúng hướng nhìn và đồng bộ yaw/pitch với điều khiển tay. Reduced motion áp dụng đích đã kiểm tra. |

[Web camera](../../../front-end/src/helpers/museumCamera.ts) · [Web guided view](../../../front-end/src/helpers/guidedCameraPath.ts) · [Web camera controls](../../../front-end/src/components/museum/MuseumControls.tsx)

### Vòng đời request

Gallery dùng intent riêng theo identity của thao tác chọn trong 3D. Marker authored và Trước/Tiếp dùng chung handler story, giữ callback hiện có. Story có thể hiển thị trong lúc GLB chờ normalization hoặc tải lỗi. Intent hết hiệu lực khi chọn lại qua thao tác khác, đóng story, đổi hiện vật/phòng, rời scene, vào 2D, đổi revision hoặc điều khiển tay. Khi quay lại 3D, visitor có thể chọn để yêu cầu focus mới. Controller tiêu thụ intent hiện tại từ pose đang chạy và thay thế transition cũ. Tap chọn có thể kết thúc gesture trước khi tạo intent mới.

### An toàn và bàn giao

Đơn vị mét, Y-up, `NavigationVector.y` ứng với world Z. Đường đi là polyline E6 với biên an toàn XZ và giới hạn cao độ. Visibility dùng mô hình collider của web và heuristic chọn phía, nên cần kiểm tra riêng occlusion do hình học GLB trên thiết bị. E7-05 có thể tiếp tục dùng `onHotspotSelected` cho tương tác. E8-01 có thể dùng view và tuyến an toàn cho tour khi xây dựng lịch trình và chuyển động của tour.

Ưu tiên Android dev APK và fixture cục bộ đã dùng cho E7-03. Ghi OS, build, commit, fixture, pose và kết quả theo từng nền tảng. [Ma trận](test-matrix.md)
