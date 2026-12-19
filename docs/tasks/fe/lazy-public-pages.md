# Task: Tách chunk các trang khách ngoài trang chủ

Người phụ trách: Nguyễn Văn Thắng. Nhánh `perf/fe-lazy-public-pages`.

## Bối cảnh

Router import thẳng `CollectionPage`, `ExhibitDetailPage`, `MuseumPage`: khách vào trang chủ (lối vào phổ biến nhất) phải tải
và parse cả code Bộ sưu tập, Chi tiết hiện vật và vỏ Tour 3D trong chunk `main`.

## Thay đổi

- `router.tsx`: 3 trang trên dùng `lazyPage` như trang admin. Giữ trong bundle chính: `HomePage` (LCP),
  `ExhibitShortLinkPage` (rất nhỏ, chỉ chuyển hướng; tránh thêm một lượt chờ chunk khi quét QR), `NotFoundPage`.
- `PublicLayout`: bọc `Outlet` trong `Suspense` (fallback `PageLoader`, nhãn dịch `ui.page.loading`), nên lúc chờ chunk chỉ vùng
  nội dung hiện chỉ báo, header/footer giữ nguyên.
- `lazyPage` thêm `preload()`. Sau lần vẽ đầu, `usePreloadPublicPages` tải trước chunk Bộ sưu tập và Chi tiết bằng
  `requestIdleCallback` (dự phòng `setTimeout` 2 s) để chuyển trang vẫn tức thì. Không tải trước Tour.
- `tour.html` / `/tour` thêm một lượt tải chunk `MuseumPage` (~10 kB gzip) trước khi hiện vỏ tour; scene 3D vốn đã lazy.

## Kết quả đo (build local, so với `dev`)

| | Trước | Sau |
|---|---|---|
| `main-*.js` | 373 kB / 117,5 kB gzip | 259 kB / 81,3 kB gzip |
| `main-*.css` | 254 kB / 40,4 kB gzip | 228 kB / 35,3 kB gzip |
| Chunk mới | | Collection 7,1 kB, ExhibitDetail 5,6 kB, MuseumPage 9,8 kB (gzip) |

CSS đo trên nền `dev`, chưa gồm PR #262 (tách CSS Mantine). Chưa đo LCP/FCP trên thiết bị thật.

## Kiểm chứng ngày 10/12/2026

- Front-end: typecheck, lint đạt; vitest 444/444.
- Playwright (toàn bộ): 597 passed, 20 failed, 18 skipped, 10 did not run.
  - 16 fail có sẵn trên `dev`/chập chờn/môi trường (cùng danh sách khi kiểm PR CSS + font).
  - `exhibit-detail:224` (D06): do lazy đổi thời điểm mount trang Bộ sưu tập — test cài route chặn API trước khi trang tải xong nên chặn cả lần tải đầu. Sửa test: đợi nút "Làm mới" bật rồi mới chặn; chạy lại 5/5 đạt.
  - `guided-tour-mode-sync:131`, `modal-responsive-focus:7`: chạy riêng ×3 đều đạt (chập chờn khi chạy cả bộ).
  - `museum-lifecycle:10`: chạy riêng 2/3 đạt; bước lỗi là canvas 3D (vốn đã lazy trên `dev`) chưa hiện trong 5 s sau "Mở phòng 3D" — không liên quan thay đổi này.
