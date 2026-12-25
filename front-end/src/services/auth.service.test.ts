import { afterEach, describe, expect, it } from 'vitest';
import { tokenStore } from '@/core/auth/token-store';
import { http } from '@/core/api/http-client';
import { authService } from './auth.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

const ID = 'a1111111-1111-4111-8111-111111111111';
const USER = { id: ID, email: 'a@example.test', displayName: 'A', roles: [], permissions: [] };
let stub: ReturnType<typeof stubHttp> | undefined;

describe('authService', () => {
  afterEach(() => {
    stub?.restore();
    tokenStore.clear();
  });

  it('bước 2 gửi đúng loại mã: mã 6 số hoặc mã khôi phục, không trộn hai loại', async () => {
    stub = stubHttp(() => ({ body: envelope({ accessToken: 't', user: USER }) }));
    await authService.loginTwoFactor('m', { code: '123456' });
    await authService.loginTwoFactor('m', { recoveryCode: 'abcd-efgh' });
    expect(stub.seen.map((request) => [request.url, request.body])).toEqual([
      ['/auth/login/2fa', { mfaToken: 'm', code: '123456' }], ['/auth/login/2fa', { mfaToken: 'm', recoveryCode: 'abcd-efgh' }],
    ]);
  });

  it('bước 2 mà máy chủ lại đòi 2FA → 502, không coi là đăng nhập xong', async () => {
    stub = stubHttp(() => ({ body: envelope({ mfaRequired: true, mfaToken: 'm2' }) }));
    await expect(authService.loginTwoFactor('m', { code: '1' })).rejects.toMatchObject({ status: 502 });
  });

  it('phản hồi sai hợp đồng ở hồ sơ, danh sách phiên, thu hồi → 502', async () => {
    stub = stubHttp(() => ({ body: envelope({ id: 'khong-phai-uuid' }) }));
    for (const call of [
      () => authService.me(), () => authService.updateProfile({ displayName: 'B' }), () => authService.sessions(), () => authService.revokeSession('x'),
      () => authService.revokeOtherSessions(), () => authService.logoutAll(), () => authService.changePassword({ currentPassword: 'a', newPassword: 'b' }),
    ]) await expect(call()).rejects.toMatchObject({ status: 502 });
  });

  it('đổi mật khẩu sai mật khẩu hiện tại → giữ nguyên thông điệp và lỗi theo ô của máy chủ', async () => {
    stub = stubHttp(() => failure(400, 'Mật khẩu hiện tại không đúng', [{ field: 'currentPassword', code: 'invalid', message: 'Không đúng' }]));
    await expect(authService.changePassword({ currentPassword: 'a', newPassword: 'b' }))
      .rejects.toMatchObject({ status: 400, message: 'Mật khẩu hiện tại không đúng', fieldErrors: { currentPassword: 'Không đúng' } });
  });

  it('refresh đang chạy bị lỗi thì đăng xuất vẫn gửi, và chỉ gửi sau khi refresh kết thúc', async () => {
    tokenStore.set('old');
    let failRefresh!: () => void;
    let refreshStarted!: () => void;
    const started = new Promise<void>((resolve) => { refreshStarted = resolve; });
    stub = stubHttp(({ url }) => {
      if (url === '/users') return failure(401, 'Hết hạn');
      if (url === '/auth/logout') return { body: envelope(null) };
      refreshStarted();
      return new Promise((resolve) => { failRefresh = () => resolve(failure(503, 'Bận')); });
    });
    const pending = http.get('/users').catch(() => undefined);
    await started;
    const logout = authService.logout();
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    expect(stub.seen.some((request) => request.url === '/auth/logout')).toBe(false);
    failRefresh();
    await expect(logout).resolves.toBeUndefined();
    expect(stub.seen.at(-1)?.url).toBe('/auth/logout');
    await pending;
  });
});
