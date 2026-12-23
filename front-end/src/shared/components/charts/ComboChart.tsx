import { useComputedColorScheme } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { ChartLegend } from './ChartLegend';
import { CHART_FONT_SIZE, chartInk, niceTicks } from './chart-theme';

export interface ComboSeries {
  name: string;
  color: string;
  data: number[];
}

export interface ComboChartProps {
  categories: string[];
  /** Chuỗi vẽ dạng cột. */
  columns: ComboSeries;
  /** Chuỗi vẽ dạng đường có điểm đánh dấu, chung trục Y với cột. */
  line: ComboSeries;
  height?: number;
  ariaLabel: string;
}

const LEGEND_H = 32;

/** Biểu đồ kết hợp SVG: một chuỗi cột + một chuỗi đường theo cùng danh mục (ví dụ theo ngày). */
export function ComboChart({ categories, columns, line, height = 300, ariaLabel }: ComboChartProps) {
  const { ref, width } = useElementSize();
  const { ink, grid } = chartInk(useComputedColorScheme('light'));
  const chartH = height - LEGEND_H;
  const ticks = niceTicks(Math.max(...columns.data, ...line.data));
  const top = ticks[ticks.length - 1] ?? 1;

  const left = 32;
  const bottom = 24;
  const topPad = 8;
  const plotH = chartH - bottom - topPad;
  const band = categories.length ? (width - left) / categories.length : 0;
  const barW = Math.min(14, band * 0.4);
  const cx = (i: number) => left + band * i + band / 2;
  const y = (v: number) => topPad + (1 - v / top) * plotH;
  // Nhãn trục X thưa dần khi hẹp để không chồng lên nhau (~40px mỗi nhãn).
  const labelEvery = Math.max(1, Math.ceil(40 / Math.max(band, 1)));
  const path = line.data.map((v, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const summary = categories.map((c, i) => `${c}: ${columns.name} ${columns.data[i] ?? 0}, ${line.name} ${line.data[i] ?? 0}`).join('; ');

  return (
    <div ref={ref} data-chart="combo">
      {width > 0 && (
        <svg width={width} height={chartH} role="img" aria-label={`${ariaLabel}. ${summary}`} fontSize={CHART_FONT_SIZE}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width} y1={y(t)} y2={y(t)} stroke={grid} strokeDasharray="4 4" />
              <text x={left - 6} y={y(t)} textAnchor="end" dominantBaseline="central" fill={ink}>{t}</text>
            </g>
          ))}
          {categories.map((c, i) => {
            const v = columns.data[i] ?? 0;
            return (
              <g key={c}>
                <title>{`${c} — ${columns.name}: ${v}, ${line.name}: ${line.data[i] ?? 0}`}</title>
                {/* Vùng trong suốt cả cột danh mục để tooltip hiện khi rê chuột vào bất cứ đâu trong ngày. */}
                <rect x={cx(i) - band / 2} y={topPad} width={band} height={plotH} fill="transparent" />
                <rect x={cx(i) - barW / 2} y={y(v)} width={barW} height={Math.max(0, y(0) - y(v))} rx={Math.min(7, barW / 2)} fill={columns.color} />
                {i % labelEvery === 0 && (
                  <text x={cx(i)} y={chartH - 6} textAnchor="middle" fill={ink}>{c}</text>
                )}
              </g>
            );
          })}
          <path d={path} fill="none" stroke={line.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
          {line.data.map((v, i) => (
            <circle key={categories[i] ?? i} cx={cx(i)} cy={y(v)} r={3} fill="var(--cms-surface, #fff)" stroke={line.color} strokeWidth={2} pointerEvents="none" />
          ))}
        </svg>
      )}
      <ChartLegend
        items={[
          { label: columns.name, color: columns.color },
          { label: line.name, color: line.color, shape: 'line' },
        ]}
      />
    </div>
  );
}
