import {
  findNavigationPath,
  isNavigationPositionSafe,
  isNavigationSegmentSafe,
} from './museumCollision';
import {
  NAVIGATION,
  type NavigationCollider,
  type NavigationRoom,
  type NavigationVector,
} from './museumNavigation';

// Một nguồn duy nhất cho góc ngắm hiện vật/hotspot (MOB-E7-04 & MOB-E8-01); guided tour tái xuất trực tiếp.
export { getGuidedView, type ModelFocusBounds, type MuseumCameraView } from './guidedCameraView';

/**
 * Đường bay camera của guided tour — port từ `front-end/src/helpers/guidedCameraPath.ts`
 * (MOB-E8-01). Polyline đã lấy mẫu chính là đường render, nên không có spline vượt qua vật cản.
 */
export const GUIDED_MOTION = { speed: 1.25, acceleration: 1, turnSpeed: 1.3 } as const;

export interface GuidedPath {
  points: NavigationVector[];
  distances: number[];
  speeds: number[];
  times: number[];
  length: number;
  duration: number;
}

export interface GuidedPathSample extends NavigationVector {
  distance: number;
}

/** Thời lượng khi vừa đi ngang vừa đổi độ cao — giữ tốc độ/gia tốc 3D trong giới hạn. */
export function getGuidedDuration(horizontalDuration: number, verticalDistance: number): number {
  const horizontal = Number.isFinite(horizontalDuration) ? Math.max(0, horizontalDuration) : 0;
  const height = Number.isFinite(verticalDistance) ? Math.abs(verticalDistance) : 0;
  return Math.max(
    horizontal + (height * 1.5) / GUIDED_MOTION.speed,
    Math.sqrt(horizontal ** 2 + (6 * height) / GUIDED_MOTION.acceleration),
  );
}

const distance = (a: NavigationVector, b: NavigationVector) => Math.hypot(b.x - a.x, b.y - a.y);
const clonePoint = (point: NavigationVector): NavigationVector => ({ x: point.x, y: point.y });
const mix = (a: NavigationVector, b: NavigationVector, t: number): NavigationVector => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const last = <T>(values: readonly T[]): T => values[values.length - 1]!;

function isValidRoom(room: NavigationRoom): boolean {
  const minSpan = NAVIGATION.wallMargin * 2;
  return (
    Number.isFinite(room.width) &&
    Number.isFinite(room.depth) &&
    Number.isFinite(room.height) &&
    room.width >= minSpan &&
    room.depth >= minSpan &&
    room.height >= minSpan
  );
}

function areValidColliders(colliders: readonly NavigationCollider[]): boolean {
  return colliders.every(
    ({ minX, maxX, minZ, maxZ }) =>
      Number.isFinite(minX) &&
      Number.isFinite(maxX) &&
      Number.isFinite(minZ) &&
      Number.isFinite(maxZ) &&
      minX <= maxX &&
      minZ <= maxZ,
  );
}

/** Bo góc có giới hạn; giữ góc gốc khi mọi đường cong đều bị vật cản chắn. */
export function roundGuidedPathCorners(
  route: readonly NavigationVector[],
  room: NavigationRoom,
  colliders: readonly NavigationCollider[],
): NavigationVector[] {
  if (route.length < 2) return route.map(clonePoint);
  if (
    !isValidRoom(room) ||
    !areValidColliders(colliders) ||
    !route.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  ) {
    return route.map(clonePoint);
  }
  const clear = (a: NavigationVector, b: NavigationVector) =>
    isNavigationSegmentSafe(a, b, room, colliders);
  const rounded: NavigationVector[] = [clonePoint(route[0]!)];
  for (let i = 1; i < route.length - 1; i++) {
    const before = route[i - 1]!;
    const corner = route[i]!;
    const after = route[i + 1]!;
    const inSpan = distance(before, corner);
    const outSpan = distance(corner, after);
    let radius = Math.min(0.55, inSpan * 0.4, outSpan * 0.4);
    let curve: NavigationVector[] = [clonePoint(corner)];
    for (let attempt = 0; attempt < 8 && radius > 0.002; attempt++, radius /= 2) {
      const a = mix(corner, before, radius / inSpan);
      const b = mix(corner, after, radius / outSpan);
      // Dây cung ngắn giới hạn đổi hướng kể cả khi lấy mẫu 120 Hz.
      const count = Math.max(4, Math.ceil((radius * 2) / 0.005));
      const samples = Array.from({ length: count + 1 }, (_, index) => {
        const t = index / count;
        return mix(mix(a, corner, t), mix(corner, b, t), t);
      });
      if (
        clear(last(rounded), a) &&
        samples.every((p, index) => !index || clear(samples[index - 1]!, p))
      ) {
        curve = samples;
        break;
      }
    }
    rounded.push(...curve);
  }
  rounded.push(clonePoint(last(route)));
  return rounded;
}

