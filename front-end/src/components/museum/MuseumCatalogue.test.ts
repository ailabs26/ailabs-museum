import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { makeDisplay, makeModel, markup, mountComponent } from './componentTree.testHelper';
import { MediaCreditList } from './MediaCreditList';
import { MuseumCatalogue } from './MuseumCatalogue';

beforeEach(() => { installDom(); });
afterEach(cleanupHooks);

describe('MuseumCatalogue', () => {
  const onSelect = vi.fn();
  const mount = (displays = [makeDisplay('a'), makeDisplay('b')], selectedId: string | null = null) => mountComponent(MuseumCatalogue, { displays, selectedId, onSelect });

  it('mỗi hiện vật một nút mang tên riêng; hiện vật đang mở được đánh dấu', () => {
    const view = mount(undefined, 'b');
    expect(view.buttons()).toEqual(['Xem chi tiết Hiện vật a', 'Xem chi tiết Hiện vật b']);
    expect(view.buttons().map((name) => view.button(name).props['aria-pressed'])).toEqual([false, true]);
    view.click('Xem chi tiết Hiện vật a');
    expect(onSelect.mock.calls).toEqual([['a']]);
  });

  it('hiện vật ngoài phòng 3D vẫn đọc được trong danh mục và có lời giải thích', () => {
    const note = 'nằm ngoài phạm vi phòng 3D';
    const view = mount([makeDisplay('a'), makeDisplay('ngoài', { isOutsideRoom: true })]);
    expect(view.text().split(note)).toHaveLength(3); // Một lần chung, một lần ở đúng hiện vật đó.
    expect(view.buttons()).toContain('Xem chi tiết Hiện vật ngoài');
    expect(mount().text()).not.toContain(note);
  });

  it('lời dẫn nói đúng phòng có mô hình 3D hay chỉ có hình khối; phòng trống thì báo trống', () => {
    expect(mount([makeDisplay('a', { model: makeModel('a') })]).text()).toContain('Các mô hình hiện vật có thể khám phá trong phòng 3D.');
    expect(mount().text()).toContain('đang hiển thị hình khối thay thế');
    expect(markup(MuseumCatalogue, { displays: [], selectedId: null, onSelect })).toContain('Phòng này chưa có hiện vật được xuất bản.');
  });
});

describe('MediaCreditList', () => {
  it('chỉ ghi phần thông tin có thật, ngăn cách gọn, không để lại nhãn trống', () => {
    const html = markup(MediaCreditList, { credits: [
      { label: 'Ảnh', author: 'An', source: null, license: 'CC BY 4.0' }, { label: 'Mô hình', author: null, source: 'Kho lưu trữ', license: null },
    ] });
    const lines = [...html.matchAll(/<li>(.*?)<\/li>/g)].map(([, line]) => line.replace(/<[^>]+>/g, ''));
    expect(lines).toEqual(['Ảnh: Tác giả: An · Giấy phép: CC BY 4.0', 'Mô hình: Nguồn: Kho lưu trữ']);
  });
});
