import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { useImmersiveTour } from './useImmersiveTour';

class FakeElement {
  isConnected = true;
  focus = vi.fn();
}

describe('useImmersiveTour', () => {
  let dom: ReturnType<typeof installDom>;
  let opener: FakeElement;
  const exitFullscreen = vi.fn(async () => { setFullscreen(null); });

  function setFullscreen(element: unknown) {
    dom.document.fullscreenElement = element;
    dom.document.dispatchEvent(new Event('fullscreenchange'));
  }

  beforeEach(() => {
    dom = installDom();
    vi.stubGlobal('HTMLElement', FakeElement);
    opener = new FakeElement();
    exitFullscreen.mockClear();
    Object.assign(dom.document, { activeElement: opener, exitFullscreen });
    Object.assign(dom.window, { scrollX: 0, scrollY: 420 });
  });
  afterEach(cleanupHooks);

  /** `requestFullscreen` do từng ca quyết định; host thay cho thẻ div mà trang gắn vào `containerRef`. */
  function mount(requestFullscreen: (host: object) => Promise<void>) {
    const view = renderHook(() => useImmersiveTour(), { props: undefined });
    const host: { requestFullscreen: () => Promise<void> } = { requestFullscreen: () => requestFullscreen(host) };
    (view.result.current.containerRef as { current: unknown }).current = host;
    return { ...view, host };
  }
  const granted = async (host: object) => { setFullscreen(host); };

  it('mở toàn màn hình; đóng thì thoát, trả lại vị trí cuộn và focus nút đã bấm', async () => {
    const { result, host } = mount(granted);
    await act(async () => result.current.open());
    expect([result.current.isOpen, dom.document.fullscreenElement]).toEqual([true, host]);
    await act(async () => result.current.close());
    expect([result.current.isOpen, dom.document.fullscreenElement]).toEqual([false, null]);
    expect(dom.window.scrollTo).toHaveBeenCalledWith({ left: 0, top: 420, behavior: 'instant' });
    expect(opener.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it.each([
    ['từ chối', () => Promise.reject(new Error('denied'))], ['ném lỗi đồng bộ', () => { throw new Error('cũ'); }],
  ])('trình duyệt %s toàn màn hình → lớp phủ vẫn mở', async (_name, request) => {
    const { result } = mount(request);
    await act(async () => result.current.open());
    expect(result.current.isOpen).toBe(true);
  });

  it('khách nhấn Esc thoát toàn màn hình → đóng tour', async () => {
    const { result } = mount(granted);
    await act(async () => result.current.open());
    act(() => setFullscreen(null));
    expect(result.current.isOpen).toBe(false);
  });

  it('đang trong kính VR mà mất toàn màn hình → không đóng tour', async () => {
    const { result } = mount(granted);
    await act(async () => result.current.open());
    result.current.isXrPresentingRef.current = true;
    act(() => setFullscreen(null));
    expect(result.current.isOpen).toBe(true);
  });

  it('đã đóng trước khi trình duyệt cấp toàn màn hình → tự thoát, không kẹt màn hình trống', async () => {
    let grant!: () => void;
    const { result } = mount((host) => new Promise((resolve) => { grant = () => { setFullscreen(host); resolve(); }; }));
    await act(async () => result.current.open());
    act(() => result.current.close());
    await act(async () => grant());
    expect(dom.document.fullscreenElement).toBeNull();
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('rời trang khi đang mở → thoát toàn màn hình; nút cũ đã bị gỡ thì không focus', async () => {
    const view = mount(granted);
    await act(async () => view.result.current.open());
    opener.isConnected = false;
    view.unmount();
    expect(dom.document.fullscreenElement).toBeNull();
    expect(opener.focus).not.toHaveBeenCalled();
  });
});