/** Dựng đường bay an toàn va chạm kèm hồ sơ tốc độ giới hạn gia tốc dọc + ngang. */
export function buildGuidedPath(
  start: NavigationVector,
  end: NavigationVector,
  room: NavigationRoom,
  colliders: readonly NavigationCollider[],
): GuidedPath | null {
  if (
    ![start.x, start.y, end.x, end.y].every(Number.isFinite) ||
    !isValidRoom(room) ||
    !areValidColliders(colliders)
  ) {
    return null;
  }
  const startCopy = clonePoint(start);
  const endCopy = clonePoint(end);
  const expanded = colliders.map((box) => ({
    minX: box.minX - 0.22,
    maxX: box.maxX + 0.22,
    minZ: box.minZ - 0.22,
    maxZ: box.maxZ + 0.22,
  }));
  const route =
    findNavigationPath(startCopy, endCopy, room, expanded) ??
    findNavigationPath(startCopy, endCopy, room, colliders);
  if (!route) return null;
  const clear = (a: NavigationVector, b: NavigationVector) =>
    isNavigationSegmentSafe(a, b, room, colliders);
  const routingBoxes = route.every((p) => isNavigationPositionSafe(p.x, p.y, room, expanded))
    ? expanded
    : colliders;
  const pruned = [clonePoint(route[0]!)];
  for (let i = 0; i < route.length - 1;) {
    let next = route.length - 1;
    while (next > i + 1 && !isNavigationSegmentSafe(route[i]!, route[next]!, room, routingBoxes)) {
      next--;
    }
    pruned.push(clonePoint(route[next]!));
    i = next;
  }
  const rounded = roundGuidedPathCorners(pruned, room, colliders);
  const points: NavigationVector[] = [clonePoint(startCopy)];
  const distances: number[] = [0];
  for (let i = 1; i < rounded.length; i++) {
    const from = rounded[i - 1]!;
    const to = rounded[i]!;
    const length = distance(from, to);
    // Quãng cực ngắn vẫn cần một mẫu bên trong để tăng/giảm tốc; bỏ qua nhiễu dưới ngưỡng 1e-12.
    const count = length > 1e-12 ? Math.max(2, Math.ceil(length / 0.04)) : 0;
    for (let j = 1; j <= count; j++) {
      const point = j === count ? clonePoint(to) : mix(from, to, j / count);
      const previous = last(points);
      const stepLength = distance(previous, point);
      if (stepLength <= 0) continue;
      if (!clear(previous, point)) return null;
      distances.push(last(distances) + stepLength);
      points.push(point);
    }
  }
  const speeds: number[] = points.map(() => GUIDED_MOTION.speed);
  // Dành một phần ngân sách gia tốc cho việc rẽ khi đang tăng tốc.
  const tangentialAcceleration = GUIDED_MOTION.acceleration * 0.6;
  const lateralAcceleration = GUIDED_MOTION.acceleration * 0.4;
  speeds[0] = 0;
  speeds[speeds.length - 1] = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const c = points[i + 1]!;
    const turn = Math.abs(
      Math.atan2(
        (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x),
        (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y),
      ),
    );
    const curvature = turn / Math.max(1e-6, (distance(a, b) + distance(b, c)) / 2);
    speeds[i] =
      turn > 0.35
        ? 0
        : Math.min(GUIDED_MOTION.speed, Math.sqrt(lateralAcceleration / Math.max(curvature, 1e-6)));
  }
  for (let i = 1; i < points.length; i++) {
    speeds[i] = Math.min(
      speeds[i]!,
      Math.sqrt(
        speeds[i - 1]! ** 2 + 2 * tangentialAcceleration * (distances[i]! - distances[i - 1]!),
      ),
    );
  }
  for (let i = points.length - 2; i >= 0; i--) {
    speeds[i] = Math.min(
      speeds[i]!,
      Math.sqrt(
        speeds[i + 1]! ** 2 + 2 * tangentialAcceleration * (distances[i + 1]! - distances[i]!),
      ),
    );
  }
  const times: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const ds = distances[i]! - distances[i - 1]!;
    const speedSum = speeds[i - 1]! + speeds[i]!;
    const dt =
      speedSum > 0
        ? (2 * ds) / speedSum
        : Math.sqrt((2 * ds) / tangentialAcceleration);
    times.push(times[i - 1]! + dt);
  }
  return { points, distances, speeds, times, length: last(distances), duration: last(times) };
}

