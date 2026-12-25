/**
 * Quang học kính lắp điện thoại (loại Cardboard v2). Đơn vị là mét; "tan" là tang của góc nhìn tính từ
 * trục thấu kính. App khóa màn hình dọc: trục y của màn hình là cạnh dài, nửa trên là mắt nằm phía trên.
 */
export const VR_LENS = {
  /** Khoảng cách hai tâm thấu kính, cũng dùng làm khoảng cách hai mắt trong phòng. */
  separation: 0.064,
  screenToLens: 0.039,
  k1: 0.34,
  k2: 0.55,
  /** Tang của nửa góc nhìn lớn nhất qua thấu kính (60°). */
  maxTan: Math.sqrt(3),
} as const;

const METERS_PER_DP = 0.0254 / 160;

export interface VrScreen {
  /** Cạnh ngắn và cạnh dài của vùng vẽ, mét. */
  short: number;
  long: number;
}

export interface VrOptics extends VrScreen {
  /** Tầm nhìn từ tâm thấu kính tới bốn phía, tính bằng tang góc nhìn sau khi qua thấu kính. */
  side: number;
  inner: number;
  outer: number;
}

/** Android và iOS đều quy đổi xấp xỉ 160 dp cho một inch, đủ gần để đặt tâm thấu kính. */
export function screenFromDp(width: number, height: number): VrScreen {
  return { short: Math.min(width, height) * METERS_PER_DP, long: Math.max(width, height) * METERS_PER_DP };
}

export function metersToDp(meters: number): number {
  return meters / METERS_PER_DP;
}

/** Thấu kính phóng to phần rìa: tia ở `tan` trên màn hình tới mắt ở góc lớn hơn. */
export function distortTan(tan: number): number {
  const r2 = tan * tan;
  return tan * (1 + r2 * (VR_LENS.k1 + r2 * VR_LENS.k2));
}

export function getVrOptics(screen: VrScreen): VrOptics {
  const half = VR_LENS.separation / 2;
  const reach = (meters: number) => Math.min(VR_LENS.maxTan, distortTan(Math.max(0.005, meters) / VR_LENS.screenToLens));
  return {
    ...screen,
    side: reach(screen.short / 2),
    inner: reach(Math.min(half, screen.long / 4)),
    outer: reach(screen.long / 2 - half),
  };
}
