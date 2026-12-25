import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { fakeEvent, makeDisplay, mountComponent } from './componentTree.testHelper';
import { ArtifactDock } from './ArtifactDock';

describe('ArtifactDock', () => {
  const onSelect = vi.fn(), onFocus = vi.fn();
  const items = ['a', 'b', 'c'].map(() => ({ focus: vi.fn() }));
  const active = { scrollIntoView: vi.fn() };
  const list = { firstElementChild: { clientWidth: 90 }, clientWidth: 400, scrollBy: vi.fn(), querySelectorAll: () => items, querySelector: () => active };
  const displays = [makeDisplay('a'), makeDisplay('ngoài', { isOutsideRoom: true }), makeDisplay('b'), makeDisplay('c')];
  beforeEach(() => { installDom(); vi.clearAllMocks(); });
  afterEach(cleanupHooks);
  const mount = (selectedId: string | null = null) => mountComponent(ArtifactDock, { displays, selectedId, onSelect, onFocus }, () => list);
  const name = (id: string) => `Lia camera tới Hiện vật ${id}`;

  it('chỉ liệt kê hiện vật có trong phòng, đánh dấu hiện vật đang xem', () => {
    const view = mount('b');
    expect(view.buttons().slice(1, -1)).toEqual(['a', 'b', 'c'].map(name));
    expect(view.buttons().filter((label) => view.button(label).props['aria-pressed'])).toEqual([name('b')]);
    expect(mountComponent(ArtifactDock, { displays: [displays[1]], selectedId: null, onSelect, onFocus }).result.current).toBeNull();
  });

  it('bấm lại hiện vật đang xem thì đưa camera về nó; bấm hiện vật khác thì chỉ chọn', () => {
    const view = mount('b');
    view.click(name('a'));
    expect(onFocus).not.toHaveBeenCalled();
    view.click(name('b'));
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls).toEqual([['a'], ['b']]);
  });

  it('mũi tên, Home, End chỉ chuyển focus, không tự chọn hiện vật', () => {
    const view = mount();
    const press = (id: string, key: string) => {
      const event = fakeEvent({ key });
      view.fire(view.button(name(id)), 'onKeyDown', event);
      return event;
    };
    expect(press('b', 'ArrowRight').preventDefault).toHaveBeenCalled();
    press('b', 'ArrowLeft'); press('b', 'End'); press('c', 'Home');
    expect(items.map((item) => item.focus.mock.calls.length)).toEqual([2, 0, 2]);
    press('a', 'ArrowLeft'); press('c', 'ArrowRight');
    expect(items.map((item) => item.focus.mock.calls.length)).toEqual([2, 0, 2]);
    expect(press('b', 'Tab').preventDefault).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('nút cuộn dịch danh sách về đúng phía; đổi hiện vật đang xem thì cuộn nó vào tầm nhìn', () => {
    const view = mount('a');
    view.click('Cuộn danh sách hiện vật sang trái');
    view.click('Cuộn danh sách hiện vật sang phải');
    const [left, right] = list.scrollBy.mock.calls.map(([options]) => options.left as number);
    expect(left).toBeLessThan(0);
    expect(right).toBeGreaterThan(0);
    active.scrollIntoView.mockClear();
    view.rerender({ displays, selectedId: 'c', onSelect, onFocus });
    expect(active.scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
