import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { useExhibitSearchNavigation } from './useExhibitSearchNavigation';

const display = (id: string, extra: Partial<MuseumDisplay> = {}) => ({ id, title: id, ...extra }) as MuseumDisplay;
const DISPLAYS = [display('a'), display('b'), display('ngoai', { isOutsideRoom: true })];
type Props = { roomId: string | undefined; displays: readonly MuseumDisplay[]; isOpen: boolean };

describe('useExhibitSearchNavigation', () => {
  let dom: ReturnType<typeof installDom>;
  const onArrive = vi.fn();
  const initial: Props = { roomId: 'r1', displays: DISPLAYS, isOpen: true };

  beforeEach(() => {
    dom = installDom();
    onArrive.mockReset();
  });
  afterEach(cleanupHooks);

  function mount(ready = true) {
    const view = renderHook(({ roomId, displays, isOpen }: Props) => useExhibitSearchNavigation(roomId, displays, isOpen, onArrive), { props: initial });
    if (ready) act(() => view.result.current.binding.onReady(true));
    return view;
  }
  function go(view: ReturnType<typeof mount>, id: string) {
    act(() => view.result.current.navigate(id));
    return view.result.current.binding.request;
  }

  it('đi tới hiện vật rồi báo đã tới đúng một lần', () => {
    const view = mount();
    const request = go(view, 'a')!;
    expect(view.result.current.binding).toMatchObject({ phase: 'moving', targetId: 'a' });
    act(() => view.result.current.binding.onResult(request, 'arrived'));
    act(() => view.result.current.binding.onResult(request, 'arrived'));
    expect(view.result.current.binding).toMatchObject({ phase: 'arrived', targetId: 'a', request: null });
    expect(onArrive.mock.calls).toEqual([['a']]);
  });

  it('bị chặn đường → không mở hiện vật', () => {
    const view = mount();
    const request = go(view, 'a')!;
    act(() => view.result.current.binding.onResult(request, 'blocked'));
    expect(view.result.current.binding.phase).toBe('blocked');
    expect(onArrive).not.toHaveBeenCalled();
  });

  it('chọn hiện vật khác giữa đường → kết quả của lần đi cũ bị bỏ', () => {
    const view = mount();
    const first = go(view, 'a')!;
    const second = go(view, 'b')!;
    expect(second.requestId).toBeGreaterThan(first.requestId);
    act(() => view.result.current.binding.onResult(first, 'arrived'));
    expect(onArrive).not.toHaveBeenCalled();
    expect(view.result.current.binding.isCurrent(first)).toBe(false);
    act(() => view.result.current.binding.onResult(second, 'arrived'));
    expect(onArrive.mock.calls).toEqual([['b']]);
  });

  it.each(['khong-co', 'ngoai'])('không nhận hiện vật "%s" (không thuộc phòng hoặc nằm ngoài phòng)', (id) => {
    const view = mount();
    expect(go(view, id)).toBeNull();
    expect(view.result.current.binding.phase).toBe('idle');
  });

  it('cảnh 3D chưa sẵn sàng thì chưa đi; mất sẵn sàng giữa đường thì hủy', () => {
    const view = mount(false);
    expect(go(view, 'a')).toBeNull();
    act(() => view.result.current.binding.onReady(true));
    expect(go(view, 'a')).not.toBeNull();
    act(() => view.result.current.binding.onReady(false));
    expect(view.result.current.binding.phase).toBe('cancelled');
  });

  it.each([
    ['đổi phòng', { ...initial, roomId: 'r2' }], ['đóng tour', { ...initial, isOpen: false }], ['danh sách hiện vật đổi', { ...initial, displays: [...DISPLAYS] }],
  ])('%s giữa đường → hủy, kết quả đến muộn không mở hiện vật', (_name, next) => {
    const view = mount();
    const request = go(view, 'a')!;
    view.rerender(next);
    expect(view.result.current.binding.phase).toBe('cancelled');
    act(() => view.result.current.binding.onResult(request, 'arrived'));
    expect(onArrive).not.toHaveBeenCalled();
  });

  it('chuyển tab hoặc bấm Quay lại → hủy; tab vẫn hiện thì không', () => {
    const view = mount();
    go(view, 'a');
    act(() => { dom.document.dispatchEvent(new Event('visibilitychange')); });
    expect(view.result.current.binding.phase).toBe('moving');
    act(() => { dom.document.hidden = true; dom.document.dispatchEvent(new Event('visibilitychange')); });
    expect(view.result.current.binding.phase).toBe('cancelled');
    go(view, 'b');
    act(() => { dom.window.dispatchEvent(new Event('popstate')); });
    expect(view.result.current.binding.phase).toBe('cancelled');
  });
});
