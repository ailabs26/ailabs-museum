import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from '@/interfaces/museumScene';
import { isDisplayOutsideRoom } from './isDisplayOutsideRoom';
import { constrainCameraToRoom, getExhibitView, getMuseumFov, getOrbitLimit } from './museumCamera';
import { NAVIGATION } from './museumNavigation';

const display = (overrides: Partial<MuseumDisplay> = {}): MuseumDisplay =>
  ({ id: 'd', title: 't', description: '', shape: 'cube', color: '#fff', position: [0, 0, 0], ...overrides });
const insideRoom = ([x, y, z]: number[]) =>
  Math.abs(x) < MUSEUM_ROOM_SIZE.width / 2 && Math.abs(z) < MUSEUM_ROOM_SIZE.depth / 2 && y > 0 && y < MUSEUM_ROOM_SIZE.height;

describe('getMuseumFov', () => {
  it('ngang/không hợp lệ → 60°; dọc rộng dần nhưng tối đa 82°', () => {
    for (const aspect of [1, 1.78, 0, -1, NaN, Infinity]) expect(getMuseumFov(aspect)).toBe(60);
    expect(getMuseumFov(0.9)).toBeGreaterThan(60);
    expect(getMuseumFov(0.46)).toBe(82);
  });
});

describe('constrainCameraToRoom', () => {
  it('trong phòng: ghi nhớ vị trí; xuyên tường/sàn/trần: trả về vị trí an toàn gần nhất', () => {
    const safe = new Vector3(0, 2, 0);
    constrainCameraToRoom(new Vector3(1, 2, 3), safe);
    expect(safe.toArray()).toEqual([1, 2, 3]);
    for (const bad of [[99, 2, 0], [0, 2, -99], [0, 0.1, 0], [0, 11.9, 0]]) {
      const position = new Vector3(...bad);
      constrainCameraToRoom(position, safe);
      expect(position.toArray()).toEqual([1, 2, 3]);
    }
  });
});

describe('getOrbitLimit', () => {
  it('giữa phòng tối đa 6 m; sát tường thì nhỏ lại', () => {
    expect(getOrbitLimit([0, 2, 0])).toBe(6);
    expect(getOrbitLimit([15, 2, 0])).toBeCloseTo(MUSEUM_ROOM_SIZE.width / 2 - NAVIGATION.wallClearance - 15);
  });
});

describe('getExhibitView', () => {
  it('hiện vật ngoài phòng → null', () => {
    expect(getExhibitView(display({ isOutsideRoom: true }))).toBeNull();
    expect(getExhibitView(display({ position: [50, 0, 0] }))).toBeNull();
  });

  it('camera luôn nằm trong phòng và nhìn vào hiện vật, kể cả đúng tâm phòng', () => {
    for (const position of [[0, 0, 0], [5, 0, 5], [-5, 0, -6]] as [number, number, number][]) {
      const view = getExhibitView(display({ position }))!;
      expect(insideRoom(view.position)).toBe(true);
      expect(view.position.every(Number.isFinite)).toBe(true);
      expect(view.target[0]).toBe(position[0]);
    }
  });

  it('có khung bao: model khổng lồ vẫn bị kẹp trong phòng; model to thì lùi xa hơn', () => {
    const distance = (radius: number) => {
      const view = getExhibitView(display(), { center: [0, 2, -3], radius })!;
      return Math.hypot(...view.position.map((value, i) => value - view.target[i]));
    };
    expect(distance(2)).toBeGreaterThan(distance(1));
    expect(insideRoom(getExhibitView(display(), { center: [0, 2, -3], radius: 100 })!.position)).toBe(true);
  });

  it('có bệ trưng bày: đứng ngang tầm mắt, trước mặt theo yaw, không gần hơn 2.6 m', () => {
    const presentation = { mode: 'wall' as const, yaw: Math.PI / 2, baseY: 0, scale: 1, footprintRadius: 1 };
    const view = getExhibitView(display({ presentation }), { center: [0, 2, 0], radius: 0.1 })!;
    expect(view.position[0]).toBeCloseTo(2.6);
    expect(view.position[2]).toBeCloseTo(0);
  });
});

describe('isDisplayOutsideRoom', () => {
  it('ranh giới tính cả bán kính bệ, chiều cao và nhãn phía trước', () => {
    expect(isDisplayOutsideRoom(display({ position: [6, 0, 0] }))).toBe(false);
    expect(isDisplayOutsideRoom(display({ position: [6.01, 0, 0] }))).toBe(true);
    expect(isDisplayOutsideRoom(display({ position: [0, 0, -7] }))).toBe(false);
    expect(isDisplayOutsideRoom(display({ position: [0, 0, 7] }))).toBe(true);
    expect(isDisplayOutsideRoom(display({ position: [0, -0.1, 0] }))).toBe(true);
    expect(isDisplayOutsideRoom(display({ position: [0, 2.7, 0] }))).toBe(true);
  });
});
