import { act, createElement } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_CAMERA_POSITION } from '@/helpers/museumCamera';
import { createNavigationInput, isNavigationPositionSafe, isNavigationSegmentSafe } from '@/helpers/museumNavigation';
import { NavigationGestures } from '@/helpers/navigationGestures';
import { getGalleryColliders, presentGallery } from '@/helpers/gallerySlots';
import type { GuidedCameraBinding, GuidedCameraRequest } from '@/hooks/useGuidedCameraTour';
import type { ExhibitSearchBinding, ExhibitSearchRequest } from '@/hooks/useExhibitSearchNavigation';
import { cleanupHooks } from '@/hooks/renderHook.testHelper';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from '@/interfaces/museumScene';
import { makeDisplay } from './componentTree.testHelper';
import { MuseumControls } from './MuseumControls';
import { cleanupScenes, installSceneDom, mountScene } from './scene.testHelper';

type ControlsProps = Parameters<typeof MuseumControls>[0];
/** Bục giữa phòng chắn đường thẳng từ cửa vào tới bục phía sau. */
const DISPLAYS = presentGallery([makeDisplay('giữa', { position: [0, 0, -2] }), makeDisplay('sau', { position: [4.3, 0, -4.2] })]).displays;
const [CENTRE, BACK] = DISPLAYS;
const COLLIDERS = getGalleryColliders(DISPLAYS);
const isSafe = (position: Vector3) => isNavigationPositionSafe(position.x, position.z, MUSEUM_ROOM_SIZE, COLLIDERS);

/** Góc lệch (rad) giữa hướng camera nhìn và hiện vật, tính trên mặt sàn. */
function headingError(camera: PerspectiveCamera, display: MuseumDisplay) {
  const direction = camera.getWorldDirection(new Vector3());
  const to = new Vector3(...display.position).sub(camera.position);
  const difference = Math.atan2(direction.x, direction.z) - Math.atan2(to.x, to.z);
  return Math.abs(Math.atan2(Math.sin(difference), Math.cos(difference)));
}

