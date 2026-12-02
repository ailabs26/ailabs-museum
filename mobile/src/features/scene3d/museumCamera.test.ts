import { getExhibitView, getOrbitLimit } from './museumCamera';
import type { MuseumDisplay } from './museumTypes';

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

  it('insets the orbit anchor for exhibits near walls', () => {
    const view = getExhibitView({ ...display, position: [6, 0, -7] })!;
    expect(view.target[0]).toBe(4.1);
    expect(view.target[2]).toBe(-5.1);
    // Camera lùi về phía tâm phòng.
    expect(view.position[0]).toBeLessThan(view.target[0]);
    expect(view.position[2]).toBeGreaterThan(view.target[2]);
  });

  it('uses model bounds and clamps the camera inside the room', () => {
    const view = getExhibitView(display, { center: [0, 2, -6], radius: 3 }, 1.7, 60)!;
    expect(view.target).toEqual([0, 2, -6]);
    expect(view.position[2]).toBeLessThanOrEqual(7.59);
    expect(view.position[1]).toBeLessThanOrEqual(4.59);
  });

  it('rejects exhibits outside the room shell', () => {
    expect(getExhibitView({ ...display, isOutsideRoom: true })).toBeNull();
  });
});

it('limits the orbit radius by the nearest wall', () => {
  expect(getOrbitLimit([0, 1.5, 0])).toBeLessThanOrEqual(6);
  expect(getOrbitLimit([6, 1.5, 0])).toBeCloseTo(0.6, 5);
});
