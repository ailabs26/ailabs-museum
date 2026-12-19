# Task: Thay ApexCharts bằng biểu đồ SVG tự vẽ

Người phụ trách: Nguyễn Văn Thắng. Nhánh `perf/fe-svg-charts`.

## Bối cảnh

Dashboard admin chỉ có 4 biểu đồ đơn giản (donut, cột ngang, cột đứng, cột + đường) và 2 sparkline, nhưng phải tải
chunk `react-apexcharts` 544 kB (gzip 143,8 kB) — chunk nặng thứ hai của khu admin. Không cần zoom/pan/export.

## Thay đổi

- `shared/components/charts/`: thêm `DonutChart`, `BarChart` (ngang/đứng), `ComboChart`, `ChartLegend`; viết lại
  `Sparkline` bằng SVG. Rộng theo khung (`useElementSize`), màu theo `palette.ts` + `chartInk(scheme)` sáng/tối.
- `ChartCard` thành khung thuần (tiêu đề, skeleton, trạng thái trống) nhận biểu đồ qua `children`.
- `chart-theme.ts`: bỏ `baseChartOptions`; thêm `chartInk`, `niceTicks` (trục 1/2/5 × 10ⁿ), `clipLabel`.
- Truy cập: mỗi biểu đồ `role="img"` + `aria-label` liệt kê số liệu; từng cột/lát có `<title>` (tooltip trình duyệt);
  donut hiện tổng ở giữa, chú giải kèm số lượng và %.
- Gỡ `apexcharts`, `react-apexcharts` khỏi `package.json`.
- E2E `museum-startup.spec.ts`: bỏ test chặn chunk ApexCharts (không còn chunk riêng); test dashboard đếm `[data-chart]`
  và kiểm tra `aria-label` của biểu đồ.

## Kết quả đo (build production)

| | Trước | Sau |
|---|---|---|
| `react-apexcharts` chunk | 544 kB (gzip 143,8 kB) | — |
| `DashboardPage` chunk | 8,3 kB (gzip 3,6 kB) | 13,1 kB (gzip 5,3 kB) |

## Kiểm chứng ngày 10/12/2026

- typecheck, lint đạt; vitest 449/449 (thêm 5 test `chart-theme.test.ts`).
- Playwright `museum-startup.spec.ts`: đạt (test đo bundle chỉ chạy với `PLAYWRIGHT_PREVIEW=1`).
- Chụp Dashboard sáng/tối (1440 px) và di động (390 px) với dữ liệu nhiều nhóm, nhãn phòng dài: hiển thị đúng.
