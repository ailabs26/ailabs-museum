import { afterEach, describe, expect, it } from 'vitest';
import { twoFactorService } from './twoFactor.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

let stub: ReturnType<typeof stubHttp> | undefined;

describe('twoFactorService.disable', () => {
  afterEach(() => stub?.restore());

  it('gửi mật khẩu cùng mã 6 số hoặc mã khôi phục ở cấp ngoài của body', async () => {
    stub = stubHttp(() => ({ body: envelope(null) }));
    await twoFactorService.disable('p', { code: '123456' });
    await twoFactorService.disable('p', { recoveryCode: 'abcd' });
    expect(stub.seen.map((request) => [request.url, request.body])).toEqual([
      ['/auth/2fa/disable', { password: 'p', code: '123456' }], ['/auth/2fa/disable', { password: 'p', recoveryCode: 'abcd' }],
    ]);
  });

  it('sai mã → lỗi tới được form, không coi là đã tắt', async () => {
    stub = stubHttp(() => failure(400, 'Mã xác thực không đúng'));
    await expect(twoFactorService.disable('p', { code: '0' })).rejects.toMatchObject({ status: 400, message: 'Mã xác thực không đúng' });
  });
});
