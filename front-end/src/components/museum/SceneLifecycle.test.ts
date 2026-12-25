import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebglStatus } from '@/helpers/webglRecovery';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { markup, mountComponent } from './componentTree.testHelper';
import { PhotoCapture } from './PhotoCapture';
import { SceneFallback } from './SceneFallback';
import { SceneLifecycle } from './SceneLifecycle';
import { cleanupScenes, installSceneDom, mountScene } from './scene.testHelper';

afterEach(() => { cleanupScenes(); cleanupHooks(); vi.useRealTimers(); });

describe('SceneLifecycle: GPU bị ngắt giữa lúc tham quan', () => {
  let statuses: WebglStatus[];
  beforeEach(() => {
    installSceneDom();
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    statuses = [];
  });

  function mount() {
    const context = { lost: false };
    const info = { render: { frame: 0 } };
    const scene = mountScene(createElement(SceneLifecycle, { onStatus: (status) => { statuses.push(status); } }), {
      gl: { info, getContext: () => ({ isContextLost: () => context.lost }), render: () => { info.render.frame += 1; } },
    });
    const emit = (type: 'lost' | 'restored') => {
      context.lost = type === 'lost';
      const event = new Event(`webglcontext${type}`, { cancelable: true });
      act(() => { scene.canvas.dispatchEvent(event); });
      return event;
    };
    const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
    return { ...scene, context, emit, wait, loop: () => scene.state().frameloop };
  }

  it('mất rồi có lại: ngừng vẽ trong lúc chờ, và chỉ báo sẵn sàng sau khi vẽ được một khung hình thật', () => {
    const view = mount();
    expect(view.emit('lost').defaultPrevented).toBe(true);
    expect(view.loop()).toBe('never');
    view.emit('restored');
    expect(view.loop()).toBe('demand');
    view.wait(1000);
    expect(statuses).toEqual(['recovering', 'verifying']);
    view.frames(1);
    view.wait(0);
    expect(statuses).toEqual(['recovering', 'verifying', 'ready']);
  });

  it('báo đã có lại nhưng không vẽ được thì không coi là xong; quá hạn thì chuyển sang bản 2D', () => {
    const view = mount();
    view.emit('lost');
    view.emit('restored');
    view.context.lost = true;
    view.frames(1);
    view.wait(0);
    expect(statuses).toEqual(['recovering', 'verifying']);
    view.wait(8000);
    expect(statuses.at(-1)).toBe('failed');
    expect(view.loop()).toBe('never');
  });

  it('rời phòng trong lúc chờ khôi phục thì không còn báo gì về trang', () => {
    const view = mount();
    view.emit('lost');
    view.unmount();
    view.wait(20_000);
    expect(statuses).toEqual(['recovering']);
  });
});

describe('PhotoCapture', () => {
  beforeEach(() => { installSceneDom(); });
  function mount(gl: object = {}) {
    const bind = vi.fn<(capture: (() => string | null) | null) => void>();
    const scene = mountScene(createElement(PhotoCapture, { bind }), { gl });
    return { ...scene, bind, capture: () => bind.mock.lastCall![0]!() };
  }

  it('chụp đúng khung hình hiện tại: vẽ lại rồi mới đọc ảnh', () => {
    const view = mount();
    const before = view.gl.render.mock.calls.length;
    expect(view.capture()).toMatch(/^data:image\/png/);
    expect(view.gl.render.mock.calls.length).toBe(before + 1);
    expect(view.gl.render.mock.lastCall).toEqual([view.state().scene, view.camera]);
  });

  it('mất WebGL hoặc vẽ lỗi thì trả về null thay vì ảnh trắng hay lỗi; rời phòng thì gỡ nút chụp', () => {
    expect(mount({ getContext: () => ({ isContextLost: () => true }) }).capture()).toBeNull();
    const broken = mount();
    broken.gl.render.mockImplementation(() => { throw new Error('GPU'); });
    expect(broken.capture()).toBeNull();
    broken.unmount();
    expect(broken.bind.mock.lastCall).toEqual([null]);
  });
});

describe('SceneFallback', () => {
  beforeEach(() => { installDom(); });
  const message = { focus: vi.fn() };
  const mount = (extra: Partial<Parameters<typeof SceneFallback>[0]> = {}) => mountComponent(SceneFallback,
    { read2dHref: '/collection?room=phong-1', onUnavailable: vi.fn(), ...extra }, () => message);

  it('luôn có đường đọc tiếp bằng 2D; được đọc lên ngay nhờ focus vào thông báo', () => {
    const onUnavailable = vi.fn();
    const view = mount({ onUnavailable });
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(message.focus).toHaveBeenCalledTimes(1);
    expect(view.buttons()).toEqual([]);
    const html = markup(SceneFallback, { read2dHref: '/collection?room=phong-1', onUnavailable });
    expect(html).toMatch(/<a href="\/collection\?room=phong-1">Tiếp tục đọc trong giao diện 2D<\/a>/);
    expect(html).toContain('href="#museum-catalogue"');
    expect(html).toContain('role="status"');
  });

  it('còn lượt thì cho thử lại; hết lượt thì bỏ nút và nói rõ', () => {
    const onRetry = vi.fn();
    const view = mount({ onRetry, retriesRemaining: 1 });
    expect(view.text()).toContain('Còn 1 lượt thử 3D');
    view.click('Thử lại 3D');
    expect(onRetry).toHaveBeenCalledTimes(1);
    const spent = mount({ onRetry, retriesRemaining: 0 });
    expect(spent.buttons()).toEqual([]);
    expect(spent.text()).toContain('Đã hết lượt thử 3D.');
  });
});
