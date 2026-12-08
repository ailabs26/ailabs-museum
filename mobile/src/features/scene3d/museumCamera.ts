import { isDisplayOutsideRoom } from './gallerySlots';
import type { Vec3Tuple } from './museumNavigation';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from './museumTypes';

/**
 * Khung ngắm camera cho hiện vật — port từ `front-end/src/helpers/museumCamera.ts`.
 * Dùng chung cho camera focus hotspot (MOB-E7-04) và guided tour (MOB-E8-01).
 */
export interface MuseumCameraView {
  target: Vec3Tuple;
  position: Vec3Tuple;
}

export interface ModelFocusBounds {
  center: Vec3Tuple;
  radius: number;
}

export const CAMERA_ORBIT_MARGIN = 0.41;
const WALL_FOCUS_MARGIN = 0.4;
export const CAMERA_MIN_POLAR = 1.25;
export const CAMERA_MAX_POLAR = 1.55;

/** Khoảng cách để bao hình lọt vào cả chiều dọc lẫn chiều ngang của viewport. */
export function getCameraFramingDistance(radius: number, aspect: number, fov: number): number {
  if (
    !Number.isFinite(radius) ||
    radius <= 0 ||
    !Number.isFinite(aspect) ||
    aspect <= 0 ||
    !Number.isFinite(fov) ||
    fov <= 0 ||
    fov >= 180
  ) {
    return NaN;
  }
  const verticalHalfFov = (fov * Math.PI) / 360;
  const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * aspect);
  const effectiveHalfFov = Math.min(verticalHalfFov, horizontalHalfFov);
  if (effectiveHalfFov <= 0) return NaN;
  return (radius * 1.15) / Math.sin(effectiveHalfFov);
}

/** Bán kính quỹ đạo lớn nhất để camera xoay trọn vòng mà không chạm tường/trần. */
export function getOrbitLimit(target: Vec3Tuple): number {
  if (!target.every(Number.isFinite)) return 0;
  return Math.max(
    0,
    Math.min(
      6,
      MUSEUM_ROOM_SIZE.width / 2 - WALL_FOCUS_MARGIN - Math.abs(target[0]),
      MUSEUM_ROOM_SIZE.depth / 2 - WALL_FOCUS_MARGIN - Math.abs(target[2]),
      (MUSEUM_ROOM_SIZE.height - WALL_FOCUS_MARGIN - target[1]) / Math.cos(CAMERA_MIN_POLAR),
    ),
  );
}

/** Bí danh chuẩn theo contract MOB-E8-01 cho giới hạn quỹ đạo ngắm hiện vật. */
export const getExhibitOrbitLimit = getOrbitLimit;

/** Điểm nhìn mặc định theo hình học web, trước các kiểm tra va chạm và tầm nhìn. */
export function getExhibitView(
  display: MuseumDisplay,
  bounds?: ModelFocusBounds,
  aspect = 1.7,
  fov = 60,
): MuseumCameraView | null {
  if (
    !display.position.every(Number.isFinite) ||
    display.isOutsideRoom ||
    isDisplayOutsideRoom(display) ||
    !Number.isFinite(aspect) ||
    aspect <= 0 ||
    !Number.isFinite(fov) ||
    fov <= 0 ||
    fov >= 180
  ) {
    return null;
  }

  if (bounds) {
    const { center, radius } = bounds;
    if (!center.every(Number.isFinite) || !Number.isFinite(radius) || radius <= 0) return null;
    const distance = getCameraFramingDistance(radius, aspect, fov);
    if (!Number.isFinite(distance)) return null;

    const target: Vec3Tuple = [center[0], center[1], center[2]];
    const length = Math.hypot(target[0], target[2]);
    const dx = length ? -target[0] / length : 0;
    const dz = length ? -target[2] / length : 1;
    const offset = distance / Math.hypot(dx, 0.18, dz);
    const limitX = MUSEUM_ROOM_SIZE.width / 2 - CAMERA_ORBIT_MARGIN;
    const limitZ = MUSEUM_ROOM_SIZE.depth / 2 - CAMERA_ORBIT_MARGIN;
    return {
      target,
      position: [
        Math.max(-limitX, Math.min(limitX, target[0] + dx * offset)),
        Math.max(
          CAMERA_ORBIT_MARGIN,
          Math.min(MUSEUM_ROOM_SIZE.height - CAMERA_ORBIT_MARGIN, target[1] + 0.18 * offset),
        ),
        Math.max(-limitZ, Math.min(limitZ, target[2] + dz * offset)),
      ],
    };
  }

  return getPrimitiveExhibitView(display);
}

/** Hình học quỹ đạo khi chưa có model bounds xác thực. */
export function getPrimitiveExhibitView(display: MuseumDisplay): MuseumCameraView {
  const [x, y, z] = display.position;
  const target: Vec3Tuple = [
    Math.max(-4.1, Math.min(4.1, x)),
    Math.min(3.2, y + (display.shape === 'torus' ? 2.16 : 1.73)),
    Math.max(-5.1, Math.min(5.1, z)),
  ];
  const radius = Math.min(3.4, getOrbitLimit(target));
  const length = Math.hypot(target[0], target[2]);
  const horizontal = radius * Math.sin(1.35);
  return {
    target,
    position: [
      target[0] + (length ? -target[0] / length : 0) * horizontal,
      target[1] + radius * Math.cos(1.35),
      target[2] + (length ? -target[2] / length : 1) * horizontal,
    ],
  };
}
