import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { makeSummary } from '@/hooks/roomFixtures.testHelper';
import { forwarded, mountComponent } from './componentTree.testHelper';
import { TourRoomPicker, type TourRoomPickerProps } from './TourRoomPicker';

const ROOMS = Array.from({ length: 6 }, (_, index) => makeSummary(index + 1));
const COVER = { url: 'https://media.example.test/anh.webp', alt: '' };

describe('TourRoomPicker', () => {
  const onSelect = vi.fn();
  const hall = { scrollLeft: 0, scrollWidth: 1800, clientWidth: 600 };
  beforeEach(() => { installDom(); vi.clearAllMocks(); hall.scrollLeft = 0; });
  afterEach(cleanupHooks);
  const mount = (extra: Partial<TourRoomPickerProps> = {}) => mountComponent(forwarded<TourRoomPickerProps>(TourRoomPicker),
    { rooms: ROOMS, selectedSlug: null, onSelect, children: 'NÚT VÀO PHÒNG', ...extra }, () => hall);
  const open = (view: ReturnType<typeof mount>) => view.buttons().filter((name) => view.button(name).props['aria-pressed']);

  it('mỗi phòng một cửa bấm được; chưa chọn phòng nào thì chưa có nút vào', () => {
    const view = mount();
    expect(view.buttons()).toEqual(ROOMS.map((room) => room.name));
    expect(open(view)).toEqual([]);
    expect(view.text()).not.toContain('NÚT VÀO PHÒNG');
    view.click('Phòng 2');
    expect(onSelect.mock.calls).toEqual([['phong-2']]);
  });

  it('chỉ phòng đang chọn mở cửa, có ảnh, tên mới nhất và nút vào', () => {
    const view = mount({ selectedSlug: 'phong-2', cover: COVER, activeName: 'Tên vừa sửa' });
    expect(open(view)).toEqual(['Phòng 2']);
    const covers = view.all((element) => element.props.image === COVER);
    expect(covers).toHaveLength(1);
    expect(view.text()).toContain('Tên vừa sửaNÚT VÀO PHÒNG');
  });

  it('phòng đang chọn không còn trong danh sách thì không mở nhầm cửa khác', () => {
    const view = mount({ selectedSlug: 'da-an' });
    expect(open(view)).toEqual([]);
    expect(view.text()).not.toContain('NÚT VÀO PHÒNG');
    expect(hall.scrollLeft).toBe(0);
  });

  it('nhiều phòng: chọn phòng càng xa thì dãy cửa cuộn càng xa để cửa mở nằm trong khung nhìn', () => {
    const view = mount({ selectedSlug: 'phong-3' });
    const third = hall.scrollLeft;
    view.rerender({ rooms: ROOMS, selectedSlug: 'phong-5', onSelect });
    expect(third).toBeGreaterThan(0);
    expect(hall.scrollLeft).toBeGreaterThan(third);
    expect(hall.scrollLeft).toBeLessThan(hall.scrollWidth - hall.clientWidth + 1);
  });

  it('chưa có phòng nào thì vẫn có tiêu đề, không vẽ dãy cửa rỗng', () => {
    const view = mount({ rooms: [] });
    expect(view.text()).toBe('Chọn phòng để khám phá');
    expect(view.all((element) => element.props.role === 'group')).toEqual([]);
  });
});
