import { presentGallery } from './galleryPresentation';
import { GALLERY_SLOTS } from './gallerySlots';
import { getGuidedView as getGuidedViewFromPath } from './guidedCameraPath';
import { getGuidedView, type ModelFocusBounds } from './guidedCameraView';
import { getExhibitView } from './museumCamera';
import {
  getGalleryColliders,
  isNavigationPositionSafe,
  isNavigationSegmentSafe,
} from './museumCollision';
import { getMuseumFov, NAVIGATION, type Vec3Tuple } from './museumNavigation';
import { MUSEUM_ROOM_SIZE as ROOM, type MuseumDisplay } from './museumTypes';

const display: MuseumDisplay = {
  id: 'exhibit',
  title: 'Exhibit',
  description: '',
  position: [0, 0, 0],
  shape: 'sphere',
  color: '#fff',
};
const hotspot: Vec3Tuple = [0, 1.8, -0.6];
const bounds: ModelFocusBounds = { center: [0, 2, 0], radius: 1.2 };

const xz = ([x, , z]: Vec3Tuple) => ({ x, y: z });
const distance = (a: Vec3Tuple, b: Vec3Tuple) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('native getGuidedView', () => {
  it('looks at the authored target from its visible side while framing the primitive', () => {
    const view = getGuidedView(display, [display], undefined, 1.7, 60, hotspot)!;
    const primitiveFramingDistance = (0.85 * 1.15) / Math.sin(Math.PI / 6);
    expect(view.target).toEqual(hotspot);
    expect(view.position[2]).toBeLessThan(hotspot[2] - 0.1);
    expect(distance(view.position, [0, 1.73, 0])).toBeGreaterThan(primitiveFramingDistance);
    expect(distance(view.position, hotspot)).toBeGreaterThan(
      Math.max(0.65, primitiveFramingDistance - 0.85),
    );

    const travel = getGalleryColliders([display]);
    const visibility = getGalleryColliders([display], display.id);
    expect(isNavigationPositionSafe(view.position[0], view.position[2], ROOM, travel)).toBe(true);
    expect(isNavigationSegmentSafe(xz(view.position), xz(hotspot), ROOM, travel)).toBe(false);
    expect(isNavigationSegmentSafe(xz(view.position), xz(hotspot), ROOM, visibility)).toBe(true);
  });

  it('uses the fallback orientation for hotspots close to the model center', () => {
    const nearCenter: Vec3Tuple = [0.02, 1.8, -0.02];
    const fallback = getExhibitView(display, undefined, 1.7, 60)!;
    const view = getGuidedView(display, [display], undefined, 1.7, 60, nearCenter);
    expect(view).toEqual({ position: fallback.position, target: nearCenter });
  });

  it('uses normalized bounds for landscape and portrait framing at different FOVs', () => {
    const samples = [
      { aspect: 1.7, fov: 60 },
      { aspect: 0.5, fov: 82 },
      { aspect: 0.5, fov: 60 },
    ];
    const distances = samples.map(({ aspect, fov }) => {
      const view = getGuidedView(display, [display], bounds, aspect, fov)!;
      expect(view.target).toEqual(bounds.center);
      const vertical = (fov * Math.PI) / 360;
      const effective = Math.min(vertical, Math.atan(Math.tan(vertical) * aspect));
      const radius = distance(view.position, bounds.center);
      expect(radius * Math.sin(effective)).toBeCloseTo(bounds.radius * 1.15, 7);
      return radius;
    });
    expect(distances[0]).toBeLessThan(distances[1]!);
    expect(distances[1]).toBeLessThan(distances[2]!);
  });

  it('ranks unobstructed alternatives by proximity to a blocked preferred position', () => {
    const preferred = getGuidedView(display, [display], undefined, 1.7, 60, hotspot)!.position;
    const blocker: MuseumDisplay = {
      ...display,
      id: 'other',
      position: [preferred[0], 0, preferred[2]],
    };
    const displays = [display, blocker];
    const view = getGuidedView(display, displays, undefined, 1.7, 60, hotspot)!;
    const travel = getGalleryColliders(displays);
    const visibility = getGalleryColliders(displays, display.id);
    const earlierRingCandidate: Vec3Tuple = [1.888, preferred[1], -1.106];

    expect(isNavigationPositionSafe(preferred[0], preferred[2], ROOM, travel)).toBe(false);
    expect(isNavigationPositionSafe(view.position[0], view.position[2], ROOM, travel)).toBe(true);
    expect(isNavigationSegmentSafe(xz(earlierRingCandidate), xz(hotspot), ROOM, visibility)).toBe(
      true,
    );
    expect(isNavigationSegmentSafe(xz(view.position), xz(hotspot), ROOM, visibility)).toBe(true);
    expect(distance(view.position, preferred)).toBeLessThan(
      distance(earlierRingCandidate, preferred),
    );
  });

  it('rejects a preferred line of sight across another exhibit even when its destination is safe', () => {
    const target: Vec3Tuple = [0, 1.8, -0.45];
    const preferred = getGuidedView(display, [display], undefined, 1.7, 60, target)!.position;
    const displays: MuseumDisplay[] = [
      display,
      { ...display, id: 'other', shape: 'cube', position: [0, 0, -1.43] },
    ];
    const travel = getGalleryColliders(displays);
    const visibility = getGalleryColliders(displays, display.id);

    expect(isNavigationPositionSafe(preferred[0], preferred[2], ROOM, travel)).toBe(true);
    expect(isNavigationSegmentSafe(xz(preferred), xz(target), ROOM, visibility)).toBe(false);
    const view = getGuidedView(display, displays, undefined, 1.7, 60, target)!;
    expect(isNavigationSegmentSafe(xz(view.position), xz(target), ROOM, visibility)).toBe(true);
    expect(view.position[2]).toBeLessThan(target[2] - 0.1);
  });

  it('keeps empty pedestals in the slotted gallery visibility model', () => {
    const slotted = presentGallery([{ ...display, position: [...GALLERY_SLOTS[1]!.position] }]).displays[0]!;
    const target: Vec3Tuple = [-7.4, 1.73, -9];
    const model: ModelFocusBounds = { center: [-7.8, 1.73, -9.4], radius: 6.7 };
    const fallback = getExhibitView(slotted, model, 1.7, 60)!;
    const offset = (model.radius * 1.15) / Math.sin(Math.PI / 6);
    const dx = target[0] - model.center[0];
    const dz = target[2] - model.center[2];
    const preferred: Vec3Tuple = [
      target[0] + (dx / Math.hypot(dx, dz)) * offset,
      fallback.position[1],
      target[2] + (dz / Math.hypot(dx, dz)) * offset,
    ];
    const travel = getGalleryColliders([slotted]);
    const visibility = getGalleryColliders([slotted], slotted.id);

    expect(travel).toHaveLength(5);
    expect(visibility).toHaveLength(4);
    expect(isNavigationPositionSafe(preferred[0], preferred[2], ROOM, travel)).toBe(true);
    expect(isNavigationSegmentSafe(xz(preferred), xz(target), ROOM, visibility)).toBe(false);

    const view = getGuidedView(slotted, [slotted], model, 1.7, 60, target)!;
    expect(isNavigationSegmentSafe(xz(view.position), xz(target), ROOM, visibility)).toBe(true);
    expect(isNavigationPositionSafe(view.position[0], view.position[2], ROOM, travel)).toBe(true);
  });

  it('returns null when other exhibits enclose the target and every view is occluded', () => {
    const blockers: Vec3Tuple[] = [
      [-0.95, 0, -0.6],
      [0.95, 0, -0.6],
      [0, 0, -1.55],
      [0, 0, 0.35],
    ];
    const displays = [
      display,
      ...blockers.map((position, index): MuseumDisplay => ({
        ...display,
        id: `blocker-${index}`,
        shape: 'cube',
        position,
      })),
    ];
    expect(
      isNavigationPositionSafe(
        hotspot[0],
        hotspot[2],
        ROOM,
        getGalleryColliders(displays, display.id),
      ),
    ).toBe(true);
    expect(getGuidedView(display, displays, undefined, 1.7, 60, hotspot)).toBeNull();
  });

  it('keeps wall and ceiling margins when the preferred position exceeds the envelope', () => {
    const nearWall: MuseumDisplay = { ...display, position: [5.5, 0, 0] };
    const wallTarget: Vec3Tuple = [6, 1.8, 0];
    const wallView = getGuidedView(nearWall, [nearWall], undefined, 1.7, 60, wallTarget)!;
    expect(wallView.position[0]).toBeGreaterThan(wallTarget[0] + 0.1);
    expect(wallView.position[0]).toBeLessThanOrEqual(ROOM.width / 2 - NAVIGATION.wallMargin);

    const nearCeiling: ModelFocusBounds = { center: [0, 11.51, 0], radius: 0.5 };
    const highView = getGuidedView(display, [display], nearCeiling, 1.7, 60)!;
    expect(highView.position[1]).toBe(ROOM.height - NAVIGATION.wallMargin);
  });

  it('rejects invalid aspect, FOV and rendered display positions', () => {
    for (const aspect of [0, -1, NaN, Infinity]) {
      expect(getGuidedView(display, [display], bounds, aspect, 60, hotspot)).toBeNull();
    }
    for (const fov of [0, -1, 180, 200, NaN, Infinity]) {
      expect(getGuidedView(display, [display], bounds, 1.7, fov, hotspot)).toBeNull();
    }
    for (const position of [
      [NaN, 0, 0],
      [20, 0, 0],
      [0, -1, 0],
    ] as Vec3Tuple[]) {
      const badDisplay = { ...display, position };
      expect(getGuidedView(badDisplay, [badDisplay], bounds, 1.7, 60, hotspot)).toBeNull();
    }
    expect(
      getGuidedView({ ...display, isOutsideRoom: true }, [display], bounds, 1.7, 60),
    ).toBeNull();
  });

  it('rejects invalid model bounds and hotspot targets', () => {
    for (const radius of [0, -1, NaN, Infinity]) {
      expect(getGuidedView(display, [display], { ...bounds, radius }, 1.7, 60)).toBeNull();
    }
    const badCenter: ModelFocusBounds = { ...bounds, center: [0, NaN, 0] };
    expect(getGuidedView(display, [display], badCenter, 1.7, 60)).toBeNull();
    for (const target of [
      [19, 1.8, 0],
      [0, 0.1, 0],
      [0, 11.9, 0],
      [0, Infinity, 0],
    ] as Vec3Tuple[]) {
      expect(getGuidedView(display, [display], bounds, 1.7, 60, target)).toBeNull();
    }
  });

  it('shares a single canonical implementation with guidedCameraPath, supports web 2-arg defaults, and clones output tuples', () => {
    expect(getGuidedViewFromPath).toBe(getGuidedView);
    const defaultView = getGuidedView(display, [display])!;
    const explicitView = getGuidedView(display, [display], undefined, 1.7, 60)!;
    expect(defaultView).toEqual(explicitView);

    const mutableBounds: ModelFocusBounds = { center: [0, 2, 0], radius: 1.1 };
    const mutableHotspot: Vec3Tuple = [0, 1.85, -0.55];
    const framed = getGuidedView(display, [display], mutableBounds, 1.7, 60, mutableHotspot)!;
    expect(framed.target).not.toBe(mutableHotspot);
    mutableHotspot[0] = 99;
    mutableBounds.center[1] = -99;
    expect(framed.target).toEqual([0, 1.85, -0.55]);
  });

  it.each([0.45, 0.5625, 0.75])(
    'frames all 5 slotted pedestals safely on mobile portrait aspect %f even when neighbouring pedestals are empty',
    (aspect) => {
      const fov = getMuseumFov(aspect);
      // Sparse slotted room: only S02 and S05 have exhibits; S01 (hero), S03, S04 remain empty physical obstacles.
      const sparseDisplays: MuseumDisplay[] = [1, 4].map((slotIdx) => {
        const slot = GALLERY_SLOTS[slotIdx]!;
        return {
          ...display,
          id: `slot-${slot.id}`,
          shape: 'cylinder',
          position: [slot.position[0], slot.position[1], slot.position[2]],
        };
      });
      const travelColliders = getGalleryColliders(sparseDisplays);
      expect(travelColliders).toHaveLength(5);

      for (const exhibit of sparseDisplays) {
        const modelBounds: ModelFocusBounds = {
          center: [exhibit.position[0], 1.74, exhibit.position[2]],
          radius: 0.9,
        };
        const view = getGuidedView(exhibit, sparseDisplays, modelBounds, aspect, fov)!;
        expect(view).not.toBeNull();
        const visibilityColliders = getGalleryColliders(sparseDisplays, exhibit.id);
        expect(visibilityColliders).toHaveLength(4);
        expect(
          isNavigationPositionSafe(view.position[0], view.position[2], ROOM, travelColliders),
        ).toBe(true);
        expect(
          isNavigationSegmentSafe(
            xz(view.position),
            xz(view.target),
            ROOM,
            visibilityColliders,
          ),
        ).toBe(true);
      }
    },
  );
});
