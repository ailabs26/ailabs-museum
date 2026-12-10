import { useComputedColorScheme } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { CHART_FONT_SIZE, chartInk, clipLabel, niceTicks } from './chart-theme';

export interface BarDatum {
  label: string;
  value: number;
  color: string;
}

export interface BarChartProps {
  data: BarDatum[];
  /** `horizontal`: nhãn bên trái, thanh nằm ngang (hợp nhãn dài như tên phòng). */
  orientation?: 'horizontal' | 'vertical';
  height?: number;
  ariaLabel: string;
}

/** Biểu đồ cột SVG (ngang/đứng), mỗi cột một màu, có số liệu trên cột và lưới mờ. */
export function BarChart({ data, orientation = 'vertical', height = 300, ariaLabel }: BarChartProps) {
  const { ref, width } = useElementSize();
  const { ink, grid } = chartInk(useComputedColorScheme('light'));
  const ticks = niceTicks(Math.max(...data.map((d) => d.value)));
  const top = ticks[ticks.length - 1] ?? 1;
  const label = `${ariaLabel}: ${data.map((d) => `${d.label} ${d.value}`).join(', ')}`;

  return (
    <div ref={ref} data-chart="bar">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label} fontSize={CHART_FONT_SIZE}>
          {orientation === 'horizontal'
            ? renderHorizontal(data, width, height, ticks, top, ink, grid)
            : renderVertical(data, width, height, ticks, top, ink, grid)}
        </svg>
      )}
    </div>
  );
}

function renderHorizontal(data: BarDatum[], width: number, height: number, ticks: number[], top: number, ink: string, grid: string) {
  const labelW = Math.min(160, Math.round(width * 0.35));
  const left = labelW + 8;
  const right = 32; // chỗ cho số liệu ở cuối thanh
  const bottom = 20;
  const plotW = Math.max(1, width - left - right);
  const band = (height - bottom) / data.length;
  const barH = Math.min(36, band * 0.6);
  const x = (v: number) => left + (v / top) * plotW;
  const maxChars = Math.max(4, Math.floor(labelW / 7));

  return (
    <>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={0} y2={height - bottom} stroke={grid} strokeDasharray="4 4" />
          <text x={x(t)} y={height - 4} textAnchor="middle" fill={ink}>{t}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const cy = band * i + band / 2;
        return (
          <g key={d.label}>
            <title>{`${d.label}: ${d.value}`}</title>
            <text x={labelW} y={cy} textAnchor="end" dominantBaseline="central" fill={ink}>{clipLabel(d.label, maxChars)}</text>
            <rect x={left} y={cy - barH / 2} width={Math.max(0, x(d.value) - left)} height={barH} rx={4} fill={d.color} />
            <text x={x(d.value) + 6} y={cy} dominantBaseline="central" fill={ink} fontWeight={600}>{d.value}</text>
          </g>
        );
      })}
    </>
  );
}

function renderVertical(data: BarDatum[], width: number, height: number, ticks: number[], top: number, ink: string, grid: string) {
  const left = 32;
  const bottom = 24;
  const topPad = 18; // chỗ cho số liệu trên đỉnh cột
  const plotH = height - bottom - topPad;
  const band = (width - left) / data.length;
  const barW = Math.min(56, band * 0.5);
  const y = (v: number) => topPad + (1 - v / top) * plotH;
  const maxChars = Math.max(4, Math.floor(band / 7));

  return (
    <>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={width} y1={y(t)} y2={y(t)} stroke={grid} strokeDasharray="4 4" />
          <text x={left - 6} y={y(t)} textAnchor="end" dominantBaseline="central" fill={ink}>{t}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const cx = left + band * i + band / 2;
        return (
          <g key={d.label}>
            <title>{`${d.label}: ${d.value}`}</title>
            <rect x={cx - barW / 2} y={y(d.value)} width={barW} height={Math.max(0, y(0) - y(d.value))} rx={4} fill={d.color} />
            <text x={cx} y={y(d.value) - 5} textAnchor="middle" fill={ink} fontWeight={600}>{d.value}</text>
            <text x={cx} y={height - 6} textAnchor="middle" fill={ink}>{clipLabel(d.label, maxChars)}</text>
          </g>
        );
      })}
    </>
  );
}
