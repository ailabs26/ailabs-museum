import { Vector3 } from 'three';
import { presentGallery } from './galleryPresentation';
import { GALLERY_SLOTS } from './gallerySlots';
import { getGuidedView, type MuseumCameraView } from './guidedCameraView';
import {
  findNavigationPath,
  findSafeNavigationPoint,
  getDisplayColliders,
  getGalleryColliders,
  getFlightColliders,
  getGallerySlotColliders,
  isNavigationPositionSafe,
  isNavigationSegmentSafe,
  moveWithCollisions,
  planExhibitFocusRoute,
  planHotspotFocusRoute,
  sampleFocusRoute,
  type PlannedFocusRoute,
} from './museumCollision';
import {
  INITIAL_CAMERA_POSITION,
  NAVIGATION,
  type NavigationCollider,
  type Vec3Tuple,
} from './museumNavigation';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from './museumTypes';

const ROOM = MUSEUM_ROOM_SIZE;
const centerDisplay: MuseumDisplay = {
  id: 'one',
  title: 'Trống đồng',
  description: '',
  shape: 'torus',
  color: '#fff',
  position: [0, 0, 0],
};

function onSlot(id: string, slotIndex: number): MuseumDisplay {
  const slot = GALLERY_SLOTS[slotIndex]!;
  return {
    id,
    title: id,
    description: '',
    shape: 'cube',
    color: '#0F766E',
    position: [slot.position[0], slot.position[1], slot.position[2]],
  };
}

