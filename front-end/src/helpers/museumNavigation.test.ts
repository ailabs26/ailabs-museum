import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { applyLook, createNavigationInput, getDisplayColliders, getJoystickVector, moveToEyeLevel, moveWithCollisions, stepMovement, findNavigationPath, findSafeNavigationPoint, isNavigationPositionSafe } from './museumNavigation';
import type { MuseumDisplay } from '@/interfaces/museumScene';

const room = { width: 14, depth: 16, height: 5 };
const display: MuseumDisplay = { id: 'one', title: '', description: '', shape: 'torus', color: '#fff', position: [0, 0, 0] };

describe('shared desktop and touch movement', () => {
  function travel(x: number, y: number, yaw = 0, fps = 60, sprint = false) {
    const position = new Vector3(0, 1.7, 5), velocity = new Vector3();
    for (let i = 0; i < fps; i++) stepMovement(position, velocity, { x, y }, yaw, sprint, 1 / fps, room, []);
    return position;
  }
  it('moves forward/back/left/right on the camera horizontal plane', () => {
    expect(travel(0, 1).z).toBeLessThan(4); expect(travel(0, -1).z).toBeGreaterThan(6);
    expect(travel(1, 0).x).toBeGreaterThan(1); expect(travel(-1, 0).x).toBeLessThan(-1);
    expect(travel(0, 1, Math.PI / 2).x).toBeLessThan(-1); expect(travel(0, 1).y).toBe(1.7);
  });
  it('normalizes diagonals and integrates damping independently of FPS', () => {
    const start = new Vector3(0, 1.7, 5);
    expect(travel(1, 1).distanceTo(start)).toBeCloseTo(travel(0, 1).distanceTo(start), 8);
    expect(travel(0, 1, 0, 30).z).toBeCloseTo(travel(0, 1, 0, 120).z, 8);
    expect(5 - travel(0, 1).z).toBeGreaterThan(4);
    expect(5 - travel(0, 1, 0, 60, true).z).toBeGreaterThan(7);
  });
  it('caps resume delta, decelerates on release and eventually sleeps', () => {
    const position = new Vector3(0, 1.7, 5), velocity = new Vector3();
    stepMovement(position, velocity, { x: 0, y: 1 }, 0, false, 100, room, []);
    expect(position.z).toBeGreaterThan(4.9);
    for (let i = 0; i < 120; i++) stepMovement(position, velocity, { x: 0, y: 0 }, 0, false, 1 / 60, room, []);
    expect(velocity.length()).toBe(0);
    const stopped = position.clone();
    expect(stepMovement(position, velocity, { x: 0, y: 0 }, 0, false, 1 / 60, room, [])).toBe(false);
    expect(position.equals(stopped)).toBe(true);
  });
});

it('maps analog joystick with dead zone, clamped radius and inverted screen Y', () => {
  expect(getJoystickVector(2, 1, 40)).toEqual({ x: 0, y: 0 });
  expect(getJoystickVector(0, -80, 40)).toEqual({ x: 0, y: 1 });
  const diagonal = getJoystickVector(80, 80, 40);
  expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
  expect(getJoystickVector(0, -20, 40).y).toBeGreaterThan(0);
  expect(getJoystickVector(0, -20, 40).y).toBeLessThan(1);
});

it('mouse/touch look has correct direction and clamps pitch without roll', () => {
  const look = { yaw: 0, pitch: 0 };
  applyLook(look, 100, -100, 0.003);
  expect(look.yaw).toBeCloseTo(-0.3); expect(look.pitch).toBeCloseTo(0.3);
  applyLook(look, 0, -10000, 0.003);
  expect(look.pitch).toBeCloseTo(Math.PI / 2, 2);
  expect(look.pitch).toBeLessThan(Math.PI / 2);
  applyLook(look, 0, 10000, 0.003);
  expect(look.pitch).toBeCloseTo(-Math.PI / 2, 2);
  expect(look.pitch).toBeGreaterThan(-Math.PI / 2);
});

it('prevents tunneling into a plinth, slides along obstacles and bounds each room', () => {
  const colliders = getDisplayColliders([display]);
  const position = new Vector3(0, 1.7, 5);
  moveWithCollisions(position, 0, -10, room, colliders);
  expect(position.z).toBeGreaterThan(1.45);
  moveWithCollisions(position, 4, -1, room, colliders); expect(position.x).toBeGreaterThan(3);
  moveWithCollisions(position, 100, 100, { width: 10, depth: 12, height: 5 }, []);
  expect(position.x).toBeLessThan(5); expect(position.z).toBeLessThan(6);
  expect(position.y).toBe(1.7);
});

