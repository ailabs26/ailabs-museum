import { isDisplayOutsideRoom } from './gallerySlots';
import type { Vec3Tuple } from './museumNavigation';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from './museumTypes';

/**
 * Khung ngắm camera cho một hiện vật — port 1:1 từ `front-end/src/helpers/museumCamera.ts`
 * (MOB-E8-01). Dùng chung cho guided tour và camera focus hotspot (MOB-E7-04).
 */
export interface MuseumCameraView {
  target: Vec3Tuple;
  position: Vec3Tuple;
}

/** Hình cầu bao của model đã chuẩn hóa (tọa độ thế giới, mét). */
export interface ModelFocusBounds {
  center: Vec3Tuple;
  radius: number;
}

export const CAMERA_MIN_POLAR = 1.25;
export const CAMERA_MAX_POLAR = 1.55;
const WALL_MARGIN = 0.4;

/** Bán kính quỹ đạo lớn nhất để camera xoay trọn vòng mà không chạm tường/trần. */
export function getOrbitLimit(target: Vec3Tuple): number {
  return Math.min(
    6,
    MUSEUM_ROOM_SIZE.width / 2 - WALL_MARGIN - Math.abs(target[0]),
    MUSEUM_ROOM_SIZE.depth / 2 - WALL_MARGIN - Math.abs(target[2]),
    (MUSEUM_ROOM_SIZE.height - WALL_MARGIN - target[1]) / Math.cos(CAMERA_MIN_POLAR),
  );
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/**
 * Điểm đứng + điểm nhìn mặc định cho hiện vật. Có `bounds` thì khung theo kích thước thật của
 * model; không có thì dùng neo quỹ đạo thu vào trong phòng (không dời tọa độ CMS).
 */
export function getExhibitView(
  display: MuseumDisplay,
  bounds?: ModelFocusBounds,
  aspect = 1.7,
  fov = 60,
): MuseumCameraView | null {
  if (display.isOutsideRoom || isDisplayOutsideRoom(display)) return null;
  if (bounds) {
    const target = bounds.center;
    const halfFov = Math.min(
      (fov * Math.PI) / 360,
      Math.atan(Math.tan((fov * Math.PI) / 360) * aspect),
    );
    const distance = (bounds.radius * 1.15) / Math.sin(halfFov);
    const length = Math.hypot(target[0], target[2]);
    const direction: Vec3Tuple = [
      length ? -target[0] / length : 0,
      0.18,
      length ? -target[2] / length : 1,
    ];
    const directionLength = Math.hypot(...direction);
    const position = target.map(
      (value, index) => value + (direction[index]! / directionLength) * distance,
    ) as Vec3Tuple;
    return {
      target,
      position: [
        clamp(position[0], -6.59, 6.59),
        clamp(position[1], 0.41, 4.59),
        clamp(position[2], -7.59, 7.59),
      ],
    };
  }
  const [x, y, z] = display.position;
  const target: Vec3Tuple = [
    clamp(x, -4.1, 4.1),
    Math.min(3.2, y + (display.shape === 'torus' ? 2.16 : 1.73)),
    clamp(z, -5.1, 5.1),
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
