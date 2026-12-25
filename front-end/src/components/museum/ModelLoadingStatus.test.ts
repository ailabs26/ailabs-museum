import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModelLoadState } from '@/helpers/roomModelAssets';
import { cleanupHooks, installDom } from '@/hooks/renderHook.testHelper';
import { makeDisplay, makeModel, mountComponent } from './componentTree.testHelper';
import { ModelLoadingStatus } from './ModelLoadingStatus';

type StatusProps = Parameters<typeof ModelLoadingStatus>[0];
const NOW = 1_000_000;
const ready = { status: 'ready' } as ModelLoadState;
const loading = (progress: number): ModelLoadState => ({ status: 'loading', progress });
const failed = (extra: object = {}) => ({
  status: 'error', message: 'Không tải được mô hình. Vui lòng thử lại.', attempt: 1, retriesRemaining: 2, retryAt: 0, ...extra,
}) as ModelLoadState;

describe('ModelLoadingStatus', () => {
  const onRetry = vi.fn(), onRetryRender = vi.fn();
  const vase = makeDisplay('bình', { model: makeModel('sum-binh') });
  const statue = makeDisplay('tượng', { model: makeModel('sum-tuong') });

  beforeEach(() => {
    const { window } = installDom();
    vi.useFakeTimers({ now: NOW });
    Object.assign(window, { setTimeout, clearTimeout });
    vi.clearAllMocks();
  });
  afterEach(() => { cleanupHooks(); vi.useRealTimers(); });

  const mount = (states: Record<string, ModelLoadState>, extra: Partial<StatusProps> = {}) => mountComponent(ModelLoadingStatus, {
    displays: [vase, statue], models: new Map(Object.entries(states)), onRetry, onRetryRender, ...extra,
  });
  const progress = (view: ReturnType<typeof mount>) => view.one((element) => typeof element.props.value === 'number', 'thanh tiến độ').props.value;

  it('đếm mô hình đã tải xong và tiến độ chung; xong hết thì bỏ thanh tiến độ', () => {
    const view = mount({ bình: ready, tượng: loading(0.5) });
    expect(view.text()).toContain('Đã tải 1/2 mô hình 3D');
    expect(progress(view)).toBeGreaterThan(50);
    expect(progress(view)).toBeLessThan(100);
    view.rerender({ displays: [vase, statue], models: new Map([['bình', ready], ['tượng', ready]]), onRetry });
    expect(view.text()).toBe('Đã tải 2/2 mô hình 3D');
    expect(view.all((element) => typeof element.props.value === 'number')).toEqual([]);
  });

  it('tải đủ byte nhưng chưa dựng xong thì chưa báo 100%', () => {
    expect(progress(mount({ bình: loading(1), tượng: loading(1) }))).toBeLessThan(100);
  });

  it('không tính hiện vật không có mô hình hoặc nằm ngoài phòng; không còn gì để tải thì ẩn hẳn', () => {
    const outside = makeDisplay('ngoài', { model: makeModel('x'), isOutsideRoom: true });
    expect(mount({ bình: ready }, { displays: [vase, makeDisplay('khối'), outside] }).text()).toBe('Đã tải 1/1 mô hình 3D');
    expect(mount({}, { displays: [makeDisplay('khối'), outside] }).result.current).toBeNull();
  });

  it('tệp lỗi: nêu tên hiện vật, lý do, số lượt còn lại và tải lại đúng tệp đó', () => {
    const view = mount({ bình: ready, tượng: failed() });
    expect(view.text()).toContain('Không tải được mô hình: Hiện vật tượng. Không tải được mô hình. Vui lòng thử lại.');
    expect(view.text()).toContain('Còn 2 lượt thử.');
    expect(view.buttons()).toEqual(['Thử lại Hiện vật tượng']);
    view.click('Thử lại Hiện vật tượng');
    expect(onRetry.mock.calls).toEqual([['sum-tuong']]);
    expect(onRetryRender).not.toHaveBeenCalled();
  });

  it('đang trong thời gian chờ thì khóa nút, hết giờ tự mở lại mà không cần thao tác nào', () => {
    const view = mount({ bình: ready, tượng: failed({ retryAt: NOW + 2000 }) });
    view.click('Thử lại Hiện vật tượng');
    expect(onRetry).not.toHaveBeenCalled();
    expect(view.text()).toContain('Vui lòng chờ trước khi thử lại.');
    act(() => { vi.advanceTimersByTime(1900); });
    expect(view.text()).toContain('Vui lòng chờ trước khi thử lại.');
    act(() => { vi.advanceTimersByTime(200); });
    expect(view.text()).toContain('Còn 2 lượt thử.');
    view.click('Thử lại Hiện vật tượng');
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('hai tệp chờ khác nhau: mỗi nút mở đúng lúc của nó', () => {
    const view = mount({ bình: failed({ retryAt: NOW + 1000 }), tượng: failed({ retryAt: NOW + 5000 }) });
    const locked = () => view.buttons().filter((name) => view.button(name).props.disabled);
    expect(locked()).toHaveLength(2);
    act(() => { vi.advanceTimersByTime(1100); });
    expect(locked()).toEqual(['Thử lại Hiện vật tượng']);
    act(() => { vi.advanceTimersByTime(4000); });
    expect(locked()).toEqual([]);
  });

  it('hết lượt thử thì khóa nút và chỉ cách đi tiếp', () => {
    const view = mount({ bình: ready, tượng: failed({ retriesRemaining: 0 }) });
    view.click('Thử lại Hiện vật tượng');
    expect(onRetry).not.toHaveBeenCalled();
    expect(view.text()).toContain('Đã hết lượt thử. Vui lòng mở lại 3D hoặc liên hệ quản trị.');
  });

  it('tải được nhưng vẽ lỗi: không tính là xong, và thử lại phần vẽ chứ không tải lại tệp', () => {
    const view = mount({ bình: ready, tượng: ready }, { renderStates: { tượng: { checksum: 'sum-tuong', attempts: 1, failed: true } } });
    expect(view.text()).toContain('Đã tải 1/2 mô hình 3D');
    expect(view.text()).toContain('Lỗi hiển thị mô hình.');
    expect(view.text()).toContain('Còn 2 lượt thử.');
    view.click('Thử lại Hiện vật tượng');
    expect(onRetryRender.mock.calls).toEqual([['tượng']]);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('lỗi vẽ của tệp cũ không gắn sang tệp mới vừa thay', () => {
    const view = mount({ bình: ready, tượng: ready }, { renderStates: { tượng: { checksum: 'tệp cũ', attempts: 3, failed: true } } });
    expect(view.text()).toBe('Đã tải 2/2 mô hình 3D');
  });
});
