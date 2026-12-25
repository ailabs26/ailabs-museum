import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MuseumProvider } from '@/contexts/MuseumContext';
import { buildGuidedTourSteps } from '@/helpers/buildGuidedTourSteps';
import type { RoomDetail } from '@/validations/roomSchema';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { makeRoom } from './roomFixtures.testHelper';
import { useGuidedCameraTour } from './useGuidedCameraTour';
import { useGuidedTour } from './useGuidedTour';

const DWELL_MS = 15_000;
const ROOM = makeRoom(1, 2);
const [FIRST, SECOND] = buildGuidedTourSteps(ROOM).map((step) => step.exhibitId);

describe('useGuidedCameraTour', () => {
  let dom: ReturnType<typeof installDom>;
  const onSelect = vi.fn();

  beforeEach(() => {
    dom = installDom();
    onSelect.mockReset();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });
  afterEach(() => {
    cleanupHooks();
    vi.useRealTimers();
  });

  function mount() {
    return renderHook(({ room, isOpen }: { room: RoomDetail | undefined; isOpen: boolean }) => useGuidedCameraTour(room, isOpen, onSelect), {
      props: { room: ROOM as RoomDetail | undefined, isOpen: true }, wrapper: ({ children }) => createElement(MuseumProvider, null, children),
    });
  }
  function started() {
    const view = mount();
    act(() => view.result.current.camera.onReady(true));
    act(() => view.result.current.start());
    return view;
  }
  const arrive = (view: ReturnType<typeof mount>) => act(() => view.result.current.camera.onResult(view.result.current.camera.request!, 'arrived'));
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it('cảnh chưa sẵn sàng thì nút bắt đầu chưa có tác dụng', () => {
    const view = mount();
    act(() => view.result.current.start());
    expect(view.result.current).toMatchObject({ phase: 'idle', ready: false });
  });

  it('đi tới hiện vật → xem 15 giây → sang hiện vật kế → hết thì hoàn thành', () => {
    const view = started();
    expect(view.result.current).toMatchObject({ phase: 'moving', camera: { request: { exhibitId: FIRST } } });
    arrive(view);
    expect(view.result.current.phase).toBe('viewing');
    wait(DWELL_MS - 1);
    expect(view.result.current.camera.request?.exhibitId).toBe(FIRST);
    wait(1);
    expect(view.result.current).toMatchObject({ phase: 'moving', camera: { request: { exhibitId: SECOND } } });
    arrive(view);
    wait(DWELL_MS);
    expect(view.result.current).toMatchObject({ phase: 'completed', camera: { request: null } });
    expect(onSelect.mock.calls).toEqual([[FIRST], [SECOND]]);
  });

  it('bị chặn đường → vẫn mở hiện vật nhưng không tự chuyển tiếp', () => {
    const view = started();
    act(() => view.result.current.camera.onResult(view.result.current.camera.request!, 'blocked'));
    wait(DWELL_MS * 2);
    expect(view.result.current).toMatchObject({ phase: 'blocked', camera: { request: { exhibitId: FIRST } } });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('khách tự di chuyển → tạm dừng ngay, kết quả camera đến sau bị bỏ', () => {
    const view = started();
    const request = view.result.current.camera.request!;
    act(() => {
      view.result.current.camera.onManual();
      expect(view.result.current.camera.isCurrent(request)).toBe(false);
      view.result.current.camera.onResult(request, 'arrived');
    });
    expect(view.result.current).toMatchObject({ phase: 'paused', camera: { request: null, hasSession: true } });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('tạm dừng giữa lúc xem thì chỉ đếm tiếp phần thời gian còn lại', () => {
    const view = started();
    arrive(view);
    wait(10_000);
    act(() => view.result.current.pause());
    wait(60_000);
    expect(view.result.current.phase).toBe('paused');
    act(() => view.result.current.tour.resume());
    arrive(view);
    wait(4_999);
    expect(view.result.current.camera.request?.exhibitId).toBe(FIRST);
    wait(1);
    expect(view.result.current.camera.request?.exhibitId).toBe(SECOND);
  });

  it('chuyển sang tab khác → tạm dừng', () => {
    const view = started();
    act(() => { dom.document.hidden = true; dom.document.dispatchEvent(new Event('visibilitychange')); });
    expect(view.result.current.phase).toBe('paused');
  });

  it('đóng khung 3D → tạm dừng; sang phòng khác → kết thúc tour của phòng cũ', () => {
    const view = started();
    view.rerender({ room: ROOM, isOpen: false });
    expect(view.result.current.phase).toBe('paused');
    view.rerender({ room: makeRoom(2, 1), isOpen: true });
    expect(view.result.current).toMatchObject({ phase: 'idle', camera: { hasSession: false } });
  });

  it('phòng trống thì không cho bắt đầu', () => {
    const view = mount();
    view.rerender({ room: makeRoom(1, 0), isOpen: true });
    expect(view.result.current.canStart).toBe(false);
  });
});

describe('useGuidedTour', () => {
  beforeEach(() => { installDom(); });
  afterEach(cleanupHooks);

  it('dùng ngoài MuseumProvider thì báo lỗi rõ ràng', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useGuidedTour(), { props: undefined })).toThrow('MuseumProvider');
    vi.restoreAllMocks();
  });
});
