import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { makeDisplay, mountComponent } from './componentTree.testHelper';
import { ArtifactHotspotControls } from './ArtifactHotspotControls';
import { HotspotStory } from './HotspotStory';

const HOTSPOTS = [{ id: 'mắt', label: 'Đôi mắt', body: 'Khảm trai' }, { id: 'tay', label: '', body: '  ' }, { id: 'đế', label: 'Đế', body: 'Gỗ' }];

beforeEach(() => { installDom(); });
afterEach(cleanupHooks);

describe('HotspotStory', () => {
  const onSelect = vi.fn(), onClose = vi.fn();
  beforeEach(() => { vi.clearAllMocks(); });
  const mount = (index: number) => mountComponent(HotspotStory, {
    story: { hotspot: HOTSPOTS[index], hotspots: HOTSPOTS, index }, exhibitTitle: 'Tượng', onSelect, onClose,
  });

  it('đi tới, đi lui đúng thứ tự; ở hai đầu thì nút đứng yên nhưng vẫn nhận focus', () => {
    const middle = mount(1);
    middle.click('Điểm trước');
    middle.click('Điểm tiếp theo');
    expect(onSelect.mock.calls).toEqual([['mắt'], ['đế']]);
    onSelect.mockClear();
    const first = mount(0), last = mount(2);
    first.click('Điểm trước');
    last.click('Điểm tiếp theo');
    expect(onSelect).not.toHaveBeenCalled();
    // aria-disabled thay cho disabled: khách dùng bàn phím không bị mất focus giữa chừng.
    expect(first.button('Điểm trước').props).toMatchObject({ 'aria-disabled': true });
    expect(first.button('Điểm trước').props.disabled).toBeUndefined();
    expect(first.button('Điểm tiếp theo').props['aria-disabled']).toBe(false);
  });

  it('đọc được vị trí hiện tại; điểm chưa có tên và nội dung thì có chữ thay thế', () => {
    const text = mount(1).text();
    expect(text).toContain('2/3 điểm khám pháTượng');
    expect(text).toContain('Chưa có nội dung cho điểm này.');
  });
});

describe('ArtifactHotspotControls', () => {
  const onSelect = vi.fn(), onSelectHotspot = vi.fn();
  beforeEach(() => { vi.clearAllMocks(); });
  const displays = [makeDisplay('a', { hotspots: HOTSPOTS.slice(0, 1) }), makeDisplay('b'), makeDisplay('ngoài', { isOutsideRoom: true })];
  const mount = (extra: Partial<Parameters<typeof ArtifactHotspotControls>[0]> = {}) => mountComponent(ArtifactHotspotControls, {
    displays, selectedId: null, onSelect, onSelectHotspot, ...extra,
  });
  const pressed = (view: ReturnType<typeof mount>) => view.buttons().filter((name) => view.button(name).props['aria-pressed']);

  it('điểm có câu chuyện mở câu chuyện (nhớ nút đã bấm); hiện vật không có điểm riêng thì mở chi tiết', () => {
    const view = mount(), currentTarget = {};
    expect(view.buttons()).toEqual(['Điểm tương tác Hiện vật a: Đôi mắt', 'Điểm tương tác Hiện vật b']);
    view.click('Điểm tương tác Hiện vật a: Đôi mắt', { currentTarget });
    expect(onSelectHotspot.mock.calls).toEqual([['a', 'mắt', currentTarget]]);
    expect(onSelect).not.toHaveBeenCalled();
    view.click('Điểm tương tác Hiện vật b');
    expect(onSelect.mock.calls).toEqual([['b']]);
  });

  it('chọn hiện vật mà chưa mở câu chuyện thì điểm câu chuyện chưa được báo là đang chọn', () => {
    expect(pressed(mount({ selectedId: 'a' }))).toEqual([]);
    expect(pressed(mount({ selectedId: 'a', activeHotspotId: 'mắt' }))).toEqual(['Điểm tương tác Hiện vật a: Đôi mắt']);
    expect(pressed(mount({ selectedId: 'b', activeHotspotId: 'mắt' }))).toEqual(['Điểm tương tác Hiện vật b']);
  });

  it('trang xem trước không có câu chuyện: mọi điểm đều mở chi tiết hiện vật', () => {
    const view = mount({ onSelectHotspot: undefined, selectedId: 'a' });
    view.click('Điểm tương tác Hiện vật a: Đôi mắt');
    expect(onSelect.mock.calls).toEqual([['a']]);
    expect(pressed(view)).toEqual(['Điểm tương tác Hiện vật a: Đôi mắt']);
  });
});
