import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tokenStore } from '@/core/auth/token-store';
import { ApiException, endsSession, toApiException } from './api-error';
import { loadingStore } from './loading-store';
import { queryClient } from './query-client';

const notifyError = vi.hoisted(() => vi.fn());
vi.mock('@/shared/components/feedback', () => ({ notify: { error: notifyError } }));

const axiosError = (status: number, data: unknown) => {
  const config = {} as InternalAxiosRequestConfig;
  return new AxiosError(`HTTP ${status}`, 'ERR', config, null, { status, statusText: '', data, headers: {}, config });
};

describe('toApiException', () => {
  it('giữ nguyên ApiException; đọc envelope; mất mạng → status 0; body HTML → thông điệp axios', () => {
    const original = new ApiException('x', 409);
    expect(toApiException(original)).toBe(original);
    expect(toApiException(axiosError(409, { success: false, message: 'Đã đổi', errors: [{ message: 'a' }] }))).toMatchObject({ status: 409, message: 'Đã đổi', errors: [{ message: 'a' }] });
    expect(toApiException(axiosError(500, { success: false, message: null }))).toMatchObject({ message: 'Đã xảy ra lỗi', errors: [] });
    expect(toApiException(new AxiosError('Network Error'))).toMatchObject({ status: 0, message: 'Không kết nối được máy chủ' });
    expect(toApiException(axiosError(502, '<html>'))).toMatchObject({ status: 502, message: 'HTTP 502' });
  });

  it('chỉ 401 kết thúc phiên', () => {
    expect([401, 403, 429, 500].map((status) => endsSession(new ApiException('', status)))).toEqual([true, false, false, false]);
    expect(endsSession(new AxiosError('Network Error'))).toBe(false);
  });
});

describe('queryClient retry', () => {
  const retry = queryClient.getDefaultOptions().queries!.retry as (count: number, error: Error) => boolean;
  it('không thử lại 4xx; 5xx/mất mạng thử tối đa 2 lần', () => {
    expect(retry(0, new ApiException('', 404))).toBe(false);
    expect(retry(0, new ApiException('', 499))).toBe(false);
    expect([0, 1, 2].map((count) => retry(count, new ApiException('', 503)))).toEqual([true, true, false]);
    expect(retry(0, new ApiException('', 0))).toBe(true);
  });
});

describe('loadingStore', () => {
  it('bật khi còn request, tắt khi xong hết; done() thừa không làm âm bộ đếm', () => {
    const listener = vi.fn();
    const unsubscribe = loadingStore.subscribe(listener);
    loadingStore.done();
    loadingStore.start();
    loadingStore.start();
    loadingStore.done();
    expect(loadingStore.getSnapshot()).toBe(true);
    loadingStore.done();
    expect(loadingStore.getSnapshot()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(5);
    unsubscribe();
    loadingStore.start();
    loadingStore.done();
    expect(listener).toHaveBeenCalledTimes(5);
  });
});

describe('tokenStore', () => {
  afterEach(() => tokenStore.clear());
  it('set mở phiên mới; replace (rotation) giữ phiên; clear chặn refresh', () => {
    const seen: (string | null)[] = [];
    const unsubscribe = tokenStore.subscribe((token) => seen.push(token));
    const session = tokenStore.getSessionVersion();
    const version = tokenStore.getVersion();
    tokenStore.set('a');
    tokenStore.replace('b');
    expect([tokenStore.get(), tokenStore.getSessionVersion() - session, tokenStore.getVersion() - version]).toEqual(['b', 1, 2]);
    expect(tokenStore.canRefresh()).toBe(true);
    tokenStore.clear();
    expect([tokenStore.get(), tokenStore.canRefresh()]).toEqual([null, false]);
    unsubscribe();
    tokenStore.set('c');
    expect(seen).toEqual(['a', 'b', null]);
  });
});

describe('handleCmsError', () => {
  it('409 gọi onConflict; lỗi khác không; lỗi lạ hiện thông báo chung, không lộ chi tiết', async () => {
    const { handleCmsError } = await import('./cms-error');
    const onConflict = vi.fn();
    handleCmsError(new ApiException('Đã có bản mới', 409), { onConflict });
    handleCmsError(new ApiException('', 403), { onConflict });
    handleCmsError(new TypeError('x is undefined'), { onConflict });
    expect(onConflict).toHaveBeenCalledTimes(1);
    expect(notifyError.mock.calls.map(([message]) => message)).toEqual([
      'Đã có bản mới', 'Bạn không đủ quyền thực hiện thao tác này', 'Có lỗi xảy ra, vui lòng thử lại',
    ]);
  });
});
