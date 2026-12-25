import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { mountComponent } from './componentTree.testHelper';
import { ImmersiveTour } from './ImmersiveTour';

class FakeElement {
  nodeType = 1; inert = false; isConnected = true; style = { overflow: 'auto' }; focus = vi.fn();
  constructor(readonly attributes: Record<string, string> = {}) {}
  getAttribute(name: string) { return this.attributes[name] ?? null; }
}

describe('ImmersiveTour', () => {
  let dom: ReturnType<typeof installDom>;
  let host: FakeElement, page: FakeElement, chat: FakeElement, body: FakeElement & { children?: FakeElement[] };
  const onEscape = vi.fn(), onClose = vi.fn();
  beforeEach(() => {
    dom = installDom();
    vi.stubGlobal('HTMLElement', FakeElement);
    vi.clearAllMocks();
    host = new FakeElement({ role: 'dialog', 'aria-modal': 'true' });
    page = new FakeElement(); chat = new FakeElement(); chat.inert = true;
    body = Object.assign(new FakeElement(), { children: [page, host, chat] });
    Object.assign(dom.document, { body, activeElement: page });
  });
  afterEach(cleanupHooks);

  const props = (hasModal = false) => ({
    containerRef: { current: host } as unknown as Parameters<typeof ImmersiveTour>[0]['containerRef'],
    roomName: 'Phòng 1', onClose, onEscape, hasModal, children: null,
  });
  const mount = (hasModal = false) => mountComponent(ImmersiveTour, props(hasModal));
  function press(key: string, path: FakeElement[] = [host]) {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
    event.composedPath = () => path as unknown as EventTarget[];
    act(() => { dom.document.dispatchEvent(event); });
    return event;
  }

  it('Escape ở bất kỳ đâu trong phòng lùi một bước; phím khác bỏ qua', () => {
    mount();
    press('a');
    expect(onEscape).not.toHaveBeenCalled();
    expect(press('Escape').defaultPrevented).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('Escape của hộp thoại đang mở (hoặc vừa đóng vì chính phím đó) không làm thoát tham quan', () => {
    const view = mount(true);
    press('Escape');
    view.rerender(props(false));
    press('Escape', [new FakeElement({ role: 'dialog', 'aria-modal': 'true' }), host]);
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('Escape đã được phần khác xử lý thì không xử lý lần nữa', () => {
    mount();
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' });
    event.composedPath = () => [];
    event.preventDefault();
    dom.document.dispatchEvent(event);
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('trong phòng: phần trang phía sau bị khóa và không cuộn; thoát ra thì trả lại nguyên trạng, đúng chỗ đang đọc', () => {
    Object.assign(dom.window, { scrollX: 0, scrollY: 640 });
    const view = mount();
    expect([page.inert, host.inert, chat.inert]).toEqual([true, false, true]);
    expect(body.style.overflow).toBe('hidden');
    view.unmount();
    expect([page.inert, chat.inert]).toEqual([false, true]);
    expect(body.style.overflow).toBe('auto');
    expect(dom.window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 640 }));
    expect(page.focus).toHaveBeenCalledTimes(1);
  });

  it('nút mở phòng không còn trên trang thì không cố trả focus', () => {
    const view = mount();
    page.isConnected = false;
    view.unmount();
    expect(page.focus).not.toHaveBeenCalled();
  });

  it('nút thoát gọi đúng đường thoát, có tên phòng trên đầu', () => {
    const view = mount();
    expect(view.text()).toContain('Phòng 1');
    view.click('Thoát tham quan');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
