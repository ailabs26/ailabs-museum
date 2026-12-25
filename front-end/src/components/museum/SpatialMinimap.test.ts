import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GALLERY_PLINTHS } from '@/helpers/gallerySlots';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import { fakeEvent, makeDisplay, mountComponent } from './componentTree.testHelper';
import { cleanupScenes, installSceneDom, mountScene } from './scene.testHelper';
import { SpatialMinimap, VisitorMarker } from './SpatialMinimap';

type MapProps = Parameters<typeof SpatialMinimap>[0];
afterEach(() => { cleanupScenes(); cleanupHooks(); });

describe('SpatialMinimap', () => {
  const onSelect = vi.fn();
  beforeEach(() => { installDom(); onSelect.mockReset(); });
  const displays = [
    makeDisplay('trái', { position: [-10, 0, 0] }), makeDisplay('phải', { position: [10, 0, 0] }),
    makeDisplay('trong cùng', { position: [0, 0, -12] }), makeDisplay('ngoài', { isOutsideRoom: true }),
  ];
  const mount = (extra: Partial<MapProps> = {}) => mountComponent(SpatialMinimap, { marker: { current: null }, slots: [], displays, selectedId: null, onSelect, ...extra });
  const dot = (view: ReturnType<typeof mount>, id: string) => {
    const { children } = view.button(`Đi tới Hiện vật ${id}`).props as { children: unknown[] };
    return (children[0] as { props: { cx: number; cy: number } }).props;
  };

  it('chấm nằm đúng phía như trong phòng: trái/phải, và phía trong phòng ở trên', () => {
    const view = mount();
    expect(dot(view, 'trái').cx).toBeLessThan(dot(view, 'trong cùng').cx);
    expect(dot(view, 'trong cùng').cx).toBeLessThan(dot(view, 'phải').cx);
    expect(dot(view, 'trong cùng').cy).toBeLessThan(dot(view, 'trái').cy);
  });

  it('hiện vật ngoài phòng không có trên sơ đồ và không tính vào số lượng', () => {
    const view = mount();
    expect(view.buttons()).toEqual(['trái', 'phải', 'trong cùng'].map((id) => `Đi tới Hiện vật ${id}`));
    expect(view.all((element) => element.props['aria-label'] === 'Sơ đồ 3 hiện vật trong phòng')).toHaveLength(1);
  });

  it('chọn được bằng chuột, Enter và phím cách; Space không làm trang cuộn; Tab đi qua bình thường', () => {
    const view = mount({ selectedId: 'phải' });
    view.click('Đi tới Hiện vật trái');
    const press = (key: string) => view.fire(view.button('Đi tới Hiện vật phải'), 'onKeyDown', fakeEvent({ key })) as ReturnType<typeof fakeEvent>;
    press('Enter');
    expect(press(' ').preventDefault).toHaveBeenCalledTimes(1);
    expect(press('Tab').preventDefault).not.toHaveBeenCalled();
    expect(onSelect.mock.calls).toEqual([['trái'], ['phải'], ['phải']]);
    expect(view.buttons().filter((name) => view.button(name).props['aria-pressed'])).toEqual(['Đi tới Hiện vật phải']);
  });

  it('bục trống chỉ là mốc: hiện trên sơ đồ nhưng không bấm được, trình đọc màn hình bỏ qua', () => {
    const view = mount({ displays: [], slots: GALLERY_PLINTHS.map((slot) => ({ slot, exhibit: null })) });
    expect(view.buttons()).toEqual([]);
    const circles = view.all((element) => element.type === 'circle');
    expect(circles).toHaveLength(GALLERY_PLINTHS.length);
    expect(circles.every((circle) => circle.props['aria-hidden'])).toBe(true);
    expect(mount({ displays: [displays[3]] }).result.current).toBeNull();
  });
});

describe('VisitorMarker', () => {
  beforeEach(() => { installSceneDom(); });
  function mount() {
    const attributes = new Map<string, string>();
    const node = { setAttribute: vi.fn((name: string, value: string) => { attributes.set(name, value); }), getAttribute: (name: string) => attributes.get(name) ?? null, hasAttribute: (name: string) => attributes.has(name) };
    const scene = mountScene(createElement(VisitorMarker, { marker: { current: node as unknown as SVGGElement } }), { position: [0, 1.7, 0] });
    const pose = () => {
      const [x, y, rotation] = attributes.get('transform')!.match(/-?[\d.]+/g)!.map(Number);
      return { x, y, rotation };
    };
    return { ...scene, node, pose };
  }

  it('mũi tên theo chỗ đứng và hướng nhìn của khách; ra sát tường vẫn nằm trong sơ đồ', () => {
    const view = mount();
    view.frames(1);
    const centre = view.pose();
    expect(centre).toMatchObject({ x: 50, rotation: 0 });
    view.camera.position.set(5, 1.7, -5);
    view.camera.rotation.y = -Math.PI / 2;
    view.frames(1);
    expect(view.pose().x).toBeGreaterThan(centre.x);
    expect(view.pose().y).toBeLessThan(centre.y);
    // Nhìn sang phải (hướng +X) thì mũi tên quay 90° theo chiều kim đồng hồ.
    expect(view.pose().rotation).toBe(90);
    view.camera.position.x = MUSEUM_ROOM_SIZE.width * 5;
    view.frames(1);
    expect(view.pose().x).toBeLessThan(100);
  });

  it('khách đứng yên thì không ghi lại DOM mỗi khung hình', () => {
    const view = mount();
    view.frames(10);
    expect(view.node.setAttribute).toHaveBeenCalledTimes(1);
  });
});
