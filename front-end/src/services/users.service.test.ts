import { afterEach, describe, expect, it } from 'vitest';
import { usersService } from './users.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

const NOW = '2026-12-23T00:00:00.000Z';
const USER = { id: 'a1111111-1111-4111-8111-111111111111', email: 'a@example.test', displayName: 'A', status: 'active', roles: [], createdAt: NOW, updatedAt: NOW };
let stub: ReturnType<typeof stubHttp> | undefined;

describe('usersService', () => {
  afterEach(() => stub?.restore());

  it('thùng rác gửi deleted=true, giữ deletedAt và trạng thái 2FA', async () => {
    const row = { ...USER, deletedAt: NOW, twoFactorEnabled: true };
    stub = stubHttp(() => ({ body: envelope([row], { page: 1, pageSize: 20, total: 1 }) }));
    expect(await usersService.list({ deleted: true })).toEqual({ items: [row], page: 1, pageSize: 20, total: 1 });
    expect(stub.seen[0].params).toEqual({ deleted: true });
  });

  it.each([['thiếu meta', undefined], ['tổng âm', { page: 1, pageSize: 20, total: -1 }], ['trang 0', { page: 0, pageSize: 20, total: 1 }]])(
    'danh sách %s → 502 thay vì phân trang sai', async (_name, meta) => {
      stub = stubHttp(() => ({ body: envelope([USER], meta) }));
      await expect(usersService.list({})).rejects.toMatchObject({ status: 502 });
    });

  it('email trùng khi tạo → lỗi gắn đúng ô email của form', async () => {
    stub = stubHttp(() => failure(409, 'Email đã được sử dụng', [{ field: 'email', code: 'conflict', message: 'Đã tồn tại' }]));
    await expect(usersService.create({ email: 'a@example.test', password: 'p', displayName: 'A' }))
      .rejects.toMatchObject({ status: 409, fieldErrors: { email: 'Đã tồn tại' } });
  });

  it('gỡ hết vai trò gửi mảng rỗng, không bỏ trường roleIds', async () => {
    stub = stubHttp(() => ({ body: envelope(USER) }));
    await usersService.setRoles(USER.id, []);
    expect(stub.seen[0].body).toEqual({ roleIds: [] });
  });
});