describe('museumCollision — chống xuyên tường/hiện vật & tìm đường an toàn (MOB-E6-06)', () => {
  it('chặn tunneling xuyên qua bục, cho phép trượt dọc bục và giới hạn tường mọi kích thước phòng', () => {
    const colliders = getDisplayColliders([centerDisplay]);
    const position = new Vector3(0, NAVIGATION.eyeHeight, 5);

    // Bước nhảy cực lớn 10m thẳng vào bục trung tâm -> phải dừng ngoài bán kính bục (> 1.45m).
    moveWithCollisions(position, 0, -10, ROOM, colliders);
    expect(position.z).toBeGreaterThan(1.45);

    // Trượt chéo dọc cạnh bục -> trục X vẫn tiến mượt.
    moveWithCollisions(position, 4, -1, ROOM, colliders);
    expect(position.x).toBeGreaterThan(3);

    // Đẩy vượt tường phòng nhỏ 10x12 -> kẹp trong tường và giữ nguyên độ cao mắt Y.
    moveWithCollisions(position, 100, 100, { width: 10, depth: 12, height: 5 }, []);
    expect(position.x).toBeLessThan(5);
    expect(position.z).toBeLessThan(6);
    expect(position.y).toBe(NAVIGATION.eyeHeight);
  });

  it('bảo vệ đủ 5 bục vật lý S01..S05 kể cả khi trống, không chồng lấn và đi được vòng quanh cả 4 mặt mỗi bục', () => {
    const colliders = getGalleryColliders([]);
    expect(colliders).toHaveLength(5);

    // Kiểm tra tọa độ biên bục trung tâm S01 khớp từng số lẻ với web.
    const hero = colliders[0]!;
    expect([hero.minX, hero.maxX, hero.minZ, hero.maxZ].map((v) => +v.toFixed(6))).toEqual([
      -2.97, 2.97, -4.57, 1.37,
    ]);

    // 5 bục không chồng lấn nhau.
    for (let i = 0; i < colliders.length; i++) {
      for (let j = i + 1; j < colliders.length; j++) {
        const a = colliders[i]!;
        const b = colliders[j]!;
        expect(
          a.maxX <= b.minX || b.maxX <= a.minX || a.maxZ <= b.minZ || b.maxZ <= a.minZ,
        ).toBe(true);
      }
    }

    // Điểm spawn ban đầu an toàn và đi tới được 4 mặt của toàn bộ 5 bục mà không cắt xuyên bất kỳ bục nào.
    const spawn = { x: INITIAL_CAMERA_POSITION[0], y: INITIAL_CAMERA_POSITION[2] };
    expect(isNavigationPositionSafe(spawn.x, spawn.y, ROOM, colliders)).toBe(true);
    for (const box of colliders) {
      const cx = (box.minX + box.maxX) / 2;
      const cz = (box.minZ + box.maxZ) / 2;
      const sides = [
        { x: cx, y: box.maxZ + 0.3 },
        { x: cx, y: box.minZ - 0.3 },
        { x: box.minX - 0.3, y: cz },
        { x: box.maxX + 0.3, y: cz },
      ];
      for (const point of sides) {
        const path = findNavigationPath(spawn, point, ROOM, colliders);
        expect(path).not.toBeNull();
        for (let k = 1; k < (path?.length ?? 0); k++) {
          expect(isNavigationSegmentSafe(path![k - 1]!, path![k]!, ROOM, colliders)).toBe(true);
        }
      }
    }
  });

  it('tìm đường vòng quanh bục chắn và trả null nếu đích nằm bên trong vật cản', () => {
    const colliders = getDisplayColliders([centerDisplay]);
    const path = findNavigationPath({ x: 0, y: 5 }, { x: 0, y: -5 }, ROOM, colliders);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(2);
    expect(path!.at(-1)).toEqual({ x: 0, y: -5 });

    // Kiểm tra dày đặc 100 điểm lấy mẫu trên từng đoạn: tuyệt đối không điểm nào lọt vào bục.
    for (let i = 1; i < path!.length; i++) {
      for (let sample = 0; sample <= 100; sample++) {
        const t = sample / 100;
        const px = path![i - 1]!.x * (1 - t) + path![i]!.x * t;
        const pz = path![i - 1]!.y * (1 - t) + path![i]!.y * t;
        expect(isNavigationPositionSafe(px, pz, ROOM, colliders)).toBe(true);
      }
    }

    expect(findNavigationPath({ x: 0, y: 5 }, { x: 0, y: 0 }, ROOM, colliders)).toBeNull();
  });

  it('giải thoát camera bị kẹt trong bục và bỏ qua duy nhất bục mục tiêu khi truyền exceptId', () => {
    const colliders = getDisplayColliders([centerDisplay]);
    const rescued = findSafeNavigationPoint({ x: 0, y: 0 }, ROOM, colliders);
    expect(rescued).not.toBeNull();
    expect(isNavigationPositionSafe(rescued!.x, rescued!.y, ROOM, colliders)).toBe(true);
    expect(Math.hypot(rescued!.x, rescued!.y)).toBeLessThan(2.1);

    const displays = [onSlot('a', 0), onSlot('b', 3)];
    const withoutA = getGalleryColliders(displays, 'a');
    expect(withoutA).toHaveLength(4);
    expect(isNavigationPositionSafe(0, -2, ROOM, withoutA)).toBe(true);
    expect(getGallerySlotColliders()).toHaveLength(5);
  });

  it('planExhibitFocusRoute dẫn camera từ lối vào vòng qua S01 đến tận S02 mà mọi điểm mẫu đều an toàn', () => {
    const { displays } = presentGallery(GALLERY_SLOTS.map((_, idx) => onSlot(`ex-${idx}`, idx)));
    const colliders = getGalleryColliders(displays);
    const route = planExhibitFocusRoute(INITIAL_CAMERA_POSITION, displays[1]!, displays, ROOM);
    expect(route).not.toBeNull();

    for (let step = 0; step <= 50; step++) {
      const sample = sampleFocusRoute(route!, step / 50);
      expect(isNavigationPositionSafe(sample.x, sample.y, ROOM, colliders)).toBe(true);
    }
  });

  it('cả Đến gần và hotspot rời bục ở cùng một điểm trước khi hạ độ cao', () => {
    const displays = [centerDisplay];
    const colliders = getFlightColliders(displays);
    const above: Vec3Tuple = [0, 4.2, 0];
    const view: MuseumCameraView = { position: [4, 2.25, 0], target: [0, 2, 0] };
    const exhibit = planExhibitFocusRoute(above, centerDisplay, displays);
    const hotspot = planHotspotFocusRoute(above, view, colliders);
    const exit = exhibit!.path[0]!;
    expect(hotspot!.path[0]).toEqual(exit);
    expect(isNavigationPositionSafe(exit.x, exit.y, ROOM, colliders)).toBe(true);
    expect(planExhibitFocusRoute([0, 2, 0], centerDisplay, displays)).toBeNull();
  });

  it('giữ nguyên đích ngắm hiện vật của nút Đến gần cho quỹ đạo không bị chắn', () => {
    const route = planExhibitFocusRoute(INITIAL_CAMERA_POSITION, centerDisplay, [centerDisplay])!;
    expect(route.target).toEqual([0, 2.16, 0]);
    expect(route.destinationY).toBeCloseTo(2.16 + 3.4 * Math.cos(1.35));
    expect(sampleFocusRoute(route, 1)).toEqual({ x: 0, y: 3.4 * Math.sin(1.35) });
  });
});

