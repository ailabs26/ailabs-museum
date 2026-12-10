/**
 * Màu nền dùng chung cho mọi biểu đồ SVG của Dashboard: chữ/trục (ink) và lưới mờ (grid)
 * theo theme sáng/tối, để các biểu đồ đồng nhất và lưới luôn "lùi" sau dữ liệu.
 */
export function chartInk(scheme: 'light' | 'dark'): { ink: string; grid: string } {
  return scheme === 'dark' ? { ink: '#c3c2b7', grid: '#2e2e2c' } : { ink: '#52514e', grid: '#ececec' };
}

/** Giá trị trục "đẹp" (1/2/5 × 10^n) phủ được `max`, kèm các vạch chia từ 0. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  return ticks;
}

/** Cắt nhãn dài để vừa trục; nhãn đầy đủ vẫn có trong <title> của phần tử. */
export function clipLabel(label: string, max: number): string {
  return label.length > max ? `${label.slice(0, Math.max(1, max - 1))}…` : label;
}

/** Font chung cho chữ trong biểu đồ (kế thừa font app). */
export const CHART_FONT_SIZE = 12;
