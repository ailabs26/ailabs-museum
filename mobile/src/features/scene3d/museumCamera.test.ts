import {
  CAMERA_MIN_POLAR,
  CAMERA_ORBIT_MARGIN,
  getCameraFramingDistance,
  getExhibitOrbitLimit,
  getExhibitView,
  getOrbitLimit,
  type ModelFocusBounds,
} from './museumCamera';
import { getMuseumFov, type Vec3Tuple } from './museumNavigation';
import {
  MUSEUM_ROOM_SIZE,
  type ExhibitPlaceholderShape,
  type MuseumDisplay,
} from './museumTypes';

const display: MuseumDisplay = {
  id: 'one',
  title: 'One',
  description: '',
  position: [0, 0, 0],
  shape: 'sphere',
  color: '#fff',
};

describe('getExhibitView', () => {
  it('frames a centred exhibit from the front without bounds', () => {
    const view = getExhibitView(display)!;
    expect(view.target).toEqual([0, 1.73, 0]);
    expect(view.position[0]).toBe(0);
    expect(view.position[2]).toBeGreaterThan(0);
  });

  it.each<ExhibitPlaceholderShape>([
    'sphere',
    'torus',
    'cone',
    'cube',
    'icosahedron',
    'cylinder',
  ])('computes web-parity primitive anchor height and custom scale safety for %s', (shape) => {
    const scaled: MuseumDisplay = {
      ...display,
      shape,
      scale: [1.35, 1.8, 1.35],
      position: [1.5, 0.2, -2.5],
    };
    const view = getExhibitView(scaled)!;
    expect(view).not.toBeNull();
    const expectedY = Math.min(3.2, 0.2 + (shape === 'torus' ? 2.16 : 1.73));
    expect(view.target).toEqual([1.5, expectedY, -2.5]);
    expect(view.position.every(Number.isFinite)).toBe(true);
    expect(Math.abs(view.position[0])).toBeLessThanOrEqual(
      MUSEUM_ROOM_SIZE.width / 2 - CAMERA_ORBIT_MARGIN,
    );
    expect(Math.abs(view.position[2])).toBeLessThanOrEqual(
      MUSEUM_ROOM_SIZE.depth / 2 - CAMERA_ORBIT_MARGIN,
    );
    expect(view.position[1]).toBeGreaterThanOrEqual(CAMERA_ORBIT_MARGIN);
    expect(view.position[1]).toBeLessThanOrEqual(MUSEUM_ROOM_SIZE.height - CAMERA_ORBIT_MARGIN);
  });

  it('insets the orbit anchor for exhibits near room corners and walls while respecting isDisplayOutsideRoom', () => {
    // [-5.8, 0, -6.8] fits inside the 14x16m room (radius = 1m <= 1.2m margin) while exceeding ±4.1 x ±5.1 orbit inset.
    const cornerExhibit: MuseumDisplay = { ...display, shape: 'cube', position: [5.8, 1.8, -6.8] };
    const view = getExhibitView(cornerExhibit)!;
    expect(view).not.toBeNull();
    expect(view.target[0]).toBe(4.1);
    expect(view.target[1]).toBe(3.2);
    expect(view.target[2]).toBe(-5.1);
    // Camera steps back toward the room interior.
    expect(view.position[0]).toBeLessThan(view.target[0]);
    expect(view.position[2]).toBeGreaterThan(view.target[2]);
  });

  it('uses normalized GLB model bounds across portrait mobile viewports and clamps inside the room', () => {
    const nearBackWall = getExhibitView(display, { center: [0, 2, -6], radius: 3 }, 1.7, 60)!;
    expect(nearBackWall.target).toEqual([0, 2, -6]);
    expect(nearBackWall.position[2]).toBeLessThanOrEqual(7.59);
    expect(nearBackWall.position[1]).toBeLessThanOrEqual(4.59);

    for (const aspect of [0.45, 0.5625, 0.75]) {
      const fov = getMuseumFov(aspect);
      const bounds: ModelFocusBounds = { center: [0, 1.9, -2], radius: 0.95 };
      const portraitView = getExhibitView(display, bounds, aspect, fov)!;
      expect(portraitView).not.toBeNull();
      expect(portraitView.target).toEqual(bounds.center);
      const dist = Math.hypot(
        portraitView.position[0] - bounds.center[0],
        portraitView.position[1] - bounds.center[1],
        portraitView.position[2] - bounds.center[2],
      );
      expect(dist).toBeCloseTo(getCameraFramingDistance(bounds.radius, aspect, fov), 6);
    }
  });

  it('clones bounds.center so mutating input or returned view never leaks references', () => {
    const center: Vec3Tuple = [1, 2, -1];
    const bounds: ModelFocusBounds = { center, radius: 0.9 };
    const view = getExhibitView(display, bounds, 0.5625, getMuseumFov(0.5625))!;
    expect(view.target).not.toBe(center);
    center[0] = 99;
    expect(view.target[0]).toBe(1);
    view.target[1] = -50;
    expect(bounds.center[1]).toBe(2);
  });

  it('rejects exhibits outside the room shell and non-finite or degenerate framing parameters', () => {
    expect(getExhibitView({ ...display, isOutsideRoom: true })).toBeNull();
    // Geometric out-of-room check via isDisplayOutsideRoom even if flag is omitted:
    expect(getExhibitView({ ...display, position: [6.5, 0, 0] })).toBeNull();
    expect(getExhibitView({ ...display, position: [0, -0.1, 0] })).toBeNull();
    expect(getExhibitView({ ...display, position: [0, 3.0, 0], shape: 'torus' })).toBeNull();
    expect(getExhibitView({ ...display, position: [NaN, 0, 0] })).toBeNull();

    for (const badAspect of [0, -0.5, NaN, Infinity]) {
      expect(getExhibitView(display, undefined, badAspect, 60)).toBeNull();
    }
    for (const badFov of [0, -30, 180, 240, NaN, Infinity]) {
      expect(getExhibitView(display, undefined, 1.7, badFov)).toBeNull();
    }
    expect(getExhibitView(display, { center: [0, 2, 0], radius: 0 }, 1.7, 60)).toBeNull();
    expect(getExhibitView(display, { center: [0, 2, 0], radius: -1 }, 1.7, 60)).toBeNull();
    expect(getExhibitView(display, { center: [0, NaN, 0], radius: 1 }, 1.7, 60)).toBeNull();
    expect(Number.isNaN(getCameraFramingDistance(0, 1.7, 60))).toBe(true);
    expect(Number.isNaN(getCameraFramingDistance(1, 0, 60))).toBe(true);
    expect(Number.isNaN(getCameraFramingDistance(1, 1.7, 180))).toBe(true);
  });
});

describe('getExhibitOrbitLimit & getOrbitLimit', () => {
  it('exposes a single canonical orbit limit function bounded by walls, ceiling, and non-negativity', () => {
    expect(getExhibitOrbitLimit).toBe(getOrbitLimit);
    expect(getExhibitOrbitLimit([0, 1.5, 0])).toBeLessThanOrEqual(6);
    expect(getExhibitOrbitLimit([6, 1.5, 0])).toBeCloseTo(0.6, 5);
    expect(getExhibitOrbitLimit([0, 1.5, -7.2])).toBeCloseTo(0.4, 5);
    expect(getExhibitOrbitLimit([0, 4.2, 0])).toBeCloseTo(0.4 / Math.cos(CAMERA_MIN_POLAR), 5);
    // Out-of-envelope or non-finite targets clamp safely to 0 instead of negative/NaN radii.
    expect(getExhibitOrbitLimit([9, 1.5, 0])).toBe(0);
    expect(getExhibitOrbitLimit([0, 4.9, 0])).toBe(0);
    expect(getExhibitOrbitLimit([NaN, 1.5, 0])).toBe(0);
    expect(getExhibitOrbitLimit([0, Infinity, 0])).toBe(0);
  });
});