describe('planHotspotFocusRoute', () => {
  const view: MuseumCameraView = { position: [4, 2.25, 0], target: [3.5, 1.8, -1] };
  const start: Vec3Tuple = [-4, 2, 0];
  const xz = ([x, , z]: Vec3Tuple) => ({ x, y: z });

  function expectSafeRoute(
    route: PlannedFocusRoute,
    from: Vec3Tuple,
    destination: MuseumCameraView,
    colliders: readonly NavigationCollider[],
  ) {
    expect(route.path[0]).toEqual(xz(from));
    expect(route.path.at(-1)).toEqual(xz(destination.position));
    expect(route.destinationY).toBe(destination.position[1]);
    expect(route.target).toEqual(destination.target);
    expect(route.lengths[0]).toBe(0);
    expect(route.lengths.at(-1)).toBe(route.totalLength);
    for (let i = 1; i < route.path.length; i++) {
      expect(isNavigationSegmentSafe(route.path[i - 1]!, route.path[i]!, ROOM, colliders)).toBe(
        true,
      );
    }
    for (let sample = 0; sample <= 100; sample++) {
      const { x, y: z } = sampleFocusRoute(route, sample / 100);
      expect(isNavigationPositionSafe(x, z, ROOM, colliders)).toBe(true);
    }
  }

  it('uses a direct route when safe and keeps exact endpoints when travel is very short', () => {
    const route = planHotspotFocusRoute(start, view, [])!;
    expect(route.path).toEqual([xz(start), xz(view.position)]);
    expect(route.totalLength).toBe(8);
    expectSafeRoute(route, start, view, []);

    const nearby: Vec3Tuple = [view.position[0] - 1e-8, view.position[1], view.position[2]];
    const shortRoute = planHotspotFocusRoute(nearby, view, [])!;
    expect(shortRoute.totalLength).toBeGreaterThan(0);
    expect(sampleFocusRoute(shortRoute, 0)).toEqual(xz(nearby));
    expect(sampleFocusRoute(shortRoute, 0.5).x).toBeGreaterThan(nearby[0]);
    expect(sampleFocusRoute(shortRoute, 1)).toEqual(xz(view.position));
  });

  it('makes a route for a pure orientation change or coincident horizontal endpoints', () => {
    const still = planHotspotFocusRoute(view.position, view, [])!;
    expect(still.totalLength).toBe(0);
    expect(sampleFocusRoute(still, 0.5)).toEqual(xz(view.position));
    expectSafeRoute(still, view.position, view, []);
    const sameXZ: Vec3Tuple = [view.position[0], 4.59, view.position[2]];
    expectSafeRoute(planHotspotFocusRoute(sameXZ, view, [])!, sameXZ, view, []);
  });

  it('routes around the target exhibit even though its collider is omitted from line of sight', () => {
    const target: Vec3Tuple = [0, 2.2, -0.8];
    const guidedView = getGuidedView(centerDisplay, [centerDisplay], undefined, 1.7, 60, target)!;
    const colliders = getGalleryColliders([centerDisplay]);
    const visibility = getGalleryColliders([centerDisplay], centerDisplay.id);
    expect(isNavigationSegmentSafe(xz(guidedView.position), xz(target), ROOM, visibility)).toBe(
      true,
    );
    expect(
      isNavigationSegmentSafe(
        xz(INITIAL_CAMERA_POSITION),
        xz(guidedView.position),
        ROOM,
        colliders,
      ),
    ).toBe(false);

    const route = planHotspotFocusRoute(INITIAL_CAMERA_POSITION, guidedView, colliders)!;
    expect(route.path.length).toBeGreaterThan(2);
    expectSafeRoute(route, INITIAL_CAMERA_POSITION, guidedView, colliders);
  });

  it('routes around every obstacle on the direct path', () => {
    const colliders = [
      { minX: -2, maxX: -0.5, minZ: -2, maxZ: 1 },
      { minX: 0.5, maxX: 2, minZ: -1, maxZ: 2 },
    ];
    for (const obstacle of colliders) {
      expect(isNavigationSegmentSafe(xz(start), xz(view.position), ROOM, [obstacle])).toBe(false);
    }
    const route = planHotspotFocusRoute(start, view, colliders)!;
    expect(route.path.length).toBeGreaterThan(2);
    expectSafeRoute(route, start, view, colliders);
  });

  it('avoids empty plinths and accepts the existing recovery result for a trapped pose', () => {
    const exhibit = onSlot('occupied', 1);
    const colliders = getGalleryColliders([exhibit]);
    const overEmptyPlinth: Vec3Tuple = [0, 1.7, -1.6];
    const chosenView: MuseumCameraView = { position: [0, 1.9, -5.2], target: [-3.8, 1.9, -4.2] };
    expect(
      isNavigationSegmentSafe(
        xz(INITIAL_CAMERA_POSITION),
        xz(chosenView.position),
        ROOM,
        colliders,
      ),
    ).toBe(false);
    expectSafeRoute(
      planHotspotFocusRoute(INITIAL_CAMERA_POSITION, chosenView, colliders)!,
      INITIAL_CAMERA_POSITION,
      chosenView,
      colliders,
    );

    expect(planHotspotFocusRoute(overEmptyPlinth, chosenView, colliders)).toBeNull();
    const safe = findSafeNavigationPoint(xz(overEmptyPlinth), ROOM, colliders)!;
    const recovered: Vec3Tuple = [safe.x, overEmptyPlinth[1], safe.y];
    expectSafeRoute(
      planHotspotFocusRoute(recovered, chosenView, colliders)!,
      recovered,
      chosenView,
      colliders,
    );
  });

  it('keeps a safe camera in place for unsafe or unreachable destinations', () => {
    const obstacle = { minX: -1, maxX: 1, minZ: -18, maxZ: 18 };
    expect(planHotspotFocusRoute(start, view, [obstacle])).toBeNull();
    expect(
      planHotspotFocusRoute(start, { ...view, position: [0, 2.25, 0] }, [obstacle]),
    ).toBeNull();
    expect(planHotspotFocusRoute(start, { ...view, position: [17.5, 2.25, 0] }, [])).toBeNull();
    expect(planHotspotFocusRoute(start, { ...view, position: [4, 11.8, 0] }, [])).toBeNull();
  });

  it('rejects malformed start, target, room and collider geometry', () => {
    expect(planHotspotFocusRoute([NaN, 2, 0], view, [])).toBeNull();
    expect(planHotspotFocusRoute([-4, 0.3, 0], view, [])).toBeNull();
    expect(planHotspotFocusRoute(start, { ...view, target: [0, Infinity, 0] }, [])).toBeNull();
    expect(planHotspotFocusRoute(start, { ...view, target: view.position }, [])).toBeNull();
    expect(planHotspotFocusRoute(start, view, [], { ...ROOM, height: Infinity })).toBeNull();
    expect(
      planHotspotFocusRoute(start, view, [{ minX: 0, maxX: NaN, minZ: -1, maxZ: 1 }]),
    ).toBeNull();
  });
});
