import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExhibitSearchBinding } from '@/hooks/useExhibitSearchNavigation';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { fakeEvent, makeDisplay, mountComponent } from './componentTree.testHelper';
import { ExhibitSearchPanel } from './ExhibitSearchPanel';

type PanelProps = Parameters<typeof ExhibitSearchPanel>[0];

describe('ExhibitSearchPanel', () => {
  const onNavigate = vi.fn(), onCancel = vi.fn(), setIsOpen = vi.fn(), onQueryChange = vi.fn();
  beforeEach(() => { installDom(); vi.clearAllMocks(); });
  afterEach(cleanupHooks);

  const navigation = (phase: ExhibitSearchBinding['phase'] = 'idle') => ({ phase, onNavigate, onCancel }) as unknown as ExhibitSearchBinding;
  const base = (extra: Partial<PanelProps> = {}): PanelProps => ({
    isOpen: true, setIsOpen, query: '', onQueryChange, results: [], roomSlug: 'phòng 1', navigation: navigation(), ...extra,
  });
  const opener = { focus: vi.fn(), closest: () => null }, input = { focus: vi.fn() };
  const mount = (extra?: Partial<PanelProps>) => mountComponent(ExhibitSearchPanel, base(extra),
    (element) => element.props.placeholder ? input : opener);
  const field = (view: ReturnType<typeof mount>) => view.one((element) => !!element.props.placeholder, 'ô tìm kiếm');
  const enter = (isComposing = false) => fakeEvent({ key: 'Enter', nativeEvent: { isComposing } });
  const status = (view: ReturnType<typeof mount>) => view.all((element) => element.props.role === 'status').map((element) => element.props.children);

  it('Enter đi tới kết quả đầu tiên có trong phòng 3D, bỏ qua hiện vật chỉ đọc 2D', () => {
    const view = mount({ query: 'tượng', results: [makeDisplay('ngoài', { isOutsideRoom: true }), makeDisplay('trong'), makeDisplay('sau')] });
    view.fire(field(view), 'onKeyDown', enter());
    expect(onNavigate.mock.calls).toEqual([['trong']]);
  });

  it('Enter để chốt chữ đang gõ bằng bộ gõ (tiếng Việt, Nhật…) thì chưa đi', () => {
    const view = mount({ query: 'tuong', results: [makeDisplay('a')] });
    view.fire(field(view), 'onKeyDown', enter(true));
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('hiện vật ngoài phòng 3D: nút đi tới bị khóa nhưng vẫn có link đọc 2D đúng địa chỉ', () => {
    const view = mount({ results: [makeDisplay('a/1', { isOutsideRoom: true })] });
    view.click('Đi tới hiện vật');
    expect(onNavigate).not.toHaveBeenCalled();
    expect(view.one((element) => !!element.props.to, 'link 2D').props.to).toBe(`/collection/${encodeURIComponent('phòng 1')}/exhibits/a%2F1`);
  });

  it('hiện 6 kết quả mỗi lượt; gõ từ khóa mới thì quay về 6 kết quả đầu', () => {
    const results = Array.from({ length: 14 }, (_, index) => makeDisplay(String(index)));
    const view = mount({ results });
    const count = () => view.all((element) => element.type === 'li').length;
    expect(count()).toBe(6);
    view.click('Xem thêm kết quả');
    expect(count()).toBe(12);
    view.click('Xem thêm kết quả');
    expect(count()).toBe(14);
    expect(view.buttons()).not.toContain('Xem thêm kết quả');
    view.rerender(base({ results, query: 'mới' }));
    expect(count()).toBe(6);
  });

  it('báo số kết quả khớp, và gợi ý khi không tìm thấy gì', () => {
    const view = mount({ query: 'x', results: [makeDisplay('a')] });
    expect(status(view)).toEqual(['1 hiện vật khớp']);
    view.rerender(base({ query: 'x' }));
    expect(status(view)).toEqual(['Không tìm thấy hiện vật. Hãy thử từ khóa khác.']);
    view.rerender(base({ query: '   ', results: [makeDisplay('a'), makeDisplay('b')] }));
    expect(status(view)).toEqual(['2 hiện vật trong phòng']);
  });

  it('đang đi thì dừng được; bị chặn đường thì báo và chỉ sang bản 2D', () => {
    const view = mount({ isOpen: false, navigation: navigation('moving') });
    view.click('Dừng điều hướng');
    expect(onCancel).toHaveBeenCalledTimes(1);
    view.rerender(base({ isOpen: false, navigation: navigation('blocked') }));
    expect(status(view)).toEqual(['Không có đường đi an toàn. Bạn có thể đọc chi tiết 2D.']);
    expect(view.buttons()).not.toContain('Dừng điều hướng');
  });

  it('mở ra thì con trỏ vào ô tìm; bấm lại nút để đóng thì focus về nút', () => {
    const view = mount({ isOpen: false });
    expect(input.focus).not.toHaveBeenCalled();
    view.click('Tìm trong phòng');
    expect(setIsOpen.mock.calls).toEqual([[true]]);
    view.rerender(base());
    expect(input.focus).toHaveBeenCalledTimes(1);
    view.click('Tìm trong phòng');
    expect(setIsOpen.mock.calls).toEqual([[true], [false]]);
    expect(opener.focus).toHaveBeenCalledTimes(1);
  });

  it('xóa từ khóa thì ô tìm rỗng và vẫn giữ con trỏ', () => {
    const view = mount({ query: 'abc' });
    input.focus.mockClear();
    view.click('Xóa tìm kiếm');
    expect(onQueryChange.mock.calls).toEqual([['']]);
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  it('tới nơi hoặc khách mở một câu chuyện thì bảng tìm kiếm tự đóng', () => {
    const view = mount({ navigation: navigation('moving') });
    expect(setIsOpen).not.toHaveBeenCalled();
    view.rerender(base({ navigation: navigation('arrived') }));
    expect(setIsOpen.mock.calls).toEqual([[false]]);
    expect(opener.focus).toHaveBeenCalledTimes(1);
    setIsOpen.mockClear();
    view.rerender(base({ navigation: navigation('arrived'), activeHotspotId: 'mắt' }));
    expect(setIsOpen.mock.calls).toEqual([[false]]);
  });
});