describe('return to eye level', () => {
  const plinth = { minX: -1.5, maxX: 1.5, minZ: -1.5, maxZ: 1.5, minY: 0, maxY: 3.9 };
  const mount = { minX: 1.4, maxX: 4, minZ: -4, maxZ: 4, minY: 2.5, maxY: Infinity };
  it('descends in place over open floor, and rises in place from below', () => {
    for (const y of [4.4, 0.6]) {
      const position = new Vector3(3, y, 5);
      moveToEyeLevel(position, room, [plinth]);
      expect(position.toArray()).toEqual([3, 1.7, 5]);
    }
  });
  it('steps off the exhibit below to the nearest open floor', () => {
    const position = new Vector3(0.9, 4.4, 0);
    moveToEyeLevel(position, room, [plinth]);
    expect(position.y).toBe(1.7);
    expect(position.x).toBeCloseTo(1.51, 5); expect(position.z).toBe(0);
  });
  it('never descends through a suspended exhibit beside the plinth', () => {
    const position = new Vector3(0.9, 4.4, 0);
    moveToEyeLevel(position, room, [plinth, mount]);
    expect(position.y).toBe(1.7);
    expect(isNavigationPositionSafe(position.x, position.z, room, [plinth, mount])).toBe(true);
  });
  it('stays put when no floor is free', () => {
    const position = new Vector3(0, 4.4, 0);
    moveToEyeLevel(position, room, [{ minX: -9, maxX: 9, minZ: -9, maxZ: 9, minY: 0, maxY: 3.9 }]);
    expect(position.toArray()).toEqual([0, 4.4, 0]);
  });
});

it('protects GLB loading/error placeholders and ignores displays outside the shell', () => {
  expect(getDisplayColliders([{ ...display, model: {} as MuseumDisplay['model'] }])[0]).toEqual(getDisplayColliders([display])[0]);
  expect(getDisplayColliders([{ ...display, isOutsideRoom: true }])).toEqual([]);
  const first = createNavigationInput(), second = createNavigationInput();
  first.keys.add('KeyW'); expect(second.keys.size).toBe(0);
  const crystal = getDisplayColliders([{ ...display, shape: 'icosahedron' }])[0];
  expect(crystal.maxX).toBeGreaterThanOrEqual(0.64 + 0.25);
});

it('holds altitude, clears low obstacles and stops above them or below a suspended mount', () => {
  const position = new Vector3(0, 1.7, 4);
  const velocity = new Vector3();
  const plinth = { minX: -1, maxX: 1, minZ: -1, maxZ: 1, maxY: 3 };
  const overhead = { minX: 2, maxX: 4, minZ: -1, maxZ: 1, minY: 3 };
  const boxes = [plinth, overhead];
  for (let i = 0; i < 60; i++) stepMovement(position, velocity, { x: 0, y: 0, lift: 1 }, 0, false, 1 / 60, room, boxes);
  expect(position.y).toBe(4.55);
  for (let i = 0; i < 60; i++) stepMovement(position, velocity, { x: 0, y: 1 }, 0, false, 1 / 60, room, boxes);
  expect(position.y).toBe(4.55);
  expect(Math.abs(position.z)).toBeLessThan(1);
  moveWithCollisions(position, 0, 0, room, boxes, -10);
  expect(position.y).toBeGreaterThanOrEqual(3);
  moveWithCollisions(position, 4, 0, room, boxes);
  expect(position.x).toBeLessThanOrEqual(2);
  moveWithCollisions(position, 0, 0, room, boxes, -10);
  expect(position.y).toBe(0.45);
  moveWithCollisions(position, 1, 0, room, boxes);
  moveWithCollisions(position, 0, 0, room, boxes, 10);
  expect(position.y).toBeLessThanOrEqual(3);
});

it('normalizes combined flight and damps to rest at the same height across frame rates', () => {
  function fly(fps: number) {
    const position = new Vector3(0, 1.7, 0), velocity = new Vector3();
    for (let frame = 0; frame < fps; frame++) {
      const amount = frame < fps / 2 ? 1 : 0;
      stepMovement(position, velocity, { x: 0, y: amount, lift: amount }, 0, false, 1 / fps, room, []);
    }
    expect(velocity.length()).toBe(0);
    expect(position.distanceTo(new Vector3(0, 1.7, 0))).toBeCloseTo(2.25, 3);
    return position;
  }
  expect(fly(30).distanceTo(fly(120))).toBeLessThan(0.0001);
});

it('routes focus/reset around plinths and leaves unreachable destinations alone', () => {
  const colliders = getDisplayColliders([display]);
  const path = findNavigationPath({ x: 0, y: 5 }, { x: 0, y: -5 }, room, colliders)!;
  expect(path.length).toBeGreaterThan(2);
  expect(path.at(-1)).toEqual({ x: 0, y: -5 });
  for (let i = 1; i < path.length; i++) for (let sample = 0; sample <= 100; sample++) {
    const t = sample / 100;
    expect(isNavigationPositionSafe(path[i - 1].x * (1 - t) + path[i].x * t, path[i - 1].y * (1 - t) + path[i].y * t, room, colliders)).toBe(true);
  }
  expect(findNavigationPath({ x: 0, y: 5 }, { x: 0, y: 0 }, room, colliders)).toBeNull();
});
it('chooses the nearest free spawn/reset point when published placement occupies it', () => {
  const colliders = getDisplayColliders([display]);
  const safe = findSafeNavigationPoint({ x: 0, y: 0 }, room, colliders)!;
  expect(isNavigationPositionSafe(safe.x, safe.y, room, colliders)).toBe(true);
  expect(Math.hypot(safe.x, safe.y)).toBeLessThan(2.1);
});
