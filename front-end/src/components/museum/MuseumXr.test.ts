import { act, createElement } from 'react';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { presentGallery } from '@/helpers/gallerySlots';
import type { XrSessionController, XrSnapshot } from '@/helpers/xrSession';
import { cleanupHooks, settle } from '@/hooks/renderHook.testHelper';
import { MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import { makeDisplay } from './componentTree.testHelper';
import { MuseumXr } from './MuseumXr';
import { cleanupScenes, installSceneDom, mountScene } from './scene.testHelper';

/** Một hiện vật giữa phòng; từ chỗ khách đứng nhìn thẳng ra được cả hiện vật lẫn sàn trống. */
const DISPLAYS = presentGallery([makeDisplay('giữa', { position: [0, 0, -2], hotspots: [{ id: 'mắt', label: 'Mắt', body: '' }] })]).displays;
const START: [number, number, number] = [-3, 1.7, 9];
const HEAD = new Vector3(0, 1.7, 0);

class FakeSession extends EventTarget {
  visibilityState = 'visible';
  inputSources: object[] = [];
  requestReferenceSpace = async () => ({});
  end = vi.fn(async () => { this.dispatchEvent(new Event('end')); });
}
const source = (handedness = 'right', axis = 0) => ({ handedness, targetRayMode: 'tracked-pointer', targetRaySpace: {}, profiles: ['oculus-touch-v3'], gamepad: { mapping: 'xr-standard', axes: [0, 0, axis, 0] } });

describe('MuseumXr', () => {
  let session: FakeSession;
  beforeEach(() => {
    installSceneDom();
    session = new FakeSession();
    vi.stubGlobal('navigator', { xr: Object.assign(new EventTarget(), { isSessionSupported: async () => true, requestSession: async () => session }) });
    vi.useFakeTimers({ toFake: ['performance'], now: 0 });
    vi.advanceTimersByTime(1000);
  });
  afterEach(async () => { cleanupScenes(); await settle(); cleanupHooks(); vi.useRealTimers(); });

  /** Tia từ vị trí khách tới một điểm trong phòng, theo hệ tọa độ của kính (gốc là chỗ đứng khi vào VR). */
  const aim = (from: Vector3, world: Vector3, base: Vector3) => {
    const target = world.clone().sub(base);
    return new Matrix4().lookAt(from, target, new Vector3(0, 1, 0)).setPosition(from).toArray();
  };

  async function enter(extra: Partial<Parameters<typeof MuseumXr>[0]> = {}) {
    let controller: XrSessionController | null = null;
    const statuses: XrSnapshot[] = [];
    const spies = { onSelect: vi.fn(), onSelectHotspot: vi.fn(), onHover: vi.fn() };
    // Giữ nguyên tham chiếu qua các lần render như trang thật, nếu không cảnh sẽ dựng lại phiên VR.
    const stable = {
      ...spies, onRendererReset: vi.fn(), onController: (next: XrSessionController | null) => { controller = next; },
      onStatus: (status: XrSnapshot) => { statuses.push(status); },
    };
    // Cảnh thật có sàn và hiện vật; ở đây dựng tối thiểu cùng nhãn `userData` mà cảnh thật gắn.
    const exhibit = new Group();
    exhibit.userData.artifactId = 'giữa';
    exhibit.position.set(...DISPLAYS[0].position);
    exhibit.add(new Mesh(new BoxGeometry(2, 4, 2), new MeshBasicMaterial()));
    const marker = new Group();
    marker.userData = { artifactId: 'giữa', hotspotId: 'mắt' };
    marker.position.set(-9, 1.5, 9);
    marker.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()));
    const floor = new Mesh(new PlaneGeometry(MUSEUM_ROOM_SIZE.width, MUSEUM_ROOM_SIZE.depth), new MeshBasicMaterial());
    floor.rotation.x = -Math.PI / 2;
    floor.userData.museumFloor = true;
    const element = (next: object = {}) => createElement('group', null, ...[exhibit, marker, floor].map((object) => createElement('primitive', { object, key: object.uuid })),
      createElement(MuseumXr, {
        available: true, displays: DISPLAYS, selectedId: null, ...stable, ...extra, ...next, key: 'xr',
      }));
    const xr: Record<string, unknown> = {
      isPresenting: false, enabled: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
      setReferenceSpaceType: vi.fn(), setReferenceSpace: vi.fn(), getReferenceSpace: () => ({}), setSession: async () => {}, setAnimationLoop: vi.fn(),
    };
    const scene = mountScene(element(), { position: START, gl: { xr, getContext: () => ({ makeXRCompatible: async () => {}, isContextLost: () => false }) } });
    xr.getCamera = () => scene.camera;
    scene.frames(1);
    await settle();
    await act(async () => { await controller!.enter(); });
    const base = () => scene.camera.parent!.position.clone();
    const frame = (head: number[], hand: number[] | null = head) => ({
      getViewerPose: () => ({ transform: { matrix: head } }), getPose: () => hand && ({ transform: { matrix: hand } }),
    });
    const lookAt = (point: Vector3) => aim(HEAD, point, base());
    return {
      ...scene, ...spies, statuses, base, lookAt,
      rerender: (next: object) => scene.rerender(element(next)),
      controller: () => controller!,
      /** Nhìn (và chĩa tay cầm) vào một điểm trong `ms` mili giây. */
      look: (point: Vector3, ms = 0) => {
        const matrix = lookAt(point);
        scene.xrFrame(frame(matrix));
        for (let elapsed = 0; elapsed < ms; elapsed += 100) { vi.advanceTimersByTime(100); scene.xrFrame(frame(matrix)); }
      },
      /** Bóp cò khi đang chĩa vào một điểm. */
      trigger: (point: Vector3, inputSource: object = session.inputSources[0]) => {
        act(() => { session.dispatchEvent(Object.assign(new Event('select'), { inputSource, frame: frame(lookAt(point)) })); });
      },
    };
  }
  const EXHIBIT = new Vector3(DISPLAYS[0].position[0], 1.5, DISPLAYS[0].position[2]), MARKER = new Vector3(-9, 1.5, 9), FLOOR = new Vector3(-3, 0, 12);

  it('vào VR đứng đúng chỗ đang xem; thoát ra thì camera về nguyên tư thế cũ', async () => {
    const view = await enter();
    expect(view.statuses.at(-1)).toMatchObject({ phase: 'active' });
    expect(view.base().toArray()).toEqual([START[0], 0, START[2]]);
    await act(async () => { await view.controller().exit(); });
    expect(view.statuses.at(-1)).toMatchObject({ phase: 'idle' });
    expect(view.camera.position.toArray()).toEqual(START);
    expect(view.camera.quaternion.toArray()).toEqual([0, 0, 0, 1]);
  });

  describe('có tay cầm', () => {
    beforeEach(() => { session.inputSources = [source()]; });

    it('bóp cò vào hiện vật thì mở chi tiết, vào điểm chú ý thì mở đúng câu chuyện', async () => {
      const view = await enter();
      view.trigger(EXHIBIT);
      expect(view.onSelect.mock.calls).toEqual([['giữa']]);
      view.trigger(MARKER);
      expect(view.onSelectHotspot.mock.calls).toEqual([['giữa', 'mắt']]);
      expect(view.onSelect).toHaveBeenCalledTimes(1);
    });

    it('bóp cò vào sàn trống thì dịch chuyển tới đó; sàn quá xa hoặc bị bục chắn thì đứng yên', async () => {
      const view = await enter();
      const before = view.base();
      view.trigger(new Vector3(-3, 0, -5));
      expect(view.base().distanceTo(before)).toBe(0);
      view.trigger(FLOOR);
      expect(view.base().x).toBeCloseTo(FLOOR.x);
      expect(view.base().z).toBeCloseTo(FLOOR.z);
    });

    it('tay cầm vừa ngắt kết nối hoặc kính đang mở menu hệ thống thì cú bóp cò bị bỏ', async () => {
      const view = await enter();
      view.trigger(EXHIBIT, source());
      session.visibilityState = 'visible-blurred';
      view.trigger(EXHIBIT);
      expect(view.onSelect).not.toHaveBeenCalled();
    });

    it('gạt cần xoay một nấc 30° rồi phải thả ra mới xoay tiếp; khách vẫn đứng tại chỗ', async () => {
      const view = await enter();
      const turned = () => Math.round(view.camera.parent!.rotation.y * 180 / Math.PI);
      session.inputSources = [source('right', 1)];
      view.look(FLOOR, 1000);
      expect(turned()).toBe(-30);
      const [held] = session.inputSources as ReturnType<typeof source>[];
      held.gamepad.axes[2] = 0;
      view.look(FLOOR);
      held.gamepad.axes[2] = -1;
      view.look(FLOOR);
      expect(turned()).toBe(0);
      expect(view.base().distanceTo(new Vector3(START[0], 0, START[2]))).toBeLessThan(1e-6);
    });
  });

  describe('không có tay cầm: chọn bằng cách nhìn giữ', () => {
    it('nhìn đủ 1,5 giây thì chọn, đúng một lần; liếc qua thì không', async () => {
      const view = await enter();
      view.look(EXHIBIT, 1000);
      view.look(FLOOR, 1000);
      view.look(EXHIBIT, 1000);
      expect(view.onSelect).not.toHaveBeenCalled();
      view.look(EXHIBIT, 3000);
      expect(view.onSelect.mock.calls).toEqual([['giữa']]);
    });

    it('nhìn giữ xuống sàn không tự dịch chuyển khách', async () => {
      const view = await enter();
      const before = view.base();
      view.look(FLOOR, 4000);
      expect(view.base().distanceTo(before)).toBe(0);
    });

    it('nhìn vào hiện vật thì hiện vật sáng lên, nhìn đi thì tắt', async () => {
      const view = await enter();
      view.onHover.mockClear();
      view.look(MARKER, 200);
      view.look(FLOOR, 200);
      expect(view.onHover.mock.calls).toEqual([['giữa', 'mắt'], [null, undefined]]);
    });
  });

  it('WebGL mất giữa phiên VR thì phiên được kết thúc, khách không kẹt trong kính', async () => {
    const view = await enter();
    await act(async () => { view.rerender({ available: false }); });
    expect(session.end).toHaveBeenCalledTimes(1);
    expect(view.camera.position.toArray()).toEqual(START);
  });
});
