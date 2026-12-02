import {
  advanceGuidedTime,
  buildGuidedPath,
  getGuidedDuration,
  getGuidedView,
  GUIDED_MOTION,
  roundGuidedPathCorners,
  sampleGuidedPath,
  type GuidedPath,
} from './guidedCameraPath';
import {
  findNavigationPath,
  getDisplayColliders,
  isNavigationPositionSafe,
  isNavigationSegmentSafe,
} from './museumCollision';
import type { NavigationCollider, Vec3Tuple } from './museumNavigation';
import { MUSEUM_ROOM_SIZE as room, type MuseumDisplay } from './museumTypes';

const obstacle = { minX: -1.5, maxX: 1.5, minZ: -1.5, maxZ: 1.5 };

function assertSafe(path: GuidedPath, colliders: NavigationCollider[]) {
  expect(path.points[0]).toEqual({ x: -4, y: 0 });
  expect(path.points[path.points.length - 1]).toEqual({ x: 4, y: 0 });
  // Gom vi phạm rồi assert một lần — gọi expect trong vòng lặp hàng nghìn điểm rất chậm.
  const violations: string[] = [];
  for (let i = 0; i < path.points.length; i++) {
    const point = path.points[i]!;
    if (!Number.isFinite(point.x + point.y + path.distances[i]! + path.times[i]!))
      violations.push(`nan@${i}`);
    if (!isNavigationPositionSafe(point.x, point.y, room, colliders)) violations.push(`point@${i}`);
    if (path.speeds[i]! > GUIDED_MOTION.speed) violations.push(`speed@${i}`);
    if (!i) continue;
    if (!isNavigationSegmentSafe(path.points[i - 1]!, point, room, colliders))
      violations.push(`segment@${i}`);
    if (path.distances[i]! <= path.distances[i - 1]!) violations.push(`distance@${i}`);
    if (path.times[i]! <= path.times[i - 1]!) violations.push(`time@${i}`);
    const acceleration =
      (path.speeds[i]! ** 2 - path.speeds[i - 1]! ** 2) /
      (2 * (path.distances[i]! - path.distances[i - 1]!));
    if (Math.abs(acceleration) > GUIDED_MOTION.acceleration + 1e-6) violations.push(`accel@${i}`);
  }
  for (let t = 0; t < path.duration; t += 1 / 60) {
    const p = sampleGuidedPath(path, t);
    if (!isNavigationPositionSafe(p.x, p.y, room, colliders)) violations.push(`sample@${t}`);
  }
  expect(violations).toEqual([]);
}

describe('guided collision-safe arc-length motion', () => {
  it.each([[], [obstacle], [obstacle, { minX: 2, maxX: 3, minZ: -3, maxZ: 1 }]])(
    'keeps every rendered chord safe through obstacles %#',
    (...colliders: NavigationCollider[]) => {
      const path = buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, colliders)!;
      expect(path).not.toBeNull();
      assertSafe(path, colliders);
      expect(sampleGuidedPath(path, 0)).toMatchObject({ x: -4, y: 0, distance: 0 });
      expect(sampleGuidedPath(path, path.duration)).toMatchObject({
        x: 4,
        y: 0,
        distance: path.length,
      });
    },
  );

  it('rounds an obstructed polyline with multiple intermediate headings', () => {
    const path = buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, [obstacle])!;
    const headings = new Set(
      path.points
        .slice(1)
        .map((p, i) => Math.atan2(p.y - path.points[i]!.y, p.x - path.points[i]!.x).toFixed(2)),
    );
    expect(headings.size).toBeGreaterThan(8);
    expect(path.length).toBeGreaterThan(8);
    expect(
      path.speeds.some((v, i) => i > 5 && i < path.speeds.length - 5 && v < GUIDED_MOTION.speed),
    ).toBe(true);
  });

  it('shrinks rounding in a narrow passage and falls back safely', () => {
    const colliders = [
      { ...obstacle, maxZ: 7.55 },
      { minX: -6.55, maxX: 6.55, minZ: -7.55, maxZ: -1.54 },
    ];
    const path = buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, colliders)!;
    assertSafe(path, colliders);
  });

  it('retains the polyline when every rounding radius cuts a collider', () => {
    const route = [
      { x: -3, y: -1 },
      { x: 1, y: -1 },
      { x: 1, y: 3 },
    ];
    const colliders = [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1 }];
    expect(roundGuidedPathCorners(route, room, colliders)).toEqual(route);
  });

  it('handles walls, coincident endpoints and rejects invalid or unreachable endpoints', () => {
    expect(buildGuidedPath({ x: -6.55, y: 7.55 }, { x: 6.55, y: -7.55 }, room, [])).not.toBeNull();
    const still = buildGuidedPath({ x: 4, y: 0 }, { x: 4, y: 0 }, room, [])!;
    expect(still.length).toBe(0);
    expect(sampleGuidedPath(still, 10)).toMatchObject({ x: 4, y: 0 });
    expect(buildGuidedPath({ x: NaN, y: 0 }, { x: 4, y: 0 }, room, [])).toBeNull();
    expect(buildGuidedPath({ x: -4, y: 0 }, { x: 0, y: 0 }, room, [obstacle])).toBeNull();
    expect(
      buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, [
        { minX: -1, maxX: 1, minZ: -8, maxZ: 8 },
      ]),
    ).toBeNull();
    expect(
      findNavigationPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, [obstacle])!.length,
    ).toBeGreaterThan(2);
  });

  it('is time-based at 30/60/120 FPS, freezes on pause and caps background deltas', () => {
    const path = buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, [obstacle])!;
    const positions = [30, 60, 120].map((fps) => {
      let elapsed = 0;
      for (let i = 0; i < fps * 3; i++) elapsed = advanceGuidedTime(elapsed, 1 / fps, true);
      expect(advanceGuidedTime(elapsed, 10, false)).toBe(elapsed);
      return sampleGuidedPath(path, elapsed);
    });
    expect(positions[0]!.x).toBeCloseTo(positions[2]!.x, 8);
    expect(positions[1]!.y).toBeCloseTo(positions[2]!.y, 8);
    expect(advanceGuidedTime(2, 40, true)).toBe(2.05);
    expect(advanceGuidedTime(2, -1, true)).toBe(2);
    expect(advanceGuidedTime(2, Infinity, true)).toBe(2);
  });

  it('finishes sub-sample travel with a finite acceleration profile', () => {
    const path = buildGuidedPath({ x: 0, y: 3 }, { x: 0.01, y: 3 }, room, [])!;
    expect(Number.isFinite(path.duration)).toBe(true);
    expect(path.duration).toBeGreaterThan(0);
    expect(sampleGuidedPath(path, path.duration)).toMatchObject({ x: 0.01, y: 3 });
  });

  it('limits resultant 3D speed when horizontal travel and vertical reframing coincide', () => {
    const path = buildGuidedPath({ x: 0, y: 4 }, { x: 0, y: 1 }, room, [])!;
    const duration = getGuidedDuration(path.duration, 2);
    let previous = [0, 0, 4];
    let maxSpeed = 0;
    const dt = 1 / 120;
    for (let elapsed = dt; elapsed <= duration; elapsed += dt) {
      const p = elapsed / duration;
      const sample = sampleGuidedPath(path, path.duration * p);
      const current = [sample.x, 2 * p * p * (3 - 2 * p), sample.y];
      maxSpeed = Math.max(
        maxSpeed,
        Math.hypot(...current.map((value, i) => value - previous[i]!)) / dt,
      );
      previous = current;
    }
    expect(maxSpeed).toBeLessThanOrEqual(GUIDED_MOTION.speed + 1e-6);
  });
});

