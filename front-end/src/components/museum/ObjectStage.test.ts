import { act, createElement } from 'react';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMuseumModel } from '@/helpers/loadMuseumModel';
import type { ModelNormalization } from '@/helpers/modelNormalization';
import type { LoadedModel } from '@/helpers/roomModelAssets';
import { cleanupHooks, settle } from '@/hooks/renderHook.testHelper';
import { fakeEvent, makeDisplay, makeModel, mountComponent } from './componentTree.testHelper';
import ObjectStage from './ObjectStage';
import { cleanupScenes, installSceneDom, mountScene } from './scene.testHelper';

vi.mock('@/helpers/loadMuseumModel', () => ({ loadMuseumModel: vi.fn() }));

/** Mỗi lần tải: test tự quyết định lúc nào xong, lỗi, hay đang ở bao nhiêu phần trăm. */
interface Load { url: string; signal: AbortSignal; progress: (ratio: number) => void; resolve: (model: LoadedModel) => void; reject: (error: Error) => void }

describe('ObjectStage', () => {
  let loads: Load[];
  beforeEach(() => {
    installSceneDom();
    loads = [];
    vi.mocked(loadMuseumModel).mockImplementation((model, signal, progress) => new Promise((resolve, reject) => {
      loads.push({ url: model.url, signal, progress, resolve, reject });
    }));
  });
  afterEach(() => { cleanupScenes(); cleanupHooks(); });

  const props = (id = 'a') => ({ display: makeDisplay(id), model: makeModel(id) });
  const mount = () => mountComponent(ObjectStage, props());
  function makeAsset() {
    const geometry = new BoxGeometry(1, 2, 1), disposed = vi.fn();
    geometry.addEventListener('dispose', disposed);
    const scene = new Group().add(new Mesh(geometry, new MeshBasicMaterial()));
    return { model: { scene, scenes: [scene] } as unknown as LoadedModel, disposed };
  }
  const finish = async (load: Load, model: LoadedModel) => { load.resolve(model); await settle(); };

  describe('tải mô hình', () => {
    it('báo phần trăm đang tải, xong thì hiện khung xem có tên hiện vật và các nút', async () => {
      const view = mount();
      expect(view.text()).toBe('Đang tải mô hình… 0%');
      act(() => { loads[0].progress(0.426); });
      expect(view.text()).toBe('Đang tải mô hình… 43%');
      await finish(loads[0], makeAsset().model);
      expect(view.buttons()).toEqual(['Thu nhỏ', 'Về góc nhìn ban đầu', 'Phóng to']);
      expect(view.one((element) => element.props.role === 'application', 'khung').props['aria-label']).toContain('Mô hình 3D: Hiện vật a.');
    });

    it('lỗi thì báo và bấm "Thử lại" tải lại từ đầu', async () => {
      const view = mount();
      act(() => { loads[0].progress(0.9); });
      loads[0].reject(new Error('mạng'));
      await settle();
      expect(view.one((element) => element.props.role === 'alert', 'lỗi')).toBeDefined();
      view.click('Thử lại');
      expect(view.text()).toBe('Đang tải mô hình… 0%');
      expect(loads).toHaveLength(2);
      await finish(loads[1], makeAsset().model);
      expect(view.buttons()).toContain('Phóng to');
    });

    it('chuyển hiện vật giữa chừng: hủy lượt tải cũ, kết quả cũ đến muộn không đè lên và được giải phóng', async () => {
      const view = mount();
      view.rerender(props('b'));
      expect(loads.map((load) => [load.url, load.signal.aborted])).toEqual([[makeModel('a').url, true], [makeModel('b').url, false]]);
      const late = makeAsset();
      act(() => { loads[0].progress(0.8); });
      await finish(loads[0], late.model);
      expect(view.text()).toBe('Đang tải mô hình… 0%');
      expect(late.disposed).toHaveBeenCalledTimes(1);
    });

    it('đóng khung thì trả lại bộ nhớ GPU của mô hình', async () => {
      const view = mount(), asset = makeAsset();
      await finish(loads[0], asset.model);
      expect(asset.disposed).not.toHaveBeenCalled();
      view.unmount();
      expect(asset.disposed).toHaveBeenCalledTimes(1);
    });
  });

  describe('xoay và phóng to', () => {
    async function open({ width = 1200, height = 800, reduced = false } = {}) {
      installSceneDom({ reduced });
      const view = mount();
      await finish(loads.at(-1)!, makeAsset().model);
      // Phần điều khiển camera nằm trong <Canvas>: dựng riêng nó trong cảnh giả, dùng đúng props thật.
      const rig = view.one((element) => 'onReady' in element.props, 'điều khiển camera');
      const { center, radius } = rig.props.fit as ModelNormalization;
      const scene = mountScene(null, { width, height });
      scene.camera.fov = 35;
      scene.camera.updateProjectionMatrix();
      scene.rerender(createElement(rig.type as never, rig.props));
      const offset = () => scene.camera.position.clone().sub(new Vector3(...center));
      const press = (key: string, extra: object = {}) => view.fire(view.one((element) => element.props.role === 'application', 'khung'), 'onKeyDown', fakeEvent({ key, ...extra })) as ReturnType<typeof fakeEvent>;
      return { ...view, scene, radius, offset, press, distance: () => offset().length() };
    }

    it.each([['ngang', 1200, 800], ['dọc', 390, 800]])('màn hình %s: mở ra thấy trọn hiện vật', async (_, width, height) => {
      const { scene, radius, distance } = await open({ width, height });
      const halfHeight = scene.camera.fov * Math.PI / 360;
      const halfWidth = Math.atan(Math.tan(halfHeight) * width / height);
      expect(Math.asin(radius / distance())).toBeLessThanOrEqual(Math.min(halfHeight, halfWidth) + 1e-9);
    });

    it('phóng to, thu nhỏ có điểm dừng: không chui vào trong hiện vật, không trôi mất', async () => {
      const view = await open({ reduced: true });
      const start = view.distance();
      for (let step = 0; step < 30; step += 1) view.click('Phóng to');
      view.scene.frames(240);
      expect(view.distance()).toBeLessThan(start);
      const nearest = view.distance();
      expect(nearest).toBeGreaterThan(view.radius * 0.85);
      // Bấm quá tay không bị "nợ": một lần thu nhỏ là thấy lùi ra ngay.
      view.click('Thu nhỏ');
      view.scene.frames(240);
      expect(view.distance()).toBeGreaterThan(nearest * 1.2);
      for (let step = 0; step < 60; step += 1) view.click('Thu nhỏ');
      view.scene.frames(240);
      expect(view.distance()).toBeGreaterThan(start);
      expect(view.distance()).toBeLessThan(start * 2);
    });

    it('phím mũi tên xoay quanh hiện vật mà không đổi khoảng cách, không lật ngược qua đỉnh', async () => {
      const view = await open({ reduced: true });
      const start = view.offset();
      expect(view.press('ArrowRight').preventDefault).toHaveBeenCalled();
      view.scene.frames(2);
      expect(view.offset().angleTo(start)).toBeGreaterThan(0.1);
      expect(view.distance()).toBeCloseTo(start.length(), 5);
      const side = view.offset().setY(0);
      for (let step = 0; step < 40; step += 1) {
        view.press('ArrowUp');
        expect(view.offset().dot(side)).toBeGreaterThan(0); // Vẫn ở phía đang đứng, chưa lật sang bên kia.
      }
      view.scene.frames(2);
      expect(view.offset().y).toBeGreaterThan(0);
      expect(view.offset().y / view.distance()).toBeGreaterThan(0.95);
    });

    it('"Về góc nhìn ban đầu" (và phím Home) trả đúng tư thế lúc mở, kể cả đang phóng dở', async () => {
      const view = await open({ reduced: true });
      const start = view.offset();
      view.press('ArrowLeft'); view.press('+');
      view.scene.frames(3);
      expect(view.offset().distanceTo(start)).toBeGreaterThan(0.1);
      view.click('Về góc nhìn ban đầu');
      view.scene.frames(60);
      expect(view.offset().distanceTo(start)).toBeLessThan(1e-6);
      view.press('ArrowLeft'); view.press('Home');
      view.scene.frames(60);
      expect(view.offset().distanceTo(start)).toBeLessThan(1e-6);
    });

    it('tự xoay chậm lúc mới mở, dừng khi khách bắt đầu điều khiển; giảm chuyển động thì không tự xoay', async () => {
      const view = await open();
      const start = view.offset();
      view.scene.frames(60);
      expect(view.offset().angleTo(start)).toBeGreaterThan(0.02);
      view.press('ArrowRight');
      view.scene.frames(300); // Hết quán tính.
      const rest = view.offset();
      view.scene.frames(60);
      expect(view.offset().angleTo(rest)).toBeLessThan(1e-6);

      const still = await open({ reduced: true });
      const before = still.offset();
      still.scene.frames(60);
      expect(still.offset().angleTo(before)).toBeLessThan(1e-6);
    });

    it('Ctrl + cộng vẫn là phóng to trang của trình duyệt; phím không dùng tới thì để yên', async () => {
      const view = await open({ reduced: true });
      const start = view.distance();
      expect(view.press('+', { ctrlKey: true }).preventDefault).not.toHaveBeenCalled();
      expect(view.press('Tab').preventDefault).not.toHaveBeenCalled();
      view.scene.frames(30);
      expect(view.distance()).toBeCloseTo(start, 6);
    });
  });
});
