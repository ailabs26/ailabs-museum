import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanupHooks, installDom, renderHook, waitUntil } from '@/hooks/renderHook.testHelper';
import { envelope, failure, stubHttp, type SeenRequest, type StubReply } from '@/services/stubHttp.testHelper';
import { AuthProvider } from './auth.context';
import { tokenStore } from './token-store';
import { useAuth } from './use-auth';

const USER = { id: 'a1111111-1111-4111-8111-111111111111', email: 'a@example.test', displayName: 'A', roles: ['editor'], permissions: ['room:read', 'room:update'] };
const CREDENTIALS = { email: 'a@example.test', password: 'p' };

/** Chạy hành động có thể thất bại: bắt lỗi bên trong `act` (nếu không React bỏ dở việc cập nhật state) rồi ném lại. */
async function run(action: () => Promise<unknown>): Promise<void> {
  let failed: { reason: unknown } | undefined;
  await act(async () => { await action().catch((reason: unknown) => { failed = { reason }; }); });
  if (failed) throw failed.reason;
}

describe('AuthProvider', () => {
  let client: QueryClient;
  let stub: ReturnType<typeof stubHttp>;
  /** Trả lời theo đường dẫn cuối; ghi đè từng ca. */
  let replies: Record<string, (request: SeenRequest) => StubReply | Promise<StubReply>>;
  const sent = (path: string) => stub.seen.filter((request) => request.url.endsWith(path)).length;

  beforeEach(() => {
    installDom();
    tokenStore.set('old');
    client = new QueryClient();
    replies = {
      '/auth/me': () => ({ body: envelope(USER) }),
      '/auth/logout': () => ({ body: envelope(null) }),
      '/auth/logout-all': () => ({ body: envelope({ id: USER.id }) }),
      '/auth/refresh': () => failure(401, 'Hết phiên'),
    };
    stub = stubHttp((request) => {
      const path = Object.keys(replies).find((key) => request.url.endsWith(key));
      return path ? replies[path](request) : failure(404, 'Không có');
    });
  });
  afterEach(() => {
    cleanupHooks();
    stub.restore();
    client.clear();
    tokenStore.clear();
  });

  async function mount() {
    const view = renderHook(() => useAuth(), {
      props: undefined,
      wrapper: ({ children }) => createElement(QueryClientProvider, { client }, createElement(AuthProvider, null, children)),
    });
    expect(view.result.current.isLoading).toBe(true);
    await waitUntil(() => !view.result.current.isLoading, 'khôi phục phiên');
    return view.result;
  }

  it('còn phiên → có user và chỉ các quyền được cấp', async () => {
    const auth = await mount();
    expect(auth.current).toMatchObject({ isAuthenticated: true, restoreError: null, user: { email: USER.email } });
    expect(auth.current.hasPermission('room:read')).toBe(true);
    expect(auth.current.hasPermission('room:delete')).toBe(false);
    expect(auth.current.hasPermission('room')).toBe(false);
    expect(auth.current.hasAnyPermission(['room:delete', 'room:update'])).toBe(true);
    expect(auth.current.hasAnyPermission([])).toBe(false);
  });

  it('hết phiên (refresh 401) → coi là chưa đăng nhập, không báo lỗi tạm thời, không còn quyền nào', async () => {
    replies['/auth/me'] = () => failure(401, 'Hết hạn');
    const auth = await mount();
    expect(auth.current).toMatchObject({ user: null, isAuthenticated: false, restoreError: null });
    expect(auth.current.hasPermission('room:read')).toBe(false);
    expect(tokenStore.get()).toBeNull();
  });

  it('máy chủ lỗi khi khôi phục → giữ phiên, báo lỗi; thử lại thành công thì vào được', async () => {
    replies['/auth/me'] = () => failure(503, 'Máy chủ bận');
    const auth = await mount();
    expect(auth.current).toMatchObject({ isAuthenticated: false, restoreError: 'Máy chủ bận' });
    expect(tokenStore.get()).toBe('old');

    replies['/auth/me'] = () => ({ body: envelope(USER) });
    act(() => auth.current.retryRestore());
    expect(auth.current).toMatchObject({ isLoading: true, restoreError: null });
    await waitUntil(() => !auth.current.isLoading);
    expect(auth.current.isAuthenticated).toBe(true);
  });

  it('đăng nhập không cần 2FA → mở phiên ngay; sai mật khẩu thì ném lỗi và vẫn chưa đăng nhập', async () => {
    replies['/auth/me'] = () => failure(401, 'Hết hạn');
    const auth = await mount();
    replies['/auth/login'] = () => failure(401, 'Sai email hoặc mật khẩu');
    await expect(run(() => auth.current.login(CREDENTIALS))).rejects.toMatchObject({ message: 'Sai email hoặc mật khẩu' });
    expect(auth.current.isAuthenticated).toBe(false);

    replies['/auth/login'] = () => ({ body: envelope({ accessToken: 'fresh', user: USER }) });
    expect(await act(() => auth.current.login(CREDENTIALS))).toBeNull();
    expect([auth.current.isAuthenticated, tokenStore.get()]).toEqual([true, 'fresh']);
  });

  it('tài khoản bật 2FA → bước 1 chưa mở phiên, xong bước 2 mới đăng nhập', async () => {
    replies['/auth/me'] = () => failure(401, 'Hết hạn');
    const auth = await mount();
    replies['/auth/login'] = () => ({ body: envelope({ mfaRequired: true, mfaToken: 'mfa' }) });
    expect(await act(() => auth.current.login(CREDENTIALS))).toEqual({ mfaToken: 'mfa' });
    expect([auth.current.isAuthenticated, tokenStore.get()]).toEqual([false, null]);

    replies['/auth/login/2fa'] = ({ body }) => {
      expect(body).toEqual({ mfaToken: 'mfa', code: '123456' });
      return { body: envelope({ accessToken: 'fresh', user: USER }) };
    };
    await act(() => auth.current.completeTwoFactor('mfa', { code: '123456' }));
    expect([auth.current.isAuthenticated, tokenStore.get()]).toEqual([true, 'fresh']);
  });

  it('đăng xuất → xóa user và mọi cache; bấm hai lần chỉ gửi một request', async () => {
    const auth = await mount();
    client.setQueryData(['users'], ['dữ liệu quản trị']);
    await client.fetchQuery({ queryKey: ['museum-tour', 'rooms'], meta: { public: true }, queryFn: () => ['phòng'] });
    await act(async () => { await Promise.all([auth.current.logout(), auth.current.logout()]); });
    expect(auth.current).toMatchObject({ user: null, isLoading: false });
    expect(tokenStore.get()).toBeNull();
    expect(client.getQueryCache().getAll()).toEqual([]);
    expect(sent('/auth/logout')).toBe(1);
  });

  it('đăng xuất khi mất mạng vẫn kết thúc phiên ở máy này và cho đăng xuất lại', async () => {
    const auth = await mount();
    replies['/auth/logout'] = () => failure(503, 'Bận');
    await expect(run(() => auth.current.logout())).rejects.toMatchObject({ status: 503 });
    expect(auth.current).toMatchObject({ isAuthenticated: false, isLoading: false });
    await expect(run(() => auth.current.logout())).rejects.toMatchObject({ status: 503 });
    expect(sent('/auth/logout')).toBe(2);
  });

  it('đăng xuất mọi thiết bị gửi kèm token còn hiệu lực, lỗi vẫn kết thúc phiên cục bộ', async () => {
    const auth = await mount();
    let authorization: unknown;
    replies['/auth/logout-all'] = ({ config }) => {
      authorization = config.headers.Authorization;
      return failure(500, 'Lỗi');
    };
    await expect(run(() => auth.current.logoutAll())).rejects.toMatchObject({ status: 500 });
    expect(authorization).toBe('Bearer old');
    expect([auth.current.isAuthenticated, tokenStore.get()]).toEqual([false, null]);
  });

  it('phiên bị kết thúc từ http-client → giao diện về trạng thái chưa đăng nhập', async () => {
    const auth = await mount();
    act(() => tokenStore.clear());
    expect(auth.current.user).toBeNull();
  });

  it('đổi tên hiển thị cập nhật ngay; lỗi thì giữ tên cũ', async () => {
    const auth = await mount();
    replies['/auth/me'] = ({ method }) => (method === 'PATCH' ? { body: envelope({ ...USER, displayName: 'B' }) } : failure(500, 'x'));
    await act(() => auth.current.updateProfile({ displayName: 'B' }));
    expect(auth.current.user?.displayName).toBe('B');
    replies['/auth/me'] = () => failure(400, 'Tên quá dài');
    await expect(run(() => auth.current.updateProfile({ displayName: 'C' }))).rejects.toMatchObject({ status: 400 });
    expect(auth.current.user?.displayName).toBe('B');
  });

  it('khách chưa đăng nhập: bootstrap thất bại không xóa dữ liệu công khai đang có', async () => {
    tokenStore.clear();
    await client.fetchQuery({ queryKey: ['museum-tour', 'rooms'], meta: { public: true }, queryFn: () => ['phòng'], staleTime: Infinity });
    replies['/auth/me'] = () => failure(401, 'Chưa đăng nhập');
    await mount();
    expect(client.getQueryData(['museum-tour', 'rooms'])).toEqual(['phòng']);
  });
});