describe('guided exhibit framing', () => {
  const display: MuseumDisplay = {
    id: 'one',
    title: 'One',
    description: '',
    position: [0, 0, 0],
    shape: 'sphere',
    color: '#fff',
  };

  it('frames an authored hotspot from its visible side and keeps camera travel outside the exhibit', () => {
    const target: Vec3Tuple = [0, 1.8, -0.6];
    const view = getGuidedView(display, [display], undefined, 1.7, 60, target)!;
    expect(view.target).toEqual(target);
    expect(view.position[2]).toBeLessThan(target[2]);
    const colliders = getDisplayColliders([display]);
    const path = buildGuidedPath(
      { x: 0, y: 5 },
      { x: view.position[0], y: view.position[2] },
      room,
      colliders,
    );
    expect(path).not.toBeNull();
    expect(
      path!.points.every(
        (point, i, points) => !i || isNavigationSegmentSafe(points[i - 1]!, point, room, colliders),
      ),
    ).toBe(true);
    expect(getGuidedView(display, [display], undefined, 1.7, 60, [9, 1, 0])).toBeNull();
    expect(getGuidedView(display, [display], undefined, 1.7, 60, [0, Infinity, 0])).toBeNull();
  });

  it('uses normalized bounds and finds an unobstructed alternative when blocked', () => {
    const bounds = { center: [0, 2, 0] as Vec3Tuple, radius: 1.2 };
    const view = getGuidedView(display, [display], bounds, 0.5, 82)!;
    expect(view).not.toBeNull();
    expect(Math.hypot(...view.position.map((v, i) => v - bounds.center[i]!))).toBeGreaterThan(3);
    expect(view.target).toEqual(bounds.center);
    const blocked: MuseumDisplay = {
      ...display,
      id: 'two',
      position: view.position.map((v, i) => (i === 1 ? 0 : v)) as Vec3Tuple,
    };
    const alternative = getGuidedView(display, [display, blocked], bounds, 0.5, 82)!;
    expect(alternative).not.toBeNull();
    expect(alternative.position).not.toEqual(view.position);
  });

  it('rejects out-of-room and nonfinite geometry', () => {
    expect(getGuidedView({ ...display, isOutsideRoom: true }, [display], undefined, 1.7, 60)).toBeNull();
    expect(getGuidedView({ ...display, position: [NaN, 0, 0] }, [], undefined, 1.7, 60)).toBeNull();
    expect(getGuidedView(display, [display], { center: [0, 2, 0], radius: Infinity }, 1.7, 60)).toBeNull();
    expect(getGuidedView(display, [display], undefined, 0, 60)).toBeNull();
  });
});
