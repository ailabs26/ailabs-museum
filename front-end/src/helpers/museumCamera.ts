import type { MuseumDisplay } from '@/interfaces/museumScene';
import { MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import { NAVIGATION } from './museumNavigation';
import { isDisplayOutsideRoom } from './isDisplayOutsideRoom';
import type { Vector3 } from 'three';

type Point = [number, number, number];
export interface MuseumCameraView { target: Point; position: Point }
export interface ModelFocusBounds { center: Point; radius: number }
export const INITIAL_CAMERA_POSITION: Point = [0, 1.7, 14.4];
export const INITIAL_CAMERA_TARGET: Point = [0, 3.55, -1];
export const CAMERA_NEAR = 0.1;
/** Preserve architectural context in portrait without moving CMS/camera coordinates. */
export function getMuseumFov(aspect: number): number {
  if (!Number.isFinite(aspect) || aspect >= 1 || aspect <= 0) return 60;
  return Math.min(82, 2 * Math.atan(Math.tan(Math.PI / 6) / aspect) * 180 / Math.PI);
}
export const CAMERA_MIN_POLAR = 1.25;
export const CAMERA_MAX_POLAR = 1.55;
const { wallMargin: WALL_MARGIN, wallClearance: WALL_CLEARANCE } = NAVIGATION;
const LIMIT_X = MUSEUM_ROOM_SIZE.width / 2 - WALL_CLEARANCE;
const LIMIT_Z = MUSEUM_ROOM_SIZE.depth / 2 - WALL_CLEARANCE;
const LIMIT_Y = MUSEUM_ROOM_SIZE.height - WALL_MARGIN;

/** Reject a wall-crossing orbit step; never shorten it below controls.minDistance. */
export function constrainCameraToRoom(position: Vector3, lastSafe: Vector3): void {
  if (Math.abs(position.x) > LIMIT_X || Math.abs(position.z) > LIMIT_Z || position.y < WALL_MARGIN || position.y > LIMIT_Y) {
    position.copy(lastSafe);
  } else lastSafe.copy(position);
}

/** A full orbit must fit, so mouse, touch and keyboard share the same envelope. */
export function getOrbitLimit(target: Point): number {
  return Math.min(6, MUSEUM_ROOM_SIZE.width / 2 - WALL_CLEARANCE - Math.abs(target[0]),
    MUSEUM_ROOM_SIZE.depth / 2 - WALL_CLEARANCE - Math.abs(target[2]),
    (MUSEUM_ROOM_SIZE.height - WALL_MARGIN - target[1]) / Math.cos(CAMERA_MIN_POLAR));
}
export function getExhibitView(display: MuseumDisplay, bounds?: ModelFocusBounds, aspect = 1.7, fov = 60): MuseumCameraView | null {
  if (display.isOutsideRoom || (!display.presentation && isDisplayOutsideRoom(display))) return null;
  if (bounds) {
    const target = bounds.center;
    const halfFov = Math.min(fov * Math.PI / 360, Math.atan(Math.tan(fov * Math.PI / 360) * aspect));
    const distance = bounds.radius * 1.15 / Math.sin(halfFov);
    const mount = display.presentation;
    if (mount?.mode) {
      const yaw = mount.yaw ?? 0;
      const height = NAVIGATION.eyeHeight;
      const vertical = target[1] - height;
      const run = Math.max(2.6, Math.abs(vertical) * .94, Math.sqrt(Math.max(0, distance ** 2 - vertical ** 2)));
      return { target, position: [target[0] + Math.sin(yaw) * run, height, target[2] + Math.cos(yaw) * run] };
    }
    const length = Math.hypot(target[0], target[2]);
    const direction: Point = [length ? -target[0] / length : 0, 0.18, length ? -target[2] / length : 1];
    const directionLength = Math.hypot(...direction);
    const position = target.map((value, index) => value + direction[index] / directionLength * distance) as Point;
    position[0] = Math.max(-LIMIT_X, Math.min(LIMIT_X, position[0]));
    position[1] = Math.max(WALL_MARGIN, Math.min(LIMIT_Y, position[1]));
    position[2] = Math.max(-LIMIT_Z, Math.min(LIMIT_Z, position[2]));
    return { target, position };
  }
  const [x, y, z] = display.position;
  const target: Point = [x, y + (display.shape === 'torus' ? 2.16 : 1.73), z];
  const radius = Math.min(3.4, getOrbitLimit(target));
  const length = Math.hypot(target[0], target[2]);
  const horizontal = radius * Math.sin(1.35);
  return { target, position: [target[0] + (length ? -target[0] / length : 0) * horizontal,
    target[1] + radius * Math.cos(1.35), target[2] + (length ? -target[2] / length : 1) * horizontal] };
}
