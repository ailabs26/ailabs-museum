import { useComputedColorScheme } from '@mantine/core';
import { ChartLegend } from './ChartLegend';
import { chartInk } from './chart-theme';

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/** Đường cung vành khuyên từ góc a0 tới a1 (radian, 0 = 12 giờ, theo chiều kim đồng hồ). */
function arcPath(cx: number, cy: number, r: number, inner: number, a0: number, a1: number): string {
  const p = (radius: number, a: number) => `${(cx + radius * Math.sin(a)).toFixed(2)},${(cy - radius * Math.cos(a)).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r, a0)} A${r},${r} 0 ${large} 1 ${p(r, a1)} L${p(inner, a1)} A${inner},${inner} 0 ${large} 0 ${p(inner, a0)} Z`;
}

/** Biểu đồ donut SVG: tổng ở giữa, chú giải kèm số lượng và phần trăm từng lát. */
export function DonutChart({ slices, height = 300, ariaLabel }: { slices: DonutSlice[]; height?: number; ariaLabel: string }) {
  const { ink } = chartInk(useComputedColorScheme('light'));
  const total = slices.reduce((s, x) => s + x.value, 0);
  const size = Math.max(120, height - 56); // chừa chỗ cho chú giải bên dưới
  const r = size / 2;
  const inner = r * 0.62;
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);

  let angle = 0;
  const arcs = slices.map((slice) => {
    const a0 = angle;
    angle += total ? (slice.value / total) * Math.PI * 2 : 0;
    return { ...slice, a0, a1: angle };
  });

  return (
    <div data-chart="donut">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width="100%"
        height={size}
        role="img"
        aria-label={`${ariaLabel}: ${slices.map((s) => `${s.label} ${s.value} (${pct(s.value)}%)`).join(', ')}`}
      >
        {arcs.map((a) =>
          a.a1 - a.a0 >= Math.PI * 2 - 1e-6 ? (
            // Một lát chiếm trọn vòng: path cung không vẽ được góc 360°, dùng vành tròn.
            <circle key={a.label} cx={r} cy={r} r={(r + inner) / 2} fill="none" stroke={a.color} strokeWidth={r - inner}>
              <title>{`${a.label}: ${a.value} (100%)`}</title>
            </circle>
          ) : a.a1 > a.a0 ? (
            <path key={a.label} d={arcPath(r, r, r, inner, a.a0, a.a1)} fill={a.color}>
              <title>{`${a.label}: ${a.value} (${pct(a.value)}%)`}</title>
            </path>
          ) : null,
        )}
        <text x={r} y={r} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize={26} fontWeight={700}>
          {total}
        </text>
      </svg>
      <ChartLegend items={slices.map((s) => ({ label: s.label, color: s.color, detail: `${s.value} (${pct(s.value)}%)` }))} />
    </div>
  );
}
