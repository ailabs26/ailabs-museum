import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { useGuidedCameraTour } from '@/hooks/useGuidedCameraTour';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { mountComponent } from './componentTree.testHelper';
import { GuidedTour2DControls } from './GuidedTour2DControls';
import { GuidedTourBar } from './GuidedTourBar';

type Controller = ReturnType<typeof useGuidedCameraTour>;
beforeEach(() => { installDom(); });
afterEach(cleanupHooks);

describe('GuidedTourBar (trong phòng 3D)', () => {
  const spies = { start: vi.fn(), pause: vi.fn(), resume: vi.fn(), next: vi.fn(), previous: vi.fn(), exit: vi.fn(), onContinue2D: vi.fn() };
  beforeEach(() => { vi.clearAllMocks(); });
  const mount = (tour: Partial<Controller['tour']> = {}, controller: Partial<Controller> = {}) => mountComponent(GuidedTourBar, {
    title: 'Tượng', onContinue2D: spies.onContinue2D,
    controller: {
      ready: true, canStart: true, phase: 'viewing', start: spies.start, pause: spies.pause, ...controller,
      tour: { status: 'running', currentIndex: 1, total: 3, canPrevious: true, canNext: true,
        resume: spies.resume, next: spies.next, previous: spies.previous, exit: spies.exit, ...tour },
    } as unknown as Controller,
  });

  it('chưa bắt đầu: chỉ có nút bắt đầu, khóa khi cảnh chưa sẵn sàng hoặc phòng trống', () => {
    const ready = mount({ status: 'idle' });
    ready.click('Bắt đầu tham quan có hướng dẫn');
    expect(spies.start).toHaveBeenCalledTimes(1);
    expect(ready.buttons()).toHaveLength(1);
    mount({ status: 'idle' }, { ready: false }).click('Bắt đầu tham quan có hướng dẫn');
    const empty = mount({ status: 'idle' }, { canStart: false });
    empty.click('Bắt đầu tham quan có hướng dẫn');
    expect(spies.start).toHaveBeenCalledTimes(1);
    expect(empty.text()).toContain('Phòng chưa có hiện vật để tham quan.');
  });

  it('đang chạy thì nút giữa là tạm dừng; đã dừng thì là tiếp tục và đợi cảnh sẵn sàng', () => {
    mount().click('Tạm dừng');
    expect(spies.pause).toHaveBeenCalledTimes(1);
    mount({ status: 'paused' }, { phase: 'paused' }).click('Tiếp tục');
    expect(spies.resume).toHaveBeenCalledTimes(1);
    mount({ status: 'paused' }, { phase: 'paused', ready: false }).click('Tiếp tục');
    expect(spies.resume).toHaveBeenCalledTimes(1);
  });

  it('hoàn thành thì không còn tạm dừng hay tiếp tục; hiện vật cuối không bấm tiếp được', () => {
    const view = mount({ status: 'completed', currentIndex: 2, canNext: false }, { phase: 'completed' });
    expect(view.buttons()).toEqual(['Hiện vật trước', 'Hiện vật tiếp theo', 'Thoát hướng dẫn', 'Tiếp tục trong 2D']);
    view.click('Hiện vật tiếp theo');
    expect(spies.next).not.toHaveBeenCalled();
    expect(view.text()).toContain('3/3 hiện vật · Hoàn thành');
  });

  it('bị chặn đường thì nói rõ và vẫn cho sang hiện vật tiếp theo', () => {
    const view = mount({}, { phase: 'blocked' });
    expect(view.text()).toContain('2/3 hiện vật · Không tìm được góc nhìn an toàn. Đọc chi tiết hoặc chọn Tiếp theo.');
    view.click('Hiện vật tiếp theo');
    expect(spies.next).toHaveBeenCalledTimes(1);
  });
});

describe('GuidedTour2DControls', () => {
  const spies = { onPrevious: vi.fn(), onPause: vi.fn(), onResume: vi.fn(), onNext: vi.fn(), onExit: vi.fn(), onRestart: vi.fn(), onContinue3D: vi.fn() };
  beforeEach(() => { vi.clearAllMocks(); });
  const mount = (extra: Partial<Parameters<typeof GuidedTour2DControls>[0]> = {}) => mountComponent(GuidedTour2DControls, {
    roomName: 'Phòng 1', exhibitName: 'Tượng', status: 'running', currentIndex: 0, total: 4, canPrevious: false, ...spies, ...extra,
  });
  const called = () => Object.entries(spies).filter(([, spy]) => spy.mock.calls.length).map(([name]) => name);

  it('nút giữa theo trạng thái: đang chạy thì dừng, đang dừng thì chạy tiếp', () => {
    mount().click('Tạm dừng');
    expect(called()).toEqual(['onPause']);
    vi.clearAllMocks();
    mount({ status: 'paused' }).click('Tiếp tục');
    expect(called()).toEqual(['onResume']);
  });

  it('hoàn thành: đổi thành bắt đầu lại, không còn nút đi tiếp', () => {
    const view = mount({ status: 'completed', currentIndex: 3, canPrevious: true });
    expect(view.buttons()).toEqual(['Hiện vật trước', 'Bắt đầu lại', 'Tiếp tục trong 3D', 'Thoát hướng dẫn']);
    view.click('Bắt đầu lại');
    expect(called()).toEqual(['onRestart']);
  });

  it('bước đầu không lùi được; bước và tiến độ đọc được', () => {
    const view = mount();
    view.click('Hiện vật trước');
    expect(called()).toEqual([]);
    expect(view.text()).toContain('Bước 1/4 · Đang tham quan');
    const bar = () => view.one((element) => typeof element.props.value === 'number', 'tiến độ').props.value;
    expect(bar()).toBe(25);
    view.rerender({ roomName: '', exhibitName: '', status: 'paused', currentIndex: 0, total: 0, canPrevious: false, ...spies });
    expect(bar()).toBe(0);
  });
});
