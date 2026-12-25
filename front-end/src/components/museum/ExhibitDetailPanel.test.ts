import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { makeDisplay, makeModel, mountComponent, type TreeElement } from './componentTree.testHelper';
import { ExhibitDetailPanel } from './ExhibitDetailPanel';

type PanelProps = Parameters<typeof ExhibitDetailPanel>[0];
type Tracks = NonNullable<MuseumDisplay['audioTracks']>;
const track = (name: string, transcript: string | null = null) => ({ audio: { url: `https://media.example.test/${name}.mp3` }, subtitle: null, transcript });

describe('ExhibitDetailPanel', () => {
  const onClose = vi.fn(), onSelectHotspot = vi.fn(), onSelectObject = vi.fn();
  const title = { focus: vi.fn() }, viewButton = { focus: vi.fn() }, panel = { scrollTop: 0 };
  let dom: ReturnType<typeof installDom>;
  beforeEach(() => { dom = installDom(); vi.clearAllMocks(); panel.scrollTop = 0; });
  afterEach(cleanupHooks);

  const refs = (element: TreeElement) => element.type === 'aside' ? panel : 'data-exhibit-detail-title' in element.props ? title : viewButton;
  const mount = (display: MuseumDisplay, extra: Partial<PanelProps> = {}) => mountComponent(ExhibitDetailPanel, { display, onClose, ...extra }, refs);
  const player = (view: ReturnType<typeof mount>) => view.one((element) => 'onLocaleChange' in element.props, 'trình phát').props as {
    src?: string; locale: string; availableLocales: string[]; onLocaleChange: (locale: string) => void;
  };

  describe('thuyết minh', () => {
    const tracks = { vi: track('vi', 'Lời tiếng Việt'), en: track('en', 'English words') } as unknown as Tracks;

    it('phát bản theo ngôn ngữ giao diện; khách đổi bản thu thì báo rõ đang nghe tiếng gì', () => {
      const view = mount(makeDisplay('a', { audioTracks: tracks, displayLocale: 'vi' }));
      expect(player(view)).toMatchObject({ src: tracks.vi!.audio.url, locale: 'vi', availableLocales: ['vi', 'en'] });
      expect(view.text()).not.toContain('hiện có bằng');
      view.fire(view.one((element) => 'onLocaleChange' in element.props, 'trình phát'), 'onLocaleChange', 'en' as unknown as object);
      expect(player(view)).toMatchObject({ src: tracks.en!.audio.url, locale: 'en' });
      expect(view.text()).toContain('Thuyết minh và phụ đề hiện có bằng English.');
    });

    it('bản thu đã chọn chỉ áp dụng cho hiện vật đó, sang hiện vật khác về lại mặc định', () => {
      const view = mount(makeDisplay('a', { audioTracks: tracks, displayLocale: 'vi' }));
      view.fire(view.one((element) => 'onLocaleChange' in element.props, 'trình phát'), 'onLocaleChange', 'en' as unknown as object);
      view.rerender({ display: makeDisplay('b', { audioTracks: tracks, displayLocale: 'vi' }), onClose });
      expect(player(view).locale).toBe('vi');
    });

    it('giao diện Pháp chỉ có lời gốc: hiện lời gốc kèm ghi chú; đổi sang bản thu Anh thì lời đổi theo', () => {
      const view = mount(makeDisplay('a', {
        audioTracks: tracks, displayLocale: 'fr', transcript: 'Lời tiếng Việt', transcriptIsOriginal: true, transcriptLocale: 'vi',
      }));
      expect(view.text()).toContain('Chưa có bản dịch thuyết minh, đang hiển thị bản tiếng Việt gốc.');
      expect(view.text()).toContain('Lời tiếng Việt');
      view.fire(view.one((element) => 'onLocaleChange' in element.props, 'trình phát'), 'onLocaleChange', 'en' as unknown as object);
      expect(view.text()).toContain('English words');
      expect(view.text()).not.toContain('Lời tiếng Việt');
      expect(view.text()).not.toContain('bản tiếng Việt gốc');
    });

    it('lời đã dịch đúng ngôn ngữ thì giữ nguyên dù khách nghe bản thu khác', () => {
      const view = mount(makeDisplay('a', { audioTracks: tracks, displayLocale: 'fr', transcript: 'Paroles', transcriptLocale: 'fr' }));
      view.fire(view.one((element) => 'onLocaleChange' in element.props, 'trình phát'), 'onLocaleChange', 'en' as unknown as object);
      expect(view.text()).toContain('Paroles');
      expect(view.text()).not.toContain('English words');
    });

    it('không có lời thuyết minh thì không hiện mục trống', () => {
      expect(mount(makeDisplay('a', { transcript: '   ' })).text()).not.toContain('Bản thuyết minh');
    });
  });

  describe('xem riêng mô hình', () => {
    const display = makeDisplay('a', { model: makeModel('a') });
    const viewer = (view: ReturnType<typeof mount>) => view.all((element) => 'onBack' in element.props);

    it('mở rồi quay lại thì focus trở về đúng nút vừa bấm', () => {
      const view = mount(display, { objects: [display], onSelectObject });
      expect(viewButton.focus).not.toHaveBeenCalled();
      view.click('Xem riêng hiện vật');
      expect(viewer(view)).toHaveLength(1);
      view.fire(viewer(view)[0], 'onBack');
      expect(viewer(view)).toHaveLength(0);
      expect(viewButton.focus).toHaveBeenCalledTimes(1);
    });

    it('chuyển sang hiện vật không có mô hình thì thoát khung xem riêng', () => {
      const view = mount(display, { objects: [display], onSelectObject });
      view.click('Xem riêng hiện vật');
      view.rerender({ display: makeDisplay('b'), objects: [display], onSelectObject, onClose });
      expect(viewer(view)).toHaveLength(0);
      expect(view.buttons()).not.toContain('Xem riêng hiện vật');
    });
  });

  describe('điểm chú ý', () => {
    const hotspots = [{ id: 'mắt', label: 'Đôi mắt', body: 'Khảm trai' }, { id: 'đế', label: '', body: 'Gỗ' }];
    const display = makeDisplay('a', { hotspots });

    it('chọn một điểm thì mở đúng câu chuyện của điểm đó; điểm không tên lấy tên hiện vật', () => {
      const view = mount(display, { onSelectHotspot });
      view.click('Đôi mắt');
      view.click('Hiện vật a');
      expect(onSelectHotspot.mock.calls).toEqual([['a', 'mắt'], ['a', 'đế']]);
    });

    it('đang đọc câu chuyện thì cuộn lên đầu và ẩn danh sách điểm, khỏi lặp nội dung', () => {
      const view = mount(display, { onSelectHotspot });
      panel.scrollTop = 400;
      view.rerender({ display, onClose, onSelectHotspot, onCloseStory: vi.fn(), story: { hotspot: hotspots[0], hotspots, index: 0 } });
      expect(panel.scrollTop).toBe(0);
      expect(view.buttons()).not.toContain('Đôi mắt');
      expect(view.all((element) => 'story' in element.props)).toHaveLength(1);
    });
  });

  it('mở hiện vật mới thì focus vào tên hiện vật, trừ khi khách đang gõ ở ô tìm hoặc bấm điểm tương tác', () => {
    const view = mount(makeDisplay('a'));
    expect(title.focus).toHaveBeenCalledTimes(1);
    dom.document.activeElement = { matches: () => false, closest: (selector: string) => selector === '[data-exhibit-search]' ? {} : null };
    view.rerender({ display: makeDisplay('b'), onClose });
    dom.document.activeElement = { matches: (selector: string) => selector === '[data-hotspot-control]', closest: () => null };
    view.rerender({ display: makeDisplay('c'), onClose });
    expect(title.focus).toHaveBeenCalledTimes(1);
    dom.document.activeElement = null;
    view.rerender({ display: makeDisplay('d'), onClose });
    expect(title.focus).toHaveBeenCalledTimes(2);
  });
});
