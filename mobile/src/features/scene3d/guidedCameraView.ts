import {
  getCameraFramingDistance,
  getExhibitView,
  type ModelFocusBounds,
  type MuseumCameraView,
} from './museumCamera';
import {
  findSafeNavigationPoint,
  getGalleryColliders,
  isNavigationPositionSafe,
  isNavigationSegmentSafe,
} from './museumCollision';
import { NAVIGATION, type Vec3Tuple } from './museumNavigation';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from './museumTypes';

export type { ModelFocusBounds, MuseumCameraView } from './museumCamera';

const SIDE_OFFSET = 0.08;
// A painting can be closer to the wall than the camera.
const SIGHT_REACH = 2 * (NAVIGATION.wallClearance - NAVIGATION.wallMargin);
const SIGHT_ROOM = {
  width: MUSEUM_ROOM_SIZE.width + SIGHT_REACH,
  depth: MUSEUM_ROOM_SIZE.depth + SIGHT_REACH,
  height: MUSEUM_ROOM_SIZE.height,
};

function distance(a: Vec3Tuple, b: Vec3Tuple): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function cloneVec3([x, y, z]: Vec3Tuple): Vec3Tuple {
  return [x, y, z];
}

/** Chọn góc ngắm theo getGuidedView của web, với viewport và FOV của Canvas hiện tại. */
export function getGuidedView(
  display: MuseumDisplay,
  displays: readonly MuseumDisplay[],
  bounds?: ModelFocusBounds,
  aspect = 1.7,
  fov = 60,
  hotspotTarget?: Vec3Tuple,
): MuseumCameraView | null {
  if (
    !display.position.every(Number.isFinite) ||
    !Number.isFinite(aspect) ||
    aspect <= 0 ||
    !Number.isFinite(fov) ||
    fov <= 0 ||
    fov >= 180 ||
    (bounds &&
      (!bounds.center.every(Number.isFinite) ||
        !Number.isFinite(bounds.radius) ||
        bounds.radius <= 0))
  ) {
    return null;
  }

  const mount = display.presentation;
  if (!bounds && mount?.size) {
    const [x, y, z] = display.position;
    bounds = {
      center: [x, y + mount.baseY + mount.size[1] / 2, z],
      radius: Math.hypot(...mount.size) / 2,
    };
  }
  const view = getExhibitView(display, bounds, aspect, fov);
  if (!view) return null;

  const room = MUSEUM_ROOM_SIZE;
  const center: Vec3Tuple = bounds
    ? cloneVec3(bounds.center)
    : [display.position[0], view.target[1], display.position[2]];
  const target: Vec3Tuple = hotspotTarget ? cloneVec3(hotspotTarget) : center;
  if (
    hotspotTarget &&
    (!target.every(Number.isFinite) || target[1] < 0.2 || target[1] > room.height - 0.2)
  ) {
    return null;
  }

  const radius = bounds?.radius ?? (display.shape === 'torus' ? 1.15 : 0.85);
  const minimumDistance = getCameraFramingDistance(radius, aspect, fov);
  if (!Number.isFinite(minimumDistance)) return null;

  const dx = target[0] - center[0];
  const dz = target[2] - center[2];
  const side = Math.hypot(dx, dz);
  const preferred: Vec3Tuple =
    side > SIDE_OFFSET
      ? [
          target[0] + (dx / side) * minimumDistance,
          view.position[1],
          target[2] + (dz / side) * minimumDistance,
        ]
      : view.position;

  const colliders = getGalleryColliders(displays);
  const visibilityColliders = getGalleryColliders(displays, display.id);
  if (!isNavigationPositionSafe(target[0], target[2], SIGHT_ROOM, visibilityColliders)) return null;

  const targetXZ = { x: target[0], y: target[2] };
  const minimumHotspotDistance = Math.max(0.65, minimumDistance - radius);
  const minY = NAVIGATION.wallMargin;
  const maxY = room.height - minY;
  const isSafeView = (position: Vec3Tuple) =>
    position.every(Number.isFinite) &&
    position[1] >= minY &&
    position[1] <= maxY &&
    distance(position, center) >= minimumDistance - 1e-6 &&
    (!hotspotTarget ||
      (distance(position, target) >= minimumHotspotDistance &&
        (side <= SIDE_OFFSET ||
          ((position[0] - target[0]) * dx + (position[2] - target[2]) * dz) / side > 0.1))) &&
    (mount?.mode !== 'wall' ||
      (position[0] - center[0]) * Math.sin(mount.yaw ?? 0) +
      (position[2] - center[2]) * Math.cos(mount.yaw ?? 0) >= 1) &&
    isNavigationPositionSafe(position[0], position[2], room, colliders) &&
    isNavigationSegmentSafe(
      { x: position[0], y: position[2] },
      targetXZ,
      SIGHT_ROOM,
      visibilityColliders,
    );

  if (isSafeView(preferred)) {
    return { target: cloneVec3(target), position: cloneVec3(preferred) };
  }

  let position: Vec3Tuple | null = null;
  let bestDistance = Infinity;
  const consider = (candidate: Vec3Tuple) => {
    const offset = distance(candidate, preferred);
    if (offset < bestDistance && isSafeView(candidate)) {
      position = candidate;
      bestDistance = offset;
    }
  };
  const nearest = findSafeNavigationPoint({ x: preferred[0], y: preferred[2] }, room, colliders);
  if (nearest) consider([nearest.x, view.position[1], nearest.y]);

  const ringRadius = Math.max(
    minimumDistance,
    Math.hypot(preferred[0] - target[0], preferred[2] - target[2]),
  );
  const ringY = Math.max(minY, Math.min(maxY, view.position[1]));
  for (let ring = 0; ring < 4; ring++) {
    const distanceFromTarget = ringRadius + ring * 0.4;
    for (let i = 0; i < 48; i++) {
      const angle = (i * Math.PI) / 24;
      consider([
        target[0] + Math.sin(angle) * distanceFromTarget,
        ringY,
        target[2] + Math.cos(angle) * distanceFromTarget,
      ]);
    }
  }
  return position ? { target: cloneVec3(target), position: cloneVec3(position) } : null;
}