describe('MuseumControls', () => {
  let input: ReturnType<typeof createNavigationInput>;
  const onModeChange = vi.fn(), onReady = vi.fn();
  function setup(options?: { reduced?: boolean }) {
    installSceneDom(options);
    vi.useFakeTimers({ toFake: ['performance'], now: 0 });
    vi.advanceTimersByTime(1000);
    input = createNavigationInput();
  }
  beforeEach(() => { vi.clearAllMocks(); setup(); });
  afterEach(() => { cleanupScenes(); cleanupHooks(); vi.useRealTimers(); });

  const FAR: [number, number, number] = [-3, 1.7, 9];
  function mount(extra: Partial<ControlsProps> = {}, position = FAR) {
    const base: ControlsProps = {
      displays: DISPLAYS, input, gestures: new NavigationGestures(), commandHandler: { current: null }, handledHotspotFocus: { current: null },
      selectionIssuedAt: 0, onModeChange, onActiveChange: vi.fn(), onReady, ...extra,
    };
    let current = base;
    const scene = mountScene(createElement(MuseumControls, current), { position });
    // Phòng mở màn bằng một cú lia ngắn: cho chạy hết rồi đặt khách về chỗ test cần.
    vi.advanceTimersByTime(5000);
    scene.frames(2);
    scene.camera.position.set(...position);
    onModeChange.mockClear();
    return {
      ...scene, base,
      update: (next: Partial<ControlsProps>) => { current = { ...current, ...next }; scene.rerender(createElement(MuseumControls, current)); },
      command: (action: Parameters<NonNullable<ControlsProps['commandHandler']['current']>>[0]) => { act(() => { base.commandHandler.current!(action); }); },
      /** Cho cảnh chạy (cả đồng hồ lẫn khung hình) tới khi đủ `seconds`, kiểm từng khung. */
      play: (seconds: number, each?: () => void) => scene.frames(Math.round(seconds * 60), 1 / 60, () => { vi.advanceTimersByTime(1000 / 60); each?.(); }),
    };
  }
  const lastMode = () => onModeChange.mock.lastCall?.[0];

  describe('đi tới hiện vật khách vừa chọn', () => {
    it('vòng qua bục chắn đường, không khung hình nào xuyên bục, tới nơi thì nhìn thẳng hiện vật', () => {
      const view = mount({}, [-6, 1.7, 5]);
      view.update({ selectedDisplay: BACK, selectionIssuedAt: performance.now() + 1 });
      expect(lastMode()).toBe('focusing');
      const start = view.camera.position.clone();
      let unsafe = 0;
      view.play(1.5, () => { if (!isSafe(view.camera.position)) unsafe += 1; });
      expect(lastMode()).toBe('inspect');
      expect(unsafe).toBe(0);
      expect(headingError(view.camera, BACK)).toBeLessThan(0.05);
      // Bảo đảm tình huống có vật cản thật: đi thẳng là đâm vào bục.
      const end = view.camera.position;
      expect(isNavigationSegmentSafe({ x: start.x, y: start.z }, { x: end.x, y: end.z }, MUSEUM_ROOM_SIZE, COLLIDERS)).toBe(false);
    });

    it('khách bấm phím đi giữa đường thì camera trả quyền ngay, không kéo khách tới hiện vật nữa', () => {
      const view = mount();
      view.update({ selectedDisplay: BACK, selectionIssuedAt: performance.now() + 1 });
      view.play(0.2);
      input.keys.add('KeyS');
      act(() => { input.wake(); });
      expect(lastMode()).toBe('explore');
      input.keys.clear();
      view.play(0.5);
      const rest = view.camera.position.clone();
      view.play(2);
      expect(view.camera.position.distanceTo(rest)).toBeLessThan(0.01);
      expect(lastMode()).toBe('explore');
    });

    it('khách tự di chuyển sau khi bấm chọn thì lựa chọn cũ không giật camera về', () => {
      const view = mount();
      const issuedAt = performance.now();
      vi.advanceTimersByTime(10);
      act(() => { input.wake(); });
      const before = view.camera.position.clone();
      view.update({ selectedDisplay: BACK, selectionIssuedAt: issuedAt });
      view.play(1);
      expect(view.camera.position.distanceTo(before)).toBeLessThan(0.01);
      expect(onModeChange).not.toHaveBeenCalledWith('focusing');
    });

    it('giảm chuyển động: tới thẳng chỗ xem, không lia qua phòng', () => {
      setup({ reduced: true });
      const view = mount();
      view.update({ selectedDisplay: BACK, selectionIssuedAt: performance.now() + 1 });
      expect(onModeChange.mock.calls).toEqual([['inspect']]);
      expect(headingError(view.camera, BACK)).toBeLessThan(0.05);
      expect(isSafe(view.camera.position)).toBe(true);
    });
  });

  describe('nút điều khiển', () => {
    it('phóng tới liên tục vào bục thì dừng trước bục, không chui vào trong', () => {
      const view = mount({}, [0, 1.7, 6]);
      view.camera.lookAt(0, 1.7, -1.6);
      act(() => { input.stop(); });
      for (let step = 0; step < 40; step += 1) view.command('in');
      expect(view.camera.position.z).toBeLessThan(5);
      expect(view.camera.position.z).toBeGreaterThan(CENTRE.position[2]);
      expect(isSafe(view.camera.position)).toBe(true);
    });

    it('nâng rồi "Về tầm mắt" thì đứng lại đúng chỗ ở cao độ mắt; "Đặt lại" về cửa vào', () => {
      const view = mount();
      view.command('raise'); view.command('raise');
      expect(view.camera.position.y).toBeGreaterThan(2);
      view.command('eyeLevel');
      expect(view.camera.position.toArray()).toEqual([FAR[0], 1.7, FAR[2]]);
      view.command('reset');
      expect(view.camera.position.toArray()).toEqual([...INITIAL_CAMERA_POSITION]);
    });

    it('quay trái, phải, lên, xuống đúng chiều mà không xê dịch chỗ đứng', () => {
      const view = mount();
      const direction = () => view.camera.getWorldDirection(new Vector3());
      const right = new Vector3(1, 0, 0).applyQuaternion(view.camera.quaternion), before = direction();
      view.command('right');
      expect(direction().sub(before).dot(right)).toBeGreaterThan(0.05);
      view.command('left'); view.command('left');
      expect(direction().sub(before).dot(right)).toBeLessThan(-0.05);
      const level = direction().y;
      view.command('up');
      expect(direction().y).toBeGreaterThan(level);
      view.command('down'); view.command('down');
      expect(direction().y).toBeLessThan(level);
      expect(view.camera.position.toArray()).toEqual(FAR);
    });
  });

  describe('tour có hướng dẫn', () => {
    const REQUEST: GuidedCameraRequest = { exhibitId: 'sau' };
    const guide = (request: GuidedCameraRequest | null = REQUEST) => {
      const current = { request };
      const binding = {
        request, hasSession: true, onResult: vi.fn(), onReady: vi.fn(), onMoving: vi.fn(),
        onManual: vi.fn(() => { current.request = null; }), isCurrent: (asked: GuidedCameraRequest) => asked === current.request,
      };
      return { binding: binding satisfies GuidedCameraBinding, current };
    };

    it('đi an toàn tới hiện vật và báo đã tới đúng một lần', () => {
      const view = mount(), { binding } = guide();
      view.update({ guided: binding });
      expect(binding.onMoving).toHaveBeenCalledTimes(1);
      let unsafe = 0;
      view.play(30, () => { if (!isSafe(view.camera.position)) unsafe += 1; });
      expect(unsafe).toBe(0);
      expect(binding.onResult.mock.calls).toEqual([[REQUEST, 'arrived']]);
      expect(headingError(view.camera, BACK)).toBeLessThan(0.05);
    });

    it.each([
      ['mô hình lỗi', { guidedModelFailed: true }, REQUEST],
      ['hiện vật không còn trong phòng', {}, { exhibitId: 'đã gỡ' }],
    ])('%s → báo bị chặn và đứng yên, không treo ở "đang di chuyển"', (_, extra, request) => {
      const view = mount(), { binding } = guide(request);
      view.update({ guided: binding, ...extra });
      view.play(1);
      expect(binding.onResult.mock.calls).toEqual([[request, 'blocked']]);
      expect(view.camera.position.toArray()).toEqual(FAR);
    });

    it('khách cầm điều khiển giữa đường → tour được báo để tạm dừng, camera dừng tại chỗ', () => {
      const view = mount(), { binding } = guide();
      view.update({ guided: binding });
      view.play(1);
      act(() => { input.wake(); });
      expect(binding.onManual).toHaveBeenCalledTimes(1);
      const rest = view.camera.position.clone();
      view.play(3);
      expect(view.camera.position.distanceTo(rest)).toBeLessThan(0.01);
      expect(binding.onResult).not.toHaveBeenCalled();
    });

    it('bấm tạm dừng: khung hình kế tiếp đã đứng yên dù cảnh chưa kịp nhận props mới', () => {
      const view = mount(), { binding, current } = guide();
      view.update({ guided: binding });
      view.play(1);
      const rest = view.camera.position.clone();
      current.request = null;
      view.play(1);
      expect(view.camera.position.distanceTo(rest)).toBe(0);
      expect(binding.onResult).not.toHaveBeenCalled();
    });
  });

  describe('đi tới hiện vật từ ô tìm kiếm', () => {
    const search = (request: ExhibitSearchRequest) => ({
      request, targetId: request.exhibitId, phase: 'moving', isCurrent: (asked: ExhibitSearchRequest) => asked === request,
      onResult: vi.fn(), onCancel: vi.fn(), onReady: vi.fn(), onNavigate: vi.fn(),
    }) satisfies ExhibitSearchBinding;

    it('đổi đích giữa đường thì chỉ đích mới được báo đã tới', () => {
      const view = mount();
      const first = search({ exhibitId: 'giữa', requestId: 1, issuedAt: 0 }), second = search({ exhibitId: 'sau', requestId: 2, issuedAt: 1 });
      view.update({ search: first });
      view.play(0.5);
      view.update({ search: second });
      view.play(30);
      expect(first.onResult).not.toHaveBeenCalled();
      expect(second.onResult.mock.calls).toEqual([[second.request, 'arrived']]);
      expect(headingError(view.camera, BACK)).toBeLessThan(0.05);
    });

    it('không có đường → báo bị chặn, camera và chế độ khám phá giữ nguyên', () => {
      const view = mount();
      const request = { exhibitId: 'ngoài', requestId: 1, issuedAt: 0 }, binding = search(request);
      view.update({ displays: [...DISPLAYS, makeDisplay('ngoài', { isOutsideRoom: true })], search: binding });
      expect(binding.onResult.mock.calls).toEqual([[request, 'blocked']]);
      expect(lastMode()).toBe('explore');
      expect(view.camera.position.toArray()).toEqual(FAR);
    });

    it('khách tự đi thì hủy điều hướng', () => {
      const view = mount(), binding = search({ exhibitId: 'sau', requestId: 1, issuedAt: 0 });
      view.update({ search: binding });
      view.play(0.5);
      act(() => { input.wake(); });
      expect(binding.onCancel).toHaveBeenCalledTimes(1);
    });
  });

  describe('câu chuyện của điểm chú ý', () => {
    const story = (issuedAt: number) => ({ roomId: 'phong-1', exhibitId: 'giữa', hotspotId: 'mắt', issuedAt });
    const target: [number, number, number] = [CENTRE.position[0], 1.6, CENTRE.position[2]];

    it('đợi biết vị trí điểm rồi mới đi tới, và chỉ đi một lần', () => {
      const view = mount();
      const request = story(performance.now() + 1);
      view.update({ selectedDisplay: CENTRE, activeHotspotId: 'mắt', hotspotRequest: request });
      view.play(0.5);
      expect(view.camera.position.toArray()).toEqual(FAR);
      view.update({ hotspotTarget: target });
      view.play(30);
      expect(lastMode()).toBe('inspect');
      expect(headingError(view.camera, CENTRE)).toBeLessThan(0.05);
      const arrived = view.camera.position.clone();
      onModeChange.mockClear();
      // Mô hình bản nét hơn vừa tải xong làm vị trí điểm xê dịch: khách đang đọc, camera không được lia lại.
      view.update({ hotspotTarget: [target[0] + 0.3, target[1], target[2]] });
      view.play(3);
      expect(view.camera.position.distanceTo(arrived)).toBeLessThan(0.01);
      expect(onModeChange).not.toHaveBeenCalled();
    });

    it('khách đã tự di chuyển sau khi chọn điểm thì không bị kéo đi khi mô hình tải xong', () => {
      const view = mount();
      const request = story(performance.now());
      vi.advanceTimersByTime(10);
      act(() => { input.wake(); });
      view.update({ selectedDisplay: CENTRE, activeHotspotId: 'mắt', hotspotRequest: request, hotspotTarget: target });
      view.play(2);
      expect(view.camera.position.toArray()).toEqual(FAR);
    });
  });

  it('hiện vật mới xuất bản đặt đúng chỗ khách đang đứng → khách được đưa ra ngoài, không kẹt trong bục', () => {
    const inside: [number, number, number] = [CENTRE.position[0], 1.7, CENTRE.position[2]];
    const view = mount({ displays: [makeDisplay('xa', { position: [12, 0, 12], presentation: { baseY: 1, scale: 1, footprintRadius: 0.5 } })] }, inside);
    expect(view.camera.position.toArray()).toEqual(inside);
    view.update({ displays: DISPLAYS });
    expect(isSafe(view.camera.position)).toBe(true);
  });

  it('mở màn: lia từ trên cao xuống chỗ đứng ban đầu; đã có hiện vật được chọn thì bỏ qua', () => {
    const opening = (extra: Partial<ControlsProps>) => {
      const scene = mountScene(createElement(MuseumControls, {
        displays: DISPLAYS, input, gestures: new NavigationGestures(), commandHandler: { current: null }, handledHotspotFocus: { current: null },
        selectionIssuedAt: 0, onModeChange, onActiveChange: vi.fn(), ...extra,
      }));
      const start = scene.camera.position.y;
      vi.advanceTimersByTime(3000);
      scene.frames(1);
      return { start, end: scene.camera.position.toArray() };
    };
    const plain = opening({});
    expect(plain.start).toBeGreaterThan(INITIAL_CAMERA_POSITION[1]);
    expect(plain.end).toEqual([...INITIAL_CAMERA_POSITION]);
    expect(opening({ selectedDisplay: BACK }).start).toBe(INITIAL_CAMERA_POSITION[1]);
  });

  it('tắt điều khiển (đang ở kính VR, mất WebGL) thì phím giữ sẵn không làm camera trôi', () => {
    const view = mount();
    view.update({ enabled: false });
    expect(onReady).toHaveBeenLastCalledWith(false);
    input.keys.add('KeyW');
    view.play(1);
    expect(view.camera.position.toArray()).toEqual(FAR);
  });
});
