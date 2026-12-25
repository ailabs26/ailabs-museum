import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tokenStore } from '@/core/auth/token-store';
import { http } from './http-client';
import { loadingStore } from './loading-store';

type Reply = { status: number; data?: unknown };
const ok = (data: unknown): Reply => ({ status: 200, data: { success: true, data, message: null } });
const denied = (message = 'Token hết hạn'): Reply => ({ status: 401, data: { success: false, data: null, message } });
const refreshed = ok({ accessToken: 'new' });

function deferred<T>() {
  let resolve!: (value: T) => void;
  return { promise: new Promise<T>((done) => { resolve = done; }), resolve };
}

describe('http-client — ranh giới phiên và làm mới token', () => {
  const originalAdapter = axios.defaults.adapter;
  const originalClientAdapter = http.raw.defaults.adapter;
  let calls: { path: string; auth: string | undefined }[];
  const countOf = (path: string) => calls.filter((call) => call.path === path).length;

  function answer(reply: (path: string, auth: string | undefined) => Reply | Promise<Reply>) {
    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      const path = (config.url ?? '').replace(/^.*\/api/, '');
      const auth = config.headers.Authorization as string | undefined;
      calls.push({ path, auth });
      const { status, data } = await reply(path, auth);
      const response = { status, statusText: '', data, headers: {}, config };
      if (status >= 400) throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_RESPONSE', config, null, response);
      return response;
    };
    axios.defaults.adapter = adapter;
    http.raw.defaults.adapter = adapter;
  }

  /** `/users` luôn 401; `/auth/refresh` treo tới khi test trả lời. */
  function holdRefresh() {
    const refresh = deferred<Reply>();
    const started = deferred<void>();
    answer((path) => {
      if (path !== '/auth/refresh') return denied();
      started.resolve();
      return refresh.promise;
    });
    return { reply: refresh.resolve, started: started.promise };
  }

  beforeEach(() => {
    calls = [];
    tokenStore.set('old');
  });
  afterEach(() => {
    axios.defaults.adapter = originalAdapter;
    http.raw.defaults.adapter = originalClientAdapter;
    tokenStore.clear();
    expect(loadingStore.getSnapshot(), 'bộ đếm loading phải về 0 sau mỗi ca').toBe(false);
  });

  it('nhiều request 401 cùng lúc chỉ refresh một lần, tất cả gửi lại bằng token mới', async () => {
    answer((path, auth) => (path === '/auth/refresh' ? refreshed : auth === 'Bearer new' ? ok(path) : denied()));
    await expect(Promise.all([http.get('/a'), http.get('/b'), http.get('/c')])).resolves.toEqual(['/a', '/b', '/c']);
    expect(countOf('/auth/refresh')).toBe(1);
  });

  it('401 về muộn sau khi token đã xoay vòng → gửi lại bằng token hiện có, không refresh thêm', async () => {
    const late = deferred<Reply>();
    const sent = deferred<void>();
    answer((path, auth) => {
      if (path === '/auth/refresh') return refreshed;
      if (auth !== 'Bearer old') return ok('xong');
      sent.resolve();
      return late.promise;
    });
    const request = http.get('/slow');
    await sent.promise;
    tokenStore.replace('new');
    late.resolve(denied());
    await expect(request).resolves.toBe('xong');
    expect(countOf('/auth/refresh')).toBe(0);
  });

  it('gửi lại vẫn 401 → kết thúc phiên sau đúng một lần refresh, không lặp vô hạn', async () => {
    answer((path) => (path === '/auth/refresh' ? refreshed : denied('Tài khoản bị khóa')));
    await expect(http.get('/users')).rejects.toMatchObject({ status: 401, message: 'Tài khoản bị khóa' });
    expect([countOf('/auth/refresh'), countOf('/users'), tokenStore.get()]).toEqual([1, 2, null]);
  });

  it.each(['/auth/login', '/auth/login/2fa', '/auth/logout'])('401 của %s trả lỗi ngay, không refresh và không xóa phiên', async (url) => {
    answer((path) => (path === '/auth/refresh' ? refreshed : denied('Sai mật khẩu')));
    await expect(http.post(url, {})).rejects.toMatchObject({ status: 401, message: 'Sai mật khẩu' });
    expect([countOf('/auth/refresh'), tokenStore.get()]).toEqual([0, 'old']);
  });

  it('đã đăng xuất thì 401 không gọi refresh và request không mang Authorization', async () => {
    tokenStore.clear();
    answer((path) => (path === '/auth/refresh' ? refreshed : denied()));
    await expect(http.get('/users')).rejects.toMatchObject({ status: 401 });
    expect(calls).toEqual([{ path: '/users', auth: undefined }]);
  });

  it('đăng xuất trong lúc refresh đang chạy → bỏ token trả về, không mở lại phiên', async () => {
    const refresh = holdRefresh();
    const request = http.get('/users').catch((error: unknown) => error);
    await refresh.started;
    tokenStore.clear();
    refresh.reply(refreshed);
    expect(await request).toMatchObject({ status: 401, message: 'Phiên đăng nhập đã thay đổi' });
    expect([tokenStore.get(), countOf('/users')]).toEqual([null, 1]);
  });

  it('refresh của phiên cũ bị 401 không được xóa phiên mới vừa đăng nhập', async () => {
    const refresh = holdRefresh();
    const request = http.get('/users').catch((error: unknown) => error);
    await refresh.started;
    tokenStore.set('user-b');
    refresh.reply(denied());
    expect(await request).toMatchObject({ status: 401 });
    expect(tokenStore.get()).toBe('user-b');
  });

  it('dữ liệu của người dùng trước về sau khi đổi phiên bị loại', async () => {
    const reply = deferred<Reply>();
    const sent = deferred<void>();
    answer(() => { sent.resolve(); return reply.promise; });
    const request = http.get('/users').catch((error: unknown) => error);
    await sent.promise;
    tokenStore.set('user-b');
    reply.resolve(ok(['dữ liệu của A']));
    expect(await request).toMatchObject({ status: 401, message: 'Phiên đăng nhập đã thay đổi' });
  });

  it('nội dung công khai tải khi chưa đăng nhập vẫn dùng được sau khi đăng nhập', async () => {
    tokenStore.clear();
    const reply = deferred<Reply>();
    const sent = deferred<void>();
    answer(() => { sent.resolve(); return reply.promise; });
    const request = http.get('/rooms');
    await sent.promise;
    tokenStore.set('user-b');
    reply.resolve(ok(['phòng']));
    await expect(request).resolves.toEqual(['phòng']);
  });

  it('phản hồi refresh sai hợp đồng → 502 và giữ phiên', async () => {
    answer((path) => (path === '/auth/refresh' ? ok({ accessToken: '' }) : denied()));
    await expect(http.get('/users')).rejects.toMatchObject({ status: 502 });
    expect(tokenStore.get()).toBe('old');
  });

  it('waitForRefresh đợi refresh đang chạy và không ném lỗi khi refresh hỏng', async () => {
    const refresh = holdRefresh();
    const request = http.get('/users').catch(() => undefined);
    await refresh.started;
    let finished = false;
    const waiting = http.waitForRefresh().then(() => { finished = true; });
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    expect(finished).toBe(false);
    refresh.reply({ status: 503 });
    await expect(waiting).resolves.toBeUndefined();
    await request;
  });
});
