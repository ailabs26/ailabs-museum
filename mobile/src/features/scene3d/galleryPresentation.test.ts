import { physicalFootprint } from './galleryFootprint';
import { GALLERY_PLINTHS, presentGallery } from './galleryPresentation';
import { GALLERY_SLOTS, isDisplayOutsideRoom } from './gallerySlots';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from './museumTypes';
import { getFlightColliders, isNavigationPositionSafe, planHotspotFocusRoute } from './museumCollision';
import { getGuidedView } from './guidedCameraView';
import { getMuseumFov, INITIAL_CAMERA_POSITION } from './museumNavigation';

// The web team's measured gallery inventory is an independent oracle, never bundled in the app.
type Exhibit = {
  id: string;
  shape: MuseumDisplay['shape'] | 'box';
  authored: MuseumDisplay['position'];
  checksum?: string;
};
const rooms: { slug: string; exhibits: Exhibit[] }[] =
  require('../../../../docs/tasks/grand-gallery/inventory.json');
const plans: { slug: string; exhibits: {
  id: string; position: number[]; yawDegrees: number; scale: number; baseY: number;
  mode: string; focal: boolean; footprintHalf: { x: number; z: number };
}[] }[] = require('../../../../docs/tasks/grand-gallery/presentation.json');

function fixture({ id, shape, authored, checksum }: Exhibit): MuseumDisplay {
  const display: MuseumDisplay = {
    id, title: id, description: '', shape: shape === 'box' ? 'cube' : shape, color: '#aaa',
    position: authored, rotation: [0, 0, 0],
    model: checksum ? { id, checksumSha256: checksum, url: '/model', sizeBytes: 42, storageKey: 'test.glb' } : null,
  };
  return { ...display, isOutsideRoom: isDisplayOutsideRoom(display) };
}

it.each(rooms)('matches the web plan for $slug independently of tour order', ({ slug, exhibits }) => {
  const source = exhibits.map(fixture).reverse();
  const layout = presentGallery(source, slug);
  const reference = plans.find(room => room.slug === slug)!;
  expect(layout.displays.map(d => d.id)).toEqual(source.map(d => d.id));
  expect(layout.displays).toHaveLength(reference.exhibits.length);
  for (const display of layout.displays) {
    const expected = reference.exhibits.find(e => e.id === display.id)!;
    expect(display.position).toEqual(expected.position);
    const p = display.presentation!;
    expect(p.mode).toBe(expected.mode);
    expect(p.scale).toBe(expected.scale);
    expect(p.baseY).toBe(expected.baseY);
    expect(Boolean(p.isFocal)).toBe(expected.focal);
    expect(p.yaw).toBeCloseTo(expected.yawDegrees * Math.PI / 180);
    const half = physicalFootprint(display);
    expect(half.x).toBeCloseTo(expected.footprintHalf.x, 4);
    expect(half.z).toBeCloseTo(expected.footprintHalf.z, 4);
  }
});

it('keeps the CMS envelope and projects V1 slots once, including vacant plinths', () => {
  const source = fixture({ id: 'a', shape: 'box', authored: [...GALLERY_SLOTS[1]!.position] });
  const layout = presentGallery([source]);
  expect(layout.mode).toBe('slotted');
  if (layout.mode !== 'slotted') throw Error('missing slots');
  expect(layout.slots).toHaveLength(5);
  expect(layout.slots[1]!.exhibit).toBe(layout.displays[0]);
  expect(layout.displays[0]!.position).toEqual([-7.8, 0, -9.4]);
  expect(source.position).toEqual([-4.3, 0, -4.2]);
  expect(GALLERY_PLINTHS.map(s => s.position)).toEqual([
    [0, 0, -1.6], [-7.8, 0, -9.4], [8.4, 0, -7.2], [-9.1, 0, 2.5], [7.6, 0, 4.4],
  ]);
});

it('returns changed, rotated and unknown assets to the published coordinates', () => {
  const room = rooms.find(r => r.slug === 'phong-nghe-thuat-viet-nam')!;
  const painting = fixture(room.exhibits[0]!);
  const changed = { ...painting, model: { ...painting.model!, checksumSha256: 'a'.repeat(64) } };
  const rotated: MuseumDisplay = { ...painting, rotation: [0, 1, 0] };
  for (const item of [changed, rotated, { ...painting, id: 'new' }]) {
    const d = presentGallery([item], room.slug).displays[0]!;
    expect(d.position).toEqual(painting.position);
    expect(d.presentation?.mode).toBeUndefined();
  }
});

it.each(rooms)('can visit every mount in $slug in portrait and landscape', ({ slug, exhibits }) => {
  const { displays } = presentGallery(exhibits.map(fixture), slug);
  const obstacles = getFlightColliders(displays);
  for (const aspect of [9 / 16, 16 / 9]) {
    let from = INITIAL_CAMERA_POSITION;
    for (const display of displays) {
      const view = getGuidedView(display, displays, undefined, aspect, getMuseumFov(aspect));
      if (!view) throw Error('No view for ' + display.id);
      const route = planHotspotFocusRoute(from, view, obstacles);
      if (!route) throw Error('No path to ' + display.id);
      const [x, , z] = display.position;
      expect(view.target[0]).toBeCloseTo(x);
      expect(view.target[2]).toBeCloseTo(z);
      if (display.presentation?.mode === 'wall') expect(Math.abs(view.position[0])).toBeLessThan(Math.abs(x));
      if (display.presentation?.mode === 'suspended') {
        expect(isNavigationPositionSafe(x, z, MUSEUM_ROOM_SIZE, obstacles, 1.7)).toBe(true);
        expect(isNavigationPositionSafe(x, z, MUSEUM_ROOM_SIZE, obstacles, view.target[1])).toBe(false);
      }
      from = view.position;
    }
  }
});
