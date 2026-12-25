import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { fakeEvent, makeDisplay, makeModel, mountComponent } from './componentTree.testHelper';
import { ObjectViewer } from './ObjectViewer';

describe('ObjectViewer', () => {
  const onSelect = vi.fn(), onBack = vi.fn(), back = { focus: vi.fn() };
  const objects = ['a', 'b', 'c'].map((id) => makeDisplay(id, { model: makeModel(id) }));
  beforeEach(() => { installDom(); vi.clearAllMocks(); });
  afterEach(cleanupHooks);
  const mount = (index: number, list = objects) => mountComponent(ObjectViewer, { display: list[index], objects: list, onSelect, onBack }, () => back);

  it('nút trước/sau đi vòng hết danh sách hiện vật có mô hình', () => {
    const first = mount(0);
    first.click('Hiện vật trước');
    first.click('Hiện vật tiếp theo');
    const last = mount(2);
    last.click('Hiện vật tiếp theo');
    expect(onSelect.mock.calls).toEqual([['c'], ['b'], ['a']]);
  });

  it('cho biết đang xem hiện vật thứ mấy; chỉ có một thì không hiện số và nút chuyển', () => {
    expect(mount(1).text()).toContain('Hiện vật b2 / 3 · ');
    const single = mount(0, [objects[0]]);
    expect(single.buttons()).toEqual(['Về thông tin']);
    expect(single.text()).not.toContain('1 / 1');
  });

  it('Escape chỉ lùi về phần thông tin, không lan ra ngoài làm đóng cả khung; phím khác không bị chặn', () => {
    const view = mount(0);
    const frame = view.one((element) => 'data-object-viewer' in element.props, 'khung xem');
    const other = fakeEvent({ key: 'ArrowLeft' });
    view.fire(frame, 'onKeyDown', other);
    expect(onBack).not.toHaveBeenCalled();
    expect(other.preventDefault).not.toHaveBeenCalled();
    const escape = fakeEvent({ key: 'Escape' });
    view.fire(frame, 'onKeyDown', escape);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(escape.stopPropagation).toHaveBeenCalledTimes(1);
  });

  it('mở ra thì focus vào nút quay lại; chuyển hiện vật không giật focus nữa', () => {
    const view = mount(0);
    expect(back.focus).toHaveBeenCalledTimes(1);
    view.rerender({ display: objects[1], objects, onSelect, onBack });
    expect(back.focus).toHaveBeenCalledTimes(1);
  });
});
