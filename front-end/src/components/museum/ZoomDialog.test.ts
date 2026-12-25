import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { fakeEvent, forwarded, mountComponent } from './componentTree.testHelper';
import { ZoomDialog, type ZoomDialogHandle } from './ZoomDialog';

/** `<dialog>` giả: chỉ có phần mở/đóng và hiệu ứng mà khung dùng; hiệu ứng thu chờ test cho chạy xong. */
function makeDialog() {
  const animations: { frames: Keyframe[]; finish: () => void }[] = [];
  const dialog = {
    open: false, style: {}, dataset: {} as Record<string, string>,
    showModal: vi.fn(() => { dialog.open = true; }),
    close: vi.fn(() => { dialog.open = false; }),
    getBoundingClientRect: () => ({ left: 100, top: 100, width: 800, height: 400 }),
    animate: vi.fn((frames: Keyframe[]) => {
      let finish = () => {};
      const finished = new Promise<void>((resolve) => { finish = resolve; });
      animations.push({ frames, finish });
      return { cancel: vi.fn(), finished };
    }),
  };
  return { dialog, animations };
}

describe('ZoomDialog', () => {
  let reduced: boolean;
  const onClosed = vi.fn();
  beforeEach(() => {
    const { window } = installDom();
    reduced = false;
    Object.assign(window, { matchMedia: () => ({ matches: reduced }) });
    onClosed.mockReset();
  });
  afterEach(cleanupHooks);

  function mount(origin: { style: { opacity: string }; getBoundingClientRect: () => object } | null = null) {
    const { dialog, animations } = makeDialog();
    const handle = { current: null as ZoomDialogHandle | null };
    const view = mountComponent(forwarded<object>(ZoomDialog, handle), { label: 'Ảnh lớn', getOrigin: () => origin, onClosed, children: 'NỘI DUNG' }, () => dialog);
    const frame = () => view.one((element) => element.type === 'dialog', 'khung');
    /** Bấm chuột: nhấn xuống ở `down`, nhả ở `up` (mặc định cùng chỗ). */
    const press = (down: object, up = down) => {
      view.fire(frame(), 'onPointerDown', fakeEvent({ target: down, currentTarget: dialog }));
      view.fire(frame(), 'onClick', fakeEvent({ target: up, currentTarget: dialog }));
    };
    /** Trình duyệt bắn sự kiện `close` sau khi dialog đóng. */
    const nativeClose = () => view.fire(frame(), 'onClose', { target: dialog, currentTarget: dialog });
    return { ...view, dialog, animations, handle, frame, press, nativeClose };
  }
  const thumbnail = () => ({ style: { opacity: '' }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 80, height: 40 }) });

  it('phóng ra đúng từ ảnh vừa bấm; ảnh gốc ẩn trong lúc mở và hiện lại khi khung mất', () => {
    const origin = thumbnail();
    const view = mount(origin);
    expect(view.dialog.showModal).toHaveBeenCalledTimes(1);
    // Tâm ảnh (40, 20), tâm khung (500, 300); ảnh nhỏ bằng 1/10 khung.
    expect(view.animations[0].frames[0].transform).toBe('translate(-460px, -280px) scale(0.1, 0.1)');
    expect(origin.style.opacity).toBe('0');
    view.unmount();
    expect(origin.style.opacity).toBe('');
    expect(view.dialog.open).toBe(false);
  });

  it('bấm nền thì khung thu về rồi mới đóng, xong mới báo ra ngoài', async () => {
    const view = mount(thumbnail());
    view.press(view.dialog);
    expect(view.dialog.open).toBe(true);
    expect(view.animations).toHaveLength(2);
    await act(async () => { view.animations[1].finish(); });
    expect(view.dialog.open).toBe(false);
    expect(onClosed).not.toHaveBeenCalled();
    view.nativeClose();
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('bấm trong nội dung, hoặc kéo chọn chữ từ trong ra nền, thì không đóng', () => {
    const view = mount(), text = {};
    view.press(text);
    view.press(text, view.dialog);
    expect(view.animations).toHaveLength(1);
    expect(view.dialog.close).not.toHaveBeenCalled();
  });

  it('Escape cũng thu khung thay vì tắt phụt; bấm dồn không chạy hiệu ứng thu hai lần', () => {
    const view = mount();
    const cancel = fakeEvent({ target: view.dialog, currentTarget: view.dialog });
    view.fire(view.frame(), 'onCancel', cancel);
    expect(cancel.preventDefault).toHaveBeenCalledTimes(1);
    view.press(view.dialog);
    act(() => { view.handle.current!.close(); });
    expect(view.animations).toHaveLength(2);
  });

  it('Escape của khung con (vd. hộp chọn tệp) không đóng khung này', () => {
    const view = mount();
    view.fire(view.frame(), 'onCancel', fakeEvent({ target: {}, currentTarget: view.dialog }));
    expect(view.animations).toHaveLength(1);
  });

  it('khách chọn giảm chuyển động: mở và đóng ngay, không có hiệu ứng', () => {
    reduced = true;
    const view = mount(thumbnail());
    act(() => { view.handle.current!.close(); });
    expect(view.animations).toHaveLength(0);
    expect(view.dialog.open).toBe(false);
  });

  it('chuyển trang khi khung đang mở: sự kiện đóng đến muộn không báo nhầm ra ngoài', () => {
    const view = mount();
    const late = view.frame();
    view.unmount();
    (late.props.onClose as (event: object) => void)({ target: view.dialog, currentTarget: view.dialog });
    expect(onClosed).not.toHaveBeenCalled();
  });
});
