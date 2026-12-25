import { GALLERY_SLOTS, mapRoomDisplays } from './gallerySlots';
import {
  advanceGuidedTime,
  buildGuidedPath,
  getGuidedDuration,
  getGuidedView,
  GUIDED_MOTION,
  roundGuidedPathCorners,
  sampleGuidedDistance,
  sampleGuidedPath,
  type GuidedPath,
} from './guidedCameraPath';
import {
  findNavigationPath,
  getDisplayColliders,
  getGalleryColliders,
  isNavigationPositionSafe,
  isNavigationSegmentSafe,
} from './museumCollision';
import {
  getMuseumFov,
  INITIAL_CAMERA_POSITION,
  NAVIGATION,
  type NavigationCollider,
  type NavigationVector,
  type Vec3Tuple,
} from './museumNavigation';
import { MUSEUM_ROOM_SIZE as room, type MuseumDisplay, type PublicRoomPayload } from './museumTypes';

const obstacle = { minX: -1.5, maxX: 1.5, minZ: -1.5, maxZ: 1.5 };

function assertSafe(
  path: GuidedPath,
  colliders: readonly NavigationCollider[],
  expectedStart: NavigationVector = { x: -4, y: 0 },
  expectedEnd: NavigationVector = { x: 4, y: 0 },
) {
  expect(path.points[0]).toEqual(expectedStart);
  expect(path.points[path.points.length - 1]).toEqual(expectedEnd);
  expect(path.speeds[0]).toBe(0);
  expect(path.speeds[path.speeds.length - 1]).toBe(0);
  // Gom vi phạm rồi assert một lần — gọi expect trong vòng lặp hàng nghìn điểm rất chậm.
  const violations: string[] = [];
  for (let i = 0; i < path.points.length; i++) {
    const point = path.points[i]!;
    if (!Number.isFinite(point.x + point.y + path.distances[i]! + path.times[i]! + path.speeds[i]!))
      violations.push(`nan@${i}`);
    if (!isNavigationPositionSafe(point.x, point.y, room, colliders)) violations.push(`point@${i}`);
    if (path.speeds[i]! < 0 || path.speeds[i]! > GUIDED_MOTION.speed) violations.push(`speed@${i}`);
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
  for (const hz of [60, 120]) {
    let previousSample = sampleGuidedPath(path, 0);
    for (let t = 1 / hz; t < path.duration; t += 1 / hz) {
      const p = sampleGuidedPath(path, t);
      if (!isNavigationPositionSafe(p.x, p.y, room, colliders)) violations.push(`sample${hz}@${t}`);
      if (!isNavigationSegmentSafe(previousSample, p, room, colliders))
        violations.push(`sampleSeg${hz}@${t}`);
      previousSample = p;
    }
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
      { ...obstacle, maxZ: 17.35 },
      { minX: -16.85, maxX: 16.85, minZ: -17.35, maxZ: -1.54 },
    ];
    const path = buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, colliders)!;
    assertSafe(path, colliders);
    expect(path.points.some((point) => point.y > -1.54 && point.y < -1.5)).toBe(true);
  });

  it('retains the polyline when every rounding radius cuts a collider', () => {
    const route = [
      { x: -3, y: -1 },
      { x: 1, y: -1 },
      { x: 1, y: 3 },
    ];
    const colliders = [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1 }];
    const rounded = roundGuidedPathCorners(route, room, colliders);
    expect(rounded).toEqual(route);
    for (let i = 1; i < rounded.length; i++) {
      expect(isNavigationSegmentSafe(rounded[i - 1]!, rounded[i]!, room, colliders)).toBe(true);
    }
  });

  it('handles walls, coincident endpoints and rejects invalid, unsafe coincident, or unreachable endpoints', () => {
    expect(buildGuidedPath({ x: -16.85, y: 17.35 }, { x: 16.85, y: -17.35 }, room, [])).not.toBeNull();
    const still = buildGuidedPath({ x: 4, y: 0 }, { x: 4, y: 0 }, room, [])!;
    expect(still.length).toBe(0);
    expect(still.duration).toBe(0);
    expect(still.speeds).toEqual([0]);
    expect(sampleGuidedDistance(still, 0)).toEqual({ x: 4, y: 0 });
    expect(sampleGuidedPath(still, -5)).toMatchObject({ x: 4, y: 0, distance: 0 });
    expect(sampleGuidedPath(still, 0)).toMatchObject({ x: 4, y: 0, distance: 0 });
    expect(sampleGuidedPath(still, 10)).toMatchObject({ x: 4, y: 0, distance: 0 });
    expect(sampleGuidedPath(still, Infinity)).toMatchObject({ x: 4, y: 0, distance: 0 });

    // Coincident start === end inside an obstacle, empty pedestal, or outside room wall margin MUST return null!
    expect(buildGuidedPath({ x: 0, y: 0 }, { x: 0, y: 0 }, room, [obstacle])).toBeNull();
    const emptySlotColliders = getGalleryColliders([]);
    expect(
      buildGuidedPath({ x: 0, y: -2 }, { x: 0, y: -2 }, room, emptySlotColliders),
    ).toBeNull();
    expect(buildGuidedPath({ x: 17.3, y: 0 }, { x: 17.3, y: 0 }, room, [])).toBeNull();
    expect(buildGuidedPath({ x: 0, y: -17.8 }, { x: 0, y: -17.8 }, room, [])).toBeNull();

    expect(buildGuidedPath({ x: NaN, y: 0 }, { x: 4, y: 0 }, room, [])).toBeNull();
    expect(buildGuidedPath({ x: -4, y: 0 }, { x: 0, y: 0 }, room, [obstacle])).toBeNull();
    expect(
      buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, [
        { minX: -1, maxX: 1, minZ: -18, maxZ: 18 },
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

  it('finishes sub-sample travel (1cm and 0.1mm) with a finite acceleration profile', () => {
    for (const deltaX of [0.01, 0.0001]) {
      const path = buildGuidedPath({ x: 0, y: 3 }, { x: deltaX, y: 3 }, room, [])!;
      expect(path).not.toBeNull();
      expect(path.points.length).toBeGreaterThanOrEqual(3);
      expect(Number.isFinite(path.duration)).toBe(true);
      expect(path.duration).toBeGreaterThan(0);
      assertSafe(path, [], { x: 0, y: 3 }, { x: deltaX, y: 3 });
      expect(sampleGuidedPath(path, path.duration)).toMatchObject({ x: deltaX, y: 3 });
    }
  });

  it('builds a finite resumed route from a real interrupted museum pose', () => {
    const roomPayload: PublicRoomPayload = {
      id: 'room-a',
      slug: 'dong-son',
      name: 'Phòng Đông Sơn',
      description: null,
      exhibits: GALLERY_SLOTS.slice(0, 3).map((slot, index) => ({
        id: `ex-${index + 1}`,
        roomId: 'room-a',
        displayOrder: index + 1,
        name: slot.label,
        description: '',
        positionX: slot.position[0],
        positionY: slot.position[1],
        positionZ: slot.position[2],
        placeholderShape: index === 0 ? 'torus' : 'sphere',
        placeholderColor: '#0F766E',
      })),
    };
    const displays = mapRoomDisplays(roomPayload);
    const view = getGuidedView(displays[1]!, displays)!;
    const colliders = getGalleryColliders(displays);
    const interruptedStart = { x: -0.003955212238692456, y: 5.78644986942391 };
    const destination = { x: view.position[0], y: view.position[2] };
    const path = buildGuidedPath(interruptedStart, destination, room, colliders)!;
    expect(path).not.toBeNull();
    expect(Number.isFinite(path.duration)).toBe(true);
    expect(path.duration).toBeLessThan(20);
    assertSafe(path, colliders, interruptedStart, destination);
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

  it.each([0, 1].flatMap((height) => [30, 60, 120].map((fps) => ({ height, fps }))))(
    'bounds 3D vector acceleration at $fps FPS with $height m vertical travel',
    ({ fps, height }) => {
      const path = buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, [obstacle])!;
      const duration = getGuidedDuration(path.duration, height);
      const dt = 1 / fps;
      let previous = [-4, 0, 0];
      let velocity = [0, 0, 0];
      let maxVectorAccel = 0;
      for (let elapsed = dt; elapsed <= duration + dt; elapsed += dt) {
        const progress = Math.min(1, elapsed / duration);
        const sample = sampleGuidedPath(path, path.duration * progress);
        const point = [sample.x, height * progress * progress * (3 - 2 * progress), sample.y];
        const nextVelocity = point.map((v, axis) => (v - previous[axis]!) / dt);
        const vectorAccel = Math.hypot(...nextVelocity.map((v, axis) => v - velocity[axis]!)) / dt;
        maxVectorAccel = Math.max(maxVectorAccel, vectorAccel);
        velocity = nextVelocity;
        previous = point;
      }
      expect(maxVectorAccel).toBeLessThanOrEqual(GUIDED_MOTION.acceleration + 1e-6);
    },
  );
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
    expect(getGuidedView(display, [display], undefined, 1.7, 60, [19, 1, 0])).toBeNull();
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

describe('sharp U-turn / Z-corridor kinematics, sampling boundaries, and immutability', () => {
  it('forces speed to zero at an unroundable sharp hairpin corner (> 0.35 rad) and re-accelerates smoothly', () => {
    // Inner obstacle [-1, 1] x [-1, 1] with auxiliary pin box emitting corner (1, -1) right on its boundary.
    // Every Bézier rounding radius > 0.002 m at (1, -1) cuts into [-1, 1] x [-1, 1], forcing roundGuidedPathCorners
    // to retain the raw 90° corner (~1.57 rad > 0.35 rad) and clamp speed to 0!
    const tightColliders: NavigationCollider[] = [
      { minX: -1, maxX: 1, minZ: -1, maxZ: 1 },
      { minX: 0.5, maxX: 0.99, minZ: -0.99, maxZ: -0.5 },
      { minX: -16.85, maxX: -0.5, minZ: -0.5, maxZ: 17.35 },
      { minX: 1.005, maxX: 16.85, minZ: -17.35, maxZ: -1.005 },
    ];
    const start = { x: -3, y: -1 };
    const end = { x: 1, y: 3 };
    const path = buildGuidedPath(start, end, room, tightColliders)!;
    expect(path).not.toBeNull();
    // Every rendered chord and every 60Hz/120Hz sampled position stays collision-free:
    for (let i = 0; i < path.points.length; i++) {
      expect(isNavigationPositionSafe(path.points[i]!.x, path.points[i]!.y, room, tightColliders)).toBe(true);
      if (i > 0) {
        expect(isNavigationSegmentSafe(path.points[i - 1]!, path.points[i]!, room, tightColliders)).toBe(true);
      }
    }
    for (let t = 0; t <= path.duration; t += 1 / 120) {
      const p = sampleGuidedPath(path, t);
      expect(isNavigationPositionSafe(p.x, p.y, room, tightColliders)).toBe(true);
    }

    // Locate the sharp corner vertex (> 0.35 rad) and confirm full stop (speed === 0) before re-accelerating.
    let foundSharpStop = false;
    for (let i = 1; i < path.points.length - 1; i++) {
      const a = path.points[i - 1]!;
      const b = path.points[i]!;
      const c = path.points[i + 1]!;
      const turn = Math.abs(
        Math.atan2(
          (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x),
          (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y),
        ),
      );
      if (turn > 0.35) {
        foundSharpStop = true;
        expect(path.speeds[i]).toBe(0);
      }
    }
    expect(foundSharpStop).toBe(true);
    // Confirm speed rises before and after the interior stop.
    const stopIndex = path.speeds.findIndex((v, i) => i > 0 && i < path.speeds.length - 1 && v === 0);
    expect(stopIndex).toBeGreaterThan(0);
    expect(Math.max(...path.speeds.slice(0, stopIndex))).toBeGreaterThan(0.2);
    expect(Math.max(...path.speeds.slice(stopIndex + 1))).toBeGreaterThan(0.2);
  });

  it('navigates a multi-corner Z/U-shaped baffle maze safely without cutting corners', () => {
    const baffles: NavigationCollider[] = [
      { minX: -2.2, maxX: -1.2, minZ: -17.35, maxZ: 2.5 },
      { minX: 1.2, maxX: 2.2, minZ: -2.5, maxZ: 17.35 },
    ];
    const start = { x: -4.5, y: -4 };
    const end = { x: 4.5, y: 4 };
    const path = buildGuidedPath(start, end, room, baffles)!;
    expect(path).not.toBeNull();
    expect(path.length).toBeGreaterThan(16);
    assertSafe(path, baffles, start, end);
  });

  it('guards sampleGuidedDistance, sampleGuidedPath, getGuidedDuration, and advanceGuidedTime across all degenerate boundaries', () => {
    const path = buildGuidedPath({ x: -3, y: 2 }, { x: 3, y: 2 }, room, [])!;
    expect(sampleGuidedDistance(path, -10)).toEqual({ x: -3, y: 2 });
    expect(sampleGuidedDistance(path, 0)).toEqual({ x: -3, y: 2 });
    expect(sampleGuidedDistance(path, path.length / 2).x).toBeCloseTo(0, 6);
    expect(sampleGuidedDistance(path, path.length + 50)).toEqual({ x: 3, y: 2 });
    expect(sampleGuidedDistance(path, Number.NaN)).toEqual({ x: -3, y: 2 });
    expect(sampleGuidedDistance(path, -Infinity)).toEqual({ x: -3, y: 2 });
    expect(sampleGuidedDistance(path, Infinity)).toEqual({ x: 3, y: 2 });

    expect(sampleGuidedPath(path, -5)).toEqual({ x: -3, y: 2, distance: 0 });
    expect(sampleGuidedPath(path, 0)).toEqual({ x: -3, y: 2, distance: 0 });
    expect(sampleGuidedPath(path, Number.NaN)).toEqual({ x: -3, y: 2, distance: 0 });
    const mid = sampleGuidedPath(path, path.duration / 2);
    expect(mid.x).toBeCloseTo(0, 2);
    expect(mid.distance).toBeCloseTo(path.length / 2, 2);
    expect(sampleGuidedPath(path, path.duration)).toEqual({ x: 3, y: 2, distance: path.length });
    expect(sampleGuidedPath(path, path.duration + 100)).toEqual({ x: 3, y: 2, distance: path.length });
    expect(sampleGuidedPath(path, Infinity)).toEqual({ x: 3, y: 2, distance: path.length });

    // Degenerate custom GuidedPath with zero-span duplicate node or empty points never produces NaN:
    const emptyPath: GuidedPath = { points: [], distances: [], speeds: [], times: [], length: 0, duration: 0 };
    expect(sampleGuidedDistance(emptyPath, 1)).toEqual({ x: 0, y: 0 });
    expect(sampleGuidedPath(emptyPath, 1)).toEqual({ x: 0, y: 0, distance: 0 });

    const duplicateSpanPath: GuidedPath = {
      points: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 }],
      distances: [0, 0, 2],
      speeds: [0, 0, 0],
      times: [0, 0, 2],
      length: 2,
      duration: 2,
    };
    expect(Number.isFinite(sampleGuidedDistance(duplicateSpanPath, 0).x)).toBe(true);
    expect(Number.isFinite(sampleGuidedPath(duplicateSpanPath, 0).distance)).toBe(true);

    expect(getGuidedDuration(Number.NaN, 2)).toBeGreaterThan(0);
    expect(getGuidedDuration(-3, Number.NaN)).toBe(0);
    expect(advanceGuidedTime(Number.NaN, 0.02, true)).toBeCloseTo(0.02, 8);
    expect(advanceGuidedTime(-5, 0.02, false)).toBe(0);
    expect(advanceGuidedTime(2, Number.NaN, true)).toBe(2);
    expect(advanceGuidedTime(2, 10, true)).toBe(2 + NAVIGATION.maxDelta);

    // Reject malformed room dimensions and malformed/NaN/inverted colliders:
    expect(buildGuidedPath({ x: 0, y: 0 }, { x: 1, y: 0 }, { width: 0, depth: 16, height: 5 }, [])).toBeNull();
    expect(buildGuidedPath({ x: 0, y: 0 }, { x: 1, y: 0 }, { width: NaN, depth: 16, height: 5 }, [])).toBeNull();
    expect(
      buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, [
        { minX: NaN, maxX: 1, minZ: -1, maxZ: 1 },
      ]),
    ).toBeNull();
    expect(
      buildGuidedPath({ x: -4, y: 0 }, { x: 4, y: 0 }, room, [
        { minX: 2, maxX: -2, minZ: -1, maxZ: 1 },
      ]),
    ).toBeNull();
  });

  it('preserves strict immutability across inputs, rounded routes, and sampled outputs', () => {
    const start = { x: -4, y: 0 };
    const end = { x: 4, y: 0 };
    const colliders = [{ ...obstacle }];
    const path = buildGuidedPath(start, end, room, colliders)!;
    expect(path).not.toBeNull();

    // Mutate caller's input objects after building the path:
    start.x = 999;
    end.y = -999;
    colliders[0]!.minX = -999;
    expect(path.points[0]).toEqual({ x: -4, y: 0 });
    expect(path.points[path.points.length - 1]).toEqual({ x: 4, y: 0 });

    // Mutate returned sample objects and verify internal path points remain untouched:
    const distSample = sampleGuidedDistance(path, 0);
    distSample.x = 777;
    const timeSample = sampleGuidedPath(path, 0);
    timeSample.y = 888;
    expect(path.points[0]).toEqual({ x: -4, y: 0 });

    const still = buildGuidedPath({ x: 1, y: 2 }, { x: 1, y: 2 }, room, [])!;
    const stillSample = sampleGuidedDistance(still, 0);
    stillSample.x = -123;
    expect(still.points[0]).toEqual({ x: 1, y: 2 });

    const routeInput = [{ x: -2, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 }];
    const rounded = roundGuidedPathCorners(routeInput, room, []);
    routeInput[0]!.x = 555;
    expect(rounded[0]).toEqual({ x: -2, y: 0 });
  });
});

describe('mobile 5-pedestal slotted gallery tour & portrait 3D velocity invariants', () => {
  const makeSlotExhibit = (slotIndex: number, shape: MuseumDisplay['shape'] = 'cube'): MuseumDisplay => {
    const slot = GALLERY_SLOTS[slotIndex]!;
    return {
      id: `ex-${slot.id}`,
      title: slot.label,
      description: '',
      shape,
      color: '#0F766E',
      position: [slot.position[0], slot.position[1], slot.position[2]],
    };
  };

  it('completes a continuous collision-safe tour across all 5 slotted pedestals (S01 -> S02 -> S03 -> S04 -> S05)', () => {
    const displays: MuseumDisplay[] = GALLERY_SLOTS.map((slot, idx) =>
      makeSlotExhibit(idx, slot.plinthKind === 'hero' ? 'torus' : 'sphere'),
    );
    const colliders = getGalleryColliders(displays);
    expect(colliders).toHaveLength(5);

    const aspect = 0.5625; // 9:16 smartphone portrait
    const fov = getMuseumFov(aspect);
    let currentPose: Vec3Tuple = [...INITIAL_CAMERA_POSITION];

    for (const exhibit of displays) {
      const view = getGuidedView(exhibit, displays, undefined, aspect, fov)!;
      expect(view).not.toBeNull();
      const startXZ = { x: currentPose[0], y: currentPose[2] };
      const endXZ = { x: view.position[0], y: view.position[2] };
      const path = buildGuidedPath(startXZ, endXZ, room, colliders)!;
      expect(path).not.toBeNull();
      assertSafe(path, colliders, startXZ, endXZ);
      currentPose = view.position;
    }
  });

  it('avoids empty physical pedestals during sparse 2-exhibit and 3-exhibit slotted room tours', () => {
    // Only S02 (back-left) and S03 (back-right) have exhibits; S01 (centre hero), S04, S05 are empty pedestals
    // that still physically block camera travel and line-of-sight!
    const sparseDisplays: MuseumDisplay[] = [makeSlotExhibit(1, 'cone'), makeSlotExhibit(2, 'icosahedron')];
    const colliders = getGalleryColliders(sparseDisplays);
    expect(colliders).toHaveLength(5);

    const aspect = 0.45; // Tall 20:9 portrait phone
    const fov = getMuseumFov(aspect);
    let currentPose: Vec3Tuple = [...INITIAL_CAMERA_POSITION];

    for (const exhibit of sparseDisplays) {
      const bounds = {
        center: [exhibit.position[0], 1.85, exhibit.position[2]] as Vec3Tuple,
        radius: 0.92,
      };
      const view = getGuidedView(exhibit, sparseDisplays, bounds, aspect, fov)!;
      expect(view).not.toBeNull();
      const startXZ = { x: currentPose[0], y: currentPose[2] };
      const endXZ = { x: view.position[0], y: view.position[2] };
      const path = buildGuidedPath(startXZ, endXZ, room, colliders)!;
      expect(path).not.toBeNull();
      assertSafe(path, colliders, startXZ, endXZ);
      currentPose = view.position;
    }
  });

  it.each([0.45, 0.5625, 0.75])(
    'bounds resultant 3D speed (<= GUIDED_MOTION.speed) across portrait aspect %f and height transitions',
    (aspect) => {
      const fov = getMuseumFov(aspect);
      const lowExhibit = makeSlotExhibit(3, 'cylinder');
      const highExhibit = makeSlotExhibit(0, 'torus');
      const displays = [highExhibit, lowExhibit];
      const colliders = getGalleryColliders(displays);

      const startView = getGuidedView(
        lowExhibit,
        displays,
        { center: [lowExhibit.position[0], 1.25, lowExhibit.position[2]], radius: 0.55 },
        aspect,
        fov,
      )!;
      const endView = getGuidedView(
        highExhibit,
        displays,
        { center: [highExhibit.position[0], 3.1, highExhibit.position[2]], radius: 1.15 },
        aspect,
        fov,
      )!;
      expect(startView).not.toBeNull();
      expect(endView).not.toBeNull();

      const path = buildGuidedPath(
        { x: startView.position[0], y: startView.position[2] },
        { x: endView.position[0], y: endView.position[2] },
        room,
        colliders,
      )!;
      expect(path).not.toBeNull();

      const fromY = startView.position[1];
      const toY = endView.position[1];
      const totalDuration = getGuidedDuration(path.duration, toY - fromY);
      expect(totalDuration).toBeGreaterThan(path.duration);

      const dt = 1 / 120;
      let previous: Vec3Tuple = [startView.position[0], fromY, startView.position[2]];
      const violations: string[] = [];
      for (let elapsed = dt; elapsed <= totalDuration; elapsed += dt) {
        const p = Math.min(1, elapsed / totalDuration);
        const sample = sampleGuidedPath(path, path.duration * p);
        const y = fromY + (toY - fromY) * p * p * (3 - 2 * p);
        const current: Vec3Tuple = [sample.x, y, sample.y];
        const speed3D =
          Math.hypot(
            current[0] - previous[0],
            current[1] - previous[1],
            current[2] - previous[2],
          ) / dt;
        if (speed3D > GUIDED_MOTION.speed + 1e-6) {
          violations.push(`speed3D=${speed3D.toFixed(6)}@${elapsed.toFixed(3)}`);
        }
        if (y < NAVIGATION.wallMargin - 1e-6 || y > room.height - NAVIGATION.wallMargin + 1e-6) {
          violations.push(`yOut=${y.toFixed(4)}`);
        }
        previous = current;
      }
      expect(violations).toEqual([]);
    },
  );
});
