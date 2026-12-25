import { fireEvent, render, screen } from '@testing-library/react-native';
import { Euler, PerspectiveCamera, Vector3 } from 'three';
import {
  INITIAL_CAMERA_POSITION,
  NAVIGATION,
  NavigationGestures,
  createNavigationInput,
  getMuseumFov,
  type CameraAction,
} from './museumNavigation';
import { presentGallery } from './galleryPresentation';
import { GALLERY_SLOTS } from './gallerySlots';
import { getGuidedView } from './guidedCameraView';
import { getFlightColliders, getGalleryColliders, isNavigationPositionSafe, isNavigationSegmentSafe } from './museumCollision';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from './museumTypes';
import {
  TouchCameraController,
  type FocusHotspotRequest,
  type TouchCameraControllerProps,
} from './TouchCameraController';
import { TouchNavigationHud } from './TouchNavigationHud';

type FrameFn = (state: unknown, delta: number) => void;
const mockInvalidate = jest.fn();
let mockFrameCb: FrameFn | null = null;
const mockCamera = new PerspectiveCamera(60, 0.5, 0.1, 100);
let mockSize = { width: 390, height: 844 };

jest.mock('@react-three/fiber/native', () => ({
  useFrame: (cb: FrameFn) => {
    mockFrameCb = cb;
  },
  useThree: () => ({
    camera: mockCamera,
    size: mockSize,
    invalidate: mockInvalidate,
  }),
}));

beforeEach(() => {
  mockFrameCb = null;
  mockSize = { width: 390, height: 844 };
  mockCamera.position.set(...INITIAL_CAMERA_POSITION);
  mockCamera.rotation.set(0, 0, 0);
  mockCamera.updateMatrixWorld();
});

