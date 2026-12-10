import { useId } from 'react';

const WIDTH = 120;

/** Biểu đồ sparkline tí hon cho thẻ số liệu (không trục, không lưới), vẽ bằng SVG. */
export function Sparkline({ data, color, height = 36 }: { data: number[]; color: string; height?: number }) {
  const gradientId = useId();
  if (!data.length || data.every((v) => v === 0)) return null;

  const max = Math.max(...data);
  const pad = 2; // chừa chỗ cho nét vẽ 2px không bị cắt ở đỉnh/đáy
  const x = (i: number) => (data.length === 1 ? WIDTH / 2 : (i / (data.length - 1)) * WIDTH);
  const y = (v: number) => pad + (1 - v / max) * (height - pad * 2);
  const line = data.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(data.length - 1).toFixed(1)},${height} L${x(0).toFixed(1)},${height} Z`;

  return (
    <svg
      data-chart="sparkline"
      viewBox={`0 0 ${WIDTH} ${height}`}
      preserveAspectRatio="none"
      width="100%"
      height={height}
      role="img"
      aria-label={`Xu hướng: ${data.join(', ')}`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
