import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { uuid } from './roomFixtures.testHelper';
import { useExhibitComparison } from './useExhibitComparison';

const ref = (exhibit: number, room = 1) => ({ roomId: uuid(room), exhibitId: uuid(exhibit) });

describe('useExhibitComparison', () => {
  beforeEach(() => { installDom(); });
  afterEach(cleanupHooks);

  const mount = () => renderHook(() => useExhibitComparison(), { props: undefined }).result;

  it('chọn rồi chọn lại cùng hiện vật thì bỏ ra, kèm thông báo cho trình đọc màn hình', () => {
    const compare = mount();
    act(() => compare.current.toggle(ref(101)));
    expect(compare.current).toMatchObject({ selection: [ref(101)], message: 'Đã thêm hiện vật vào so sánh.' });
    act(() => compare.current.toggle({ ...ref(101) }));
    expect(compare.current).toMatchObject({ selection: [], message: 'Đã bỏ hiện vật khỏi so sánh.' });
  });

  it('tối đa 3: hiện vật thứ tư bị từ chối, vẫn bỏ được một cái rồi thêm lại', () => {
    const compare = mount();
    for (const id of [101, 102, 103, 104]) act(() => compare.current.toggle(ref(id)));
    expect(compare.current.selection).toEqual([ref(101), ref(102), ref(103)]);
    expect(compare.current.message).toContain('Tối đa 3');
    act(() => compare.current.toggle(ref(102)));
    act(() => compare.current.toggle(ref(104)));
    expect(compare.current.selection).toEqual([ref(101), ref(103), ref(104)]);
  });

  it('cùng mã hiện vật ở phòng khác là lựa chọn khác', () => {
    const compare = mount();
    act(() => compare.current.toggle(ref(101, 1)));
    act(() => compare.current.toggle(ref(101, 2)));
    expect(compare.current.selection).toHaveLength(2);
  });

  it('xóa hết', () => {
    const compare = mount();
    act(() => compare.current.toggle(ref(101)));
    act(() => compare.current.clear());
    expect(compare.current).toMatchObject({ selection: [], message: 'Đã xóa lựa chọn so sánh.' });
  });
});