describe('TouchCameraController & TouchNavigationHud (MOB-E6-05)', () => {
  it('cập nhật FOV màn dọc, xoay mượt qua useFrame và phản hồi lệnh nút rời / reset', () => {
    const input = createNavigationInput();
    const commandRef: { current: ((action: CameraAction) => void) | null } = { current: null };

    render(<TouchCameraController input={input} commandHandler={commandRef} reducedMotion={false} />);

    // Màn hình dọc 390x844 phải mở rộng FOV > 60° (≤ 82°).
    expect(mockCamera.fov).toBeGreaterThan(60);
    expect(mockCamera.fov).toBeLessThanOrEqual(82);

    // Kéo xoay góc nhìn cảm ứng + đẩy joystick tiến về phía trước.
    input.look.x = 0.25;
    input.joystick.y = 1;
    const zBefore = mockCamera.position.z;
    for (let i = 0; i < 20; i++) {
      mockFrameCb?.({}, 1 / 60);
    }
    expect(mockCamera.position.z).toBeLessThan(zBefore);
    expect(mockCamera.quaternion.y).not.toBe(0);

    // Nút điều khiển rời: tiến và đặt lại góc nhìn.
    commandRef.current?.('forward');
    commandRef.current?.('left');
    commandRef.current?.('reset');
    expect(mockCamera.position.toArray()).toEqual(INITIAL_CAMERA_POSITION);
  });

  it('wakes for controls, runs through inertia and stops scheduling frames at rest', () => {
    const input = createNavigationInput();
    const commandHandler: TouchCameraControllerProps['commandHandler'] = { current: null };
    render(<TouchCameraController {...{ input, commandHandler }} />);
    mockInvalidate.mockClear();
    mockFrameCb?.({}, 1 / 60);
    expect(mockInvalidate).not.toHaveBeenCalled();

    input.wake();
    input.joystick.y = 1;
    expect(mockInvalidate).toHaveBeenCalled();
    mockInvalidate.mockClear();
    mockFrameCb?.({}, 1 / 60);
    expect(mockInvalidate).toHaveBeenCalled();
    input.joystick.y = 0;
    const before = mockCamera.position.z;
    for (let i = 0; i < 120 && mockInvalidate.mock.calls.length; i++) {
      mockInvalidate.mockClear();
      mockFrameCb?.({}, 1 / 60);
    }
    expect(mockCamera.position.z).toBeLessThan(before);
    expect(mockInvalidate).not.toHaveBeenCalled();
    commandHandler.current?.('reset');
    expect(mockInvalidate).toHaveBeenCalled();
  });

  it('flies over the centre plinth, holds height while moving and descends only in free space', () => {
    const input = createNavigationInput();
    const commandHandler: TouchCameraControllerProps['commandHandler'] = { current: null };
    const colliders = getFlightColliders([]);
    render(<TouchCameraController {...{ input, commandHandler, colliders }} />);
    const frames = (count: number) => {
      for (let i = 0; i < count; i++) mockFrameCb?.({}, 1 / 60);
    };
    input.lift = 1;
    frames(160);
    const ceiling = MUSEUM_ROOM_SIZE.height - NAVIGATION.wallMargin;
    expect(mockCamera.position.y).toBe(ceiling);
    input.lift = 0;
    input.joystick.y = 1;
    frames(219);
    input.joystick.y = 0;
    frames(40);
    expect(mockCamera.position.y).toBe(ceiling);
    expect(mockCamera.position.z).toBeCloseTo(-2.025, 2);
    input.lift = -1;
    frames(160);
    expect(mockCamera.position.y).toBeGreaterThanOrEqual(colliders[0]!.maxY!);
    expect(mockCamera.position.y).toBeLessThan(ceiling);
    commandHandler.current?.('reset');
    expect(input.lift).toBe(0);
    commandHandler.current?.('lower');
    expect(mockCamera.position.y).toBeLessThan(INITIAL_CAMERA_POSITION[1]);
    commandHandler.current?.('raise');
    expect(mockCamera.position.y).toBeCloseTo(INITIAL_CAMERA_POSITION[1]);
  });

  it('tôn trọng reducedMotion bằng cách khớp ngay góc nhìn không quán tính', () => {
    const input = createNavigationInput();
    const commandRef: { current: ((action: CameraAction) => void) | null } = { current: null };

    render(<TouchCameraController input={input} commandHandler={commandRef} reducedMotion />);

    input.look.x = 0.3;
    mockFrameCb?.({}, 1 / 60);
    // Ở chế độ reducedMotion, blend = 1 nên 1 frame đã xoay tới đúng góc đích (yaw ≈ -0.3).
    expect(Math.abs(mockCamera.rotation.y)).toBeGreaterThan(0.25);
  });

  it('TouchNavigationHud phát đúng sự kiện CameraAction khi nhấn các nút tiếp cận', () => {
    const input = createNavigationInput();
    const gestures = new NavigationGestures();
    const onAction = jest.fn();

    render(<TouchNavigationHud input={input} gestures={gestures} onAction={onAction} />);

    expect(screen.getByTestId('touch-look-surface')).toBeOnTheScreen();
    expect(screen.getByTestId('virtual-joystick')).toBeOnTheScreen();

    fireEvent.press(screen.getByRole('button', { name: 'Quay camera sang trái' }));
    fireEvent.press(screen.getByRole('button', { name: 'Bước tiến về phía trước' }));
    fireEvent.press(screen.getByRole('button', { name: 'Bước lùi về phía sau' }));
    fireEvent.press(screen.getByRole('button', { name: 'Quay camera sang phải' }));
    fireEvent.press(screen.getByRole('button', { name: 'Đặt lại góc nhìn ban đầu' }));

    expect(onAction.mock.calls.map((c) => c[0])).toEqual([
      'left',
      'forward',
      'back',
      'right',
      'reset',
    ]);
  });

  it('chạy lộ trình focus vòng quanh bục và tự giải thoát nếu camera khởi tạo trong bục (MOB-E6-06)', () => {
    const input = createNavigationInput();
    const commandRef: { current: ((action: CameraAction) => void) | null } = { current: null };
    const { displays } = presentGallery(GALLERY_SLOTS.map((slot, idx): MuseumDisplay => ({
      id: `ex-${idx}`,
      title: slot.label,
      description: '',
      shape: 'cube',
      color: '#0F766E',
      position: [slot.position[0], slot.position[1], slot.position[2]],
    })));
    const colliders = getFlightColliders(displays);

    // Đặt camera cố ý kẹt giữa tâm bục S01 (0, -2) -> controller phải tự đẩy ra biên an toàn.
    mockCamera.position.set(0, 1.7, -2);
    const { rerender } = render(
      <TouchCameraController
        input={input}
        commandHandler={commandRef}
        colliders={colliders}
        reducedMotion={false}
      />,
    );
    expect(
      isNavigationPositionSafe(mockCamera.position.x, mockCamera.position.z, MUSEUM_ROOM_SIZE, colliders),
    ).toBe(true);

    // Kích hoạt focus tới hiện vật S03 và chạy nhiều khung hình -> camera di chuyển an toàn.
    rerender(
      <TouchCameraController
        input={input}
        commandHandler={commandRef}
        colliders={colliders}
        reducedMotion={false}
        focusRequest={{ exhibit: displays[2]!, displays, issuedAt: 100 }}
      />,
    );
    for (let i = 0; i < 60; i++) {
      mockFrameCb?.({}, 1 / 30);
      expect(
        isNavigationPositionSafe(
          mockCamera.position.x,
          mockCamera.position.z,
          MUSEUM_ROOM_SIZE,
          colliders,
        ),
      ).toBe(true);
    }
  });
});

