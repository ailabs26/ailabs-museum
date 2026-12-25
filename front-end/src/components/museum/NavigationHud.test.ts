import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNavigationInput, type NavigationInput } from '@/helpers/museumNavigation';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { fakeEvent, mountComponent, type TreeElement } from './componentTree.testHelper';
import { NavigationHud } from './NavigationHud';

type HudProps = Parameters<typeof NavigationHud>[0];
const JOYSTICK = 'Di chuyển bằng joystick', RAISE = 'Nâng góc nhìn', LOWER = 'Hạ góc nhìn';

describe('NavigationHud', () => {
  let dom: ReturnType<typeof installDom>;
  let input: NavigationInput;
  const captured = new Set<number>();
  /** Nút giả: khung 100 × 100 với tâm ở (50, 50). */
  const node = {
    style: {} as { transform?: string }, getBoundingClientRect: () => ({ x: 0, y: 0, width: 100, height: 100 }),
    setPointerCapture: (id: number) => { captured.add(id); }, hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => { captured.delete(id); },
  };
  beforeEach(() => {
    dom = installDom(); captured.clear();
    input = createNavigationInput(); input.wake = vi.fn(); input.invalidate = vi.fn();
  });
  afterEach(cleanupHooks);

  const mount = (extra: Partial<HudProps> = {}) => mountComponent(NavigationHud,
    { input, mode: 'explore', isActive: false, hasTouch: true, ...extra } as HudProps, () => node);
  type View = ReturnType<typeof mount>;
  const labelled = (view: View, name: string): TreeElement => view.one((element) => element.props['aria-label'] === name, name);
  const pointer = (view: View, name: string, type: string, extra: object = {}) =>
    view.fire(labelled(view, name), type, fakeEvent({ pointerId: 1, button: 0, clientX: 50, clientY: 50, currentTarget: node, ...extra }));

  describe('joystick', () => {
    it('kéo lên là đi tới, kéo phải là sang phải; thả ra thì đứng lại', () => {
      const view = mount();
      pointer(view, JOYSTICK, 'onPointerDown');
      expect(input.joystick).toEqual({ x: 0, y: 0 });
      pointer(view, JOYSTICK, 'onPointerMove', { clientY: 0 });
      expect(input.joystick.y).toBeCloseTo(1);
      pointer(view, JOYSTICK, 'onPointerMove', { clientX: 500 });
      expect(input.joystick.x).toBeCloseTo(1);
      expect(labelled(view, JOYSTICK).props['aria-pressed']).toBe(true);
      pointer(view, JOYSTICK, 'onPointerUp');
      expect(input.joystick).toEqual({ x: 0, y: 0 });
      expect(labelled(view, JOYSTICK).props['aria-pressed']).toBe(false);
    });

    it('ngón thứ hai chạm vào không giành hay ngắt ngón đang điều khiển', () => {
      const view = mount();
      pointer(view, JOYSTICK, 'onPointerDown');
      pointer(view, JOYSTICK, 'onPointerMove', { clientY: 0 });
      pointer(view, JOYSTICK, 'onPointerDown', { pointerId: 2 });
      pointer(view, JOYSTICK, 'onPointerMove', { pointerId: 2, clientY: 100 });
      pointer(view, JOYSTICK, 'onPointerUp', { pointerId: 2 });
      expect(input.joystick.y).toBeCloseTo(1);
    });

    it('bàn phím dùng được khi joystick có focus; rời focus thì đứng lại', () => {
      const view = mount();
      view.fire(labelled(view, JOYSTICK), 'onKeyDown', fakeEvent({ key: 'ArrowUp' }));
      view.fire(labelled(view, JOYSTICK), 'onKeyDown', fakeEvent({ key: 'ArrowLeft' }));
      expect([...input.keys]).toEqual(['KeyW', 'KeyA']);
      view.fire(labelled(view, JOYSTICK), 'onBlur');
      expect(input.keys.size).toBe(0);
    });

    it('máy dùng chuột không có joystick', () => {
      expect(mount({ hasTouch: false }).all((element) => element.props['aria-label'] === JOYSTICK)).toEqual([]);
    });
  });

  describe('nâng, hạ góc nhìn', () => {
    it('giữ nút thì nâng liên tục; nhả ra thì dừng nhưng vẫn tính một bấm nhanh', () => {
      const view = mount();
      pointer(view, RAISE, 'onPointerDown');
      expect(input.lift).toBe(1);
      pointer(view, RAISE, 'onPointerUp');
      expect(input).toMatchObject({ lift: 0, liftTap: 1 });
    });

    it('thao tác bị hệ thống hủy giữa chừng thì không nhích thêm bước nào', () => {
      const view = mount();
      pointer(view, LOWER, 'onPointerDown');
      expect(input.lift).toBe(-1);
      pointer(view, LOWER, 'onPointerCancel');
      expect(input).toMatchObject({ lift: 0, liftTap: 0 });
    });

    it('đang giữ Nâng mà ngón khác chạm Hạ thì vẫn nâng; chuột phải không tác dụng', () => {
      const view = mount();
      pointer(view, RAISE, 'onPointerDown', { button: 2 });
      expect(input.lift).toBe(0);
      pointer(view, RAISE, 'onPointerDown');
      pointer(view, LOWER, 'onPointerDown', { pointerId: 2 });
      pointer(view, LOWER, 'onPointerUp', { pointerId: 2 });
      expect(input.lift).toBe(1);
    });

    it('trình đọc màn hình bấm (không có pointer) thì đi đúng một bước; click theo sau pointer không tính đôi', () => {
      const view = mount();
      view.click(RAISE, fakeEvent({ detail: 1 }));
      expect(input.liftTap).toBe(0);
      view.click(LOWER, fakeEvent({ detail: 0 }));
      expect(input).toMatchObject({ lift: 0, liftTap: -1 });
      expect(input.wake).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    ['cửa sổ mất focus', () => dom.window.dispatchEvent(new Event('blur'))],
    ['xoay màn hình', () => dom.window.dispatchEvent(new Event('resize'))],
    ['chuyển sang tab khác', () => { dom.document.hidden = true; dom.document.dispatchEvent(new Event('visibilitychange')); }],
  ])('%s khi đang giữ joystick và nút nâng → mọi thứ dừng, không trôi tiếp', (_, leave) => {
    const view = mount();
    pointer(view, JOYSTICK, 'onPointerDown');
    pointer(view, JOYSTICK, 'onPointerMove', { clientY: 0 });
    pointer(view, RAISE, 'onPointerDown', { pointerId: 2 });
    act(() => { leave(); });
    expect(input).toMatchObject({ joystick: { x: 0, y: 0 }, lift: 0, liftTap: 0 });
    expect(captured.size).toBe(0);
  });

  it('hướng dẫn theo đúng thiết bị; trong phòng toàn màn hình thì thu gọn sẵn và mở được', () => {
    expect(mount().text()).toContain('Joystick trái để đi');
    expect(mount({ hasTouch: false }).text()).toContain('WASD để đi');
    const view = mount({ immersive: true });
    const toggle = () => view.one((element) => element.props['aria-controls'] === 'navigation-instructions', 'nút hướng dẫn');
    expect(toggle().props['aria-expanded']).toBe(false);
    expect(view.text()).not.toContain('Joystick trái để đi');
    view.fire(toggle(), 'onClick');
    expect(toggle().props['aria-expanded']).toBe(true);
    expect(view.text()).toContain('Joystick trái để đi');
  });

  it('dòng trạng thái đổi theo việc camera đang làm', () => {
    const status = (extra: Partial<HudProps>) => mount(extra).one((element) => element.props.role === 'status', 'trạng thái').props.children;
    expect(status({ mode: 'focusing' })).toBe('Đang tập trung hiện vật');
    expect(status({ mode: 'inspect' })).toBe('Đang xem hiện vật · Di chuyển để khám phá tiếp');
    expect(status({ isActive: true })).toBe('Sẵn sàng khám phá');
    expect(status({ hasTouch: false })).toBe('Chọn khung 3D để bắt đầu di chuyển');
  });
});