function upperIndex(values: readonly number[], value: number): number {
  let low = 1;
  let high = values.length - 1;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (values[middle]! < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Vị trí (x, z) tại quãng đường `distanceAlong` dọc theo đường bay. */
export function sampleGuidedDistance(path: GuidedPath, distanceAlong: number): NavigationVector {
  if (path.points.length === 0) return { x: 0, y: 0 };
  if (!Number.isFinite(path.length) || path.length <= 0 || path.points.length < 2) {
    return clonePoint(path.points[0]!);
  }
  if (!Number.isFinite(distanceAlong)) {
    return clonePoint(distanceAlong === Infinity ? last(path.points) : path.points[0]!);
  }
  const d = Math.max(0, Math.min(path.length, distanceAlong));
  const i = upperIndex(path.distances, d);
  const from = path.distances[i - 1]!;
  const span = path.distances[i]! - from;
  if (!Number.isFinite(span) || span <= 0) return clonePoint(path.points[i]!);
  return mix(path.points[i - 1]!, path.points[i]!, Math.max(0, Math.min(1, (d - from) / span)));
}

/** Vị trí theo thời gian trôi qua — tích phân gia tốc hằng trên từng đoạn. */
export function sampleGuidedPath(path: GuidedPath, elapsed: number): GuidedPathSample {
  if (path.points.length === 0) return { x: 0, y: 0, distance: 0 };
  const totalLength = Number.isFinite(path.length) && path.length > 0 ? path.length : 0;
  if (
    totalLength <= 0 ||
    path.points.length < 2 ||
    !Number.isFinite(path.duration) ||
    path.duration <= 0 ||
    elapsed >= path.duration
  ) {
    return { ...last(path.points), distance: totalLength };
  }
  if (!Number.isFinite(elapsed) || elapsed <= 0) {
    return { ...path.points[0]!, distance: 0 };
  }
  const t = elapsed;
  const i = upperIndex(path.times, t);
  const segDuration = path.times[i]! - path.times[i - 1]!;
  if (!Number.isFinite(segDuration) || segDuration <= 0) {
    const fallbackDist = Math.max(0, Math.min(totalLength, path.distances[i]!));
    return { ...sampleGuidedDistance(path, fallbackDist), distance: fallbackDist };
  }
  const dt = t - path.times[i - 1]!;
  const acceleration = (path.speeds[i]! - path.speeds[i - 1]!) / segDuration;
  const rawDistance =
    path.distances[i - 1]! + path.speeds[i - 1]! * dt + 0.5 * acceleration * dt * dt;
  const d = Math.max(path.distances[i - 1]!, Math.min(path.distances[i]!, rawDistance));
  return { ...sampleGuidedDistance(path, d), distance: d };
}

/** Đồng hồ tour: đứng yên khi tạm dừng và chặn delta lớn khi app quay lại từ nền. */
export function advanceGuidedTime(elapsed: number, delta: number, running: boolean): number {
  const base = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  return (
    base +
    (running && Number.isFinite(delta) ? Math.max(0, Math.min(NAVIGATION.maxDelta, delta)) : 0)
  );
}