describe('Authored hotspot camera focus (MOB-E7-04)', () => {
  const exhibit: MuseumDisplay = {
    id: 'target',
    roomId: 'room',
    title: 'Trống đồng',
    description: '',
    shape: 'cube',
    color: '#0F766E',
    position: [0, 0, -2],
    presentation: { footprintRadius: 1.22, baseY: 1.14, scale: 1 },
  };
  const displays = [exhibit];
  const colliders = getGalleryColliders(displays);
  const backGeometry = { exhibit, displays, target: [0, 1.66, -2.5] as [number, number, number] };
  const frontGeometry = { exhibit, displays, target: [0, 1.66, -1.5] as [number, number, number] };

  function request(
    hotspotId = 'back',
    geometry: FocusHotspotRequest['geometry'] = backGeometry,
    manualInputVersion = 0,
  ): FocusHotspotRequest {
    return {
      kind: 'hotspot',
      selection: { roomId: 'room', exhibitId: exhibit.id, hotspotId, issuedAt: 100 },
      manualInputVersion,
      geometry,
    };
  }

  function mount(focusRequest: FocusHotspotRequest | null, options?: Partial<TouchCameraControllerProps>) {
    const input = createNavigationInput();
    const commandHandler: TouchCameraControllerProps['commandHandler'] = { current: null };
    const view = (nextRequest: TouchCameraControllerProps['focusRequest'], reducedMotion = false) => (
      <TouchCameraController
        input={input}
        commandHandler={commandHandler}
        colliders={colliders}
        {...options}
        focusRequest={nextRequest}
        reducedMotion={reducedMotion}
      />
    );
    const rendered = render(view(focusRequest, options?.reducedMotion));
    return {
      input,
      commandHandler,
      unmount: rendered.unmount,
      update: (nextRequest: TouchCameraControllerProps['focusRequest'], reducedMotion = options?.reducedMotion) =>
        rendered.rerender(view(nextRequest, reducedMotion)),
    };
  }

  function advanceFrames(frames: number, delta = 1 / 60) {
    for (let i = 0; i < frames; i++) mockFrameCb?.({}, delta);
  }

  function expectFocusedOn(geometry: typeof backGeometry) {
    const aspect = mockSize.width / mockSize.height;
    const expected = getGuidedView(exhibit, displays, undefined, aspect, getMuseumFov(aspect), geometry.target);
    expect(expected).not.toBeNull();
    expect(mockCamera.position.toArray()).toEqual(expected!.position);
    const actualDirection = mockCamera.getWorldDirection(new Vector3());
    const expectedDirection = new Vector3(...geometry.target).sub(mockCamera.position).normalize();
    expect(actualDirection.distanceTo(expectedDirection)).toBeLessThan(1e-7);
  }

  it.each([30, 60, 120])('travels around the target pedestal and focuses at %i FPS', (fps) => {
    const initialRotation = mockCamera.quaternion.clone();
    mount(request());
    const lastRotation = initialRotation.clone();
    let passedAroundPedestal = false;
    for (let i = 0; i < 3 * fps; i++) {
      advanceFrames(1, 1 / fps);
      expect(mockCamera.position.toArray().every(Number.isFinite)).toBe(true);
      expect(mockCamera.quaternion.toArray().every(Number.isFinite)).toBe(true);
      expect(isNavigationPositionSafe(mockCamera.position.x, mockCamera.position.z, MUSEUM_ROOM_SIZE, colliders)).toBe(true);
      expect(mockCamera.position.y).toBeGreaterThanOrEqual(NAVIGATION.wallMargin);
      expect(mockCamera.position.y).toBeLessThanOrEqual(MUSEUM_ROOM_SIZE.height - NAVIGATION.wallMargin);
      expect(lastRotation.angleTo(mockCamera.quaternion)).toBeLessThan(0.15);
      lastRotation.copy(mockCamera.quaternion);
      if (Math.abs(mockCamera.position.x) > 1.2) passedAroundPedestal = true;
    }
    expect(passedAroundPedestal).toBe(true);
    expectFocusedOn(backGeometry);
    expect(new Euler().setFromQuaternion(mockCamera.quaternion, 'YXZ').z).toBeCloseTo(0);
  });

  it('uses actual viewport geometry and replans an active focus on resize', () => {
    const focus = request('front', frontGeometry);
    const { update } = mount(focus);
    advanceFrames(24);
    const beforeResize = mockCamera.position.clone();
    mockSize = { width: 844, height: 390 };
    update(focus);
    expect(mockCamera.fov).toBe(60);
    expect(mockCamera.position.equals(beforeResize)).toBe(true);
    advanceFrames(180);
    expectFocusedOn(frontGeometry);

    const finished = mockCamera.position.clone();
    mockSize = { width: 390, height: 390 };
    update(focus);
    advanceFrames(180);
    expect(mockCamera.position.equals(finished)).toBe(true);
  });

  it('uses the validated endpoint on the next frame after reduced motion is enabled', () => {
    const focus = request();
    const { commandHandler, update } = mount(focus);
    advanceFrames(12);
    const partial = mockCamera.position.clone();
    update(focus, true);
    expect(mockCamera.position.equals(partial)).toBe(true);
    advanceFrames(1);
    expectFocusedOn(backGeometry);

    const ahead = mockCamera.getWorldDirection(new Vector3());
    const beforeStep = mockCamera.position.clone();
    commandHandler.current?.('forward');
    const step = mockCamera.position.clone().sub(beforeStep);
    expect(step.dot(ahead)).toBeGreaterThan(0.5);
    advanceFrames(60);
    expect(mockCamera.position.distanceTo(beforeStep)).toBeCloseTo(0.6);
  });

  it('uses resized framing for a reduced-motion request before its first frame', () => {
    const focus = request('front', frontGeometry);
    const { update } = mount(focus, { reducedMotion: true });
    expect(mockCamera.position.toArray()).toEqual(INITIAL_CAMERA_POSITION);
    mockSize = { width: 720, height: 480 };
    update(focus);
    advanceFrames(1);
    expectFocusedOn(frontGeometry);
  });

  it('corrects the initial reduced-motion snap once when the story viewport arrives a frame later', () => {
    const focus = request('front', frontGeometry);
    const { update } = mount(focus, { reducedMotion: true });
    advanceFrames(1);
    const portrait = mockCamera.position.clone();

    mockSize = { width: 720, height: 480 };
    update(focus);
    advanceFrames(1);
    expectFocusedOn(frontGeometry);
    const reframed = mockCamera.position.clone();
    expect(reframed.distanceTo(portrait)).toBeGreaterThan(0.2);

    mockSize = { width: 420, height: 830 };
    update(focus);
    advanceFrames(1);
    expect(mockCamera.position.equals(reframed)).toBe(true);
  });

  it('keeps manual control if the viewport changes after a reduced-motion snap', () => {
    const focus = request('front', frontGeometry);
    const { input, update } = mount(focus, { reducedMotion: true });
    advanceFrames(1);
    input.wake();
    const manual = mockCamera.position.clone();

    mockSize = { width: 720, height: 480 };
    update(focus);
    advanceFrames(1);
    expect(mockCamera.position.equals(manual)).toBe(true);
  });

  it('rechecks a reduced-motion view that could not fit before the viewport resized', () => {
    mockSize = { width: 24, height: 900 };
    const focus = request('front', frontGeometry);
    const { update } = mount(focus, { reducedMotion: true });
    advanceFrames(1);
    expect(mockCamera.position.toArray()).toEqual(INITIAL_CAMERA_POSITION);

    mockSize = { width: 720, height: 480 };
    update(focus);
    advanceFrames(1);
    expectFocusedOn(frontGeometry);
  });

  it('completes in-flight focus despite rerenders with the same request identity and geometry', () => {
    const focus = request();
    const { update } = mount(focus);
    for (let i = 0; i < 18; i++) {
      advanceFrames(10);
      update({ ...focus });
    }
    expectFocusedOn(backGeometry);
  });

  it('handles a pure orientation focus over the shortest yaw arc', () => {
    const aspect = mockSize.width / mockSize.height;
    const view = getGuidedView(exhibit, displays, undefined, aspect, getMuseumFov(aspect), backGeometry.target)!;
    mockCamera.position.set(...view.position);
    mockCamera.rotation.set(0.1, Math.PI - 0.04, 0, 'YXZ');
    const initialRotation = mockCamera.quaternion.clone();
    mount(request());
    for (let i = 0; i < 60; i++) {
      advanceFrames(1);
      expect(mockCamera.position.toArray()).toEqual(view.position);
      expect(initialRotation.angleTo(mockCamera.quaternion)).toBeLessThan(0.5);
    }
    expectFocusedOn(backGeometry);
  });

  it('clamps a large background delta before executing the transition', () => {
    mount(request());
    advanceFrames(1, 5);
    const afterLargeDelta = mockCamera.position.clone();
    expect(afterLargeDelta.distanceTo(new Vector3(...INITIAL_CAMERA_POSITION))).toBeGreaterThan(0);
    expect(afterLargeDelta.distanceTo(new Vector3(...INITIAL_CAMERA_POSITION))).toBeLessThan(0.1);
    advanceFrames(1, Number.NaN);
    expect(mockCamera.position.equals(afterLargeDelta)).toBe(true);
    advanceFrames(180);
    expectFocusedOn(backGeometry);
  });

  it('arrives on time at a low frame rate', () => {
    mount(request());
    advanceFrames(20, 0.25);
    expectFocusedOn(backGeometry);
  });

  it('keeps each frame step clear when the clamped delta crosses a pedestal corner', () => {
    mount(request());
    for (let i = 0; i < 60; i++) {
      const before = { x: mockCamera.position.x, y: mockCamera.position.z };
      advanceFrames(1, NAVIGATION.maxDelta);
      const after = { x: mockCamera.position.x, y: mockCamera.position.z };
      expect(isNavigationSegmentSafe(before, after, MUSEUM_ROOM_SIZE, colliders)).toBe(true);
    }
    expectFocusedOn(backGeometry);
  });

  it.each(['drag', 'pinch', 'joystick', 'button', 'reset', 'background'] as const)(
    'cancels active focus on %s and never restarts it when rerendered',
    (gesture) => {
      const focus = request();
      const { input, update, commandHandler } = mount(focus);
      advanceFrames(30);
      if (gesture === 'drag') input.look.x = 0.2;
      if (gesture === 'pinch') input.dolly = 0.25;
      if (gesture === 'joystick') input.joystick.y = 0.7;
      if (gesture === 'reset') commandHandler.current?.('reset');
      if (gesture === 'button') {
        const beforeTurn = mockCamera.quaternion.clone();
        commandHandler.current?.('left');
        expect(beforeTurn.angleTo(mockCamera.quaternion)).toBeCloseTo(45 * NAVIGATION.touchSensitivity);
      }
      if (gesture === 'background') input.stop();
      advanceFrames(1);
      input.joystick.y = 0;
      advanceFrames(180);
      const stopped = mockCamera.position.clone();
      update({ ...focus, geometry: { ...backGeometry } });
      advanceFrames(180);
      expect(stopped.distanceTo(mockCamera.position)).toBeLessThan(1e-7);
      expect(stopped.z).toBeGreaterThan(0);
      if (gesture === 'reset') expect(mockCamera.position.toArray()).toEqual(INITIAL_CAMERA_POSITION);

      update(request('back', backGeometry, input.manualInputVersion));
      advanceFrames(180);
      expectFocusedOn(backGeometry);
    },
  );

  it('holds for readiness, consumes manual cancellation and allows a new request with the same timestamp', () => {
    const pending = request('back', null);
    const { input, update } = mount(pending);
    advanceFrames(60);
    expect(mockCamera.position.toArray()).toEqual(INITIAL_CAMERA_POSITION);
    input.wake();
    update({ ...pending, geometry: backGeometry });
    advanceFrames(180);
    expect(mockCamera.position.toArray()).toEqual(INITIAL_CAMERA_POSITION);

    const nextPending = request('back', null, input.manualInputVersion);
    update(nextPending);
    update({ ...nextPending, geometry: backGeometry });
    advanceFrames(180);
    expectFocusedOn(backGeometry);
  });

  it('honors manual input that arrives between selection and its first Canvas commit', () => {
    const { input, update } = mount(null);
    const focus = request('back', backGeometry, input.manualInputVersion);
    input.wake();
    update(focus);
    advanceFrames(180);
    expect(mockCamera.position.toArray()).toEqual(INITIAL_CAMERA_POSITION);

    update(request('back', backGeometry, input.manualInputVersion));
    advanceFrames(180);
    expectFocusedOn(backGeometry);
  });

  it('supersedes at the current pose and cancels on close or an unavailable newer request', () => {
    const first = request();
    const second = request('front', frontGeometry);
    const { update } = mount(first);
    advanceFrames(30);
    const inFlight = mockCamera.position.clone();
    update(second);
    expect(mockCamera.position.equals(inFlight)).toBe(true);
    advanceFrames(180);
    expectFocusedOn(frontGeometry);

    update(request());
    advanceFrames(30);
    const poseToKeep = mockCamera.position.clone();
    update(request('bad', 'unavailable'));
    advanceFrames(180);
    expect(mockCamera.position.equals(poseToKeep)).toBe(true);

    update(request());
    advanceFrames(30);
    const closedPose = mockCamera.position.clone();
    update(null);
    advanceFrames(180);
    expect(mockCamera.position.equals(closedPose)).toBe(true);
  });

  it('holds the pose when no safe route exists and clears bindings on unmount', () => {
    const blocker = { minX: -17.5, maxX: 17.5, minZ: 1, maxZ: 2 };
    const { unmount, commandHandler, input } = mount(request(), { colliders: [...colliders, blocker] });
    advanceFrames(180);
    expect(mockCamera.position.toArray()).toEqual(INITIAL_CAMERA_POSITION);
    const boundWake = input.wake;
    unmount();
    expect(commandHandler.current).toBeNull();
    expect(input.wake).not.toBe(boundWake);
  });
});
