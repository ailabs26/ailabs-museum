import { afterEach, describe, expect, it } from 'vitest';
import { rolesService } from './roles.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

const ROLE = { id: 'a1111111-1111-4111-8111-111111111111', code: 'editor', name: 'Biên tập', permissions: ['room:read'] };
let stub: ReturnType<typeof stubHttp> | undefined;

describe('rolesService', () => {
  afterEach(() => stub?.restore());

  it('thùng rác giữ deletedAt để hiện ngày xóa, bỏ trường lạ', async () => {
    const deletedAt = '2026-12-01T00:00:00.000Z';
    stub = stubHttp(() => ({ body: envelope([{ ...ROLE, deletedAt, internal: 1 }]) }));
    expect(await rolesService.list(true)).toEqual([{ ...ROLE, deletedAt }]);
  });

  it.each([
    ['permissions là null', { ...ROLE, permissions: null }], ['mã rỗng', { ...ROLE, code: '' }], ['id không phải UUID', { ...ROLE, id: '1' }],
  ])('vai trò có %s → 502 thay vì hiện sai quyền', async (_name, role) => {
    stub = stubHttp(() => ({ body: envelope([role]) }));
    await expect(rolesService.list()).rejects.toMatchObject({ status: 502 });
  });

  it('lưu ma trận gửi toàn bộ thay đổi trong một request; bị từ chối thì giữ lý do', async () => {
    const updates = [{ roleId: ROLE.id, permissions: [] }, { roleId: 'r2', permissions: ['user:read'] }];
    stub = stubHttp(() => failure(403, 'Không được tự gỡ quyền của mình'));
    await expect(rolesService.setPermissionMatrix(updates)).rejects.toMatchObject({ status: 403, message: 'Không được tự gỡ quyền của mình' });
    expect(stub.seen).toHaveLength(1);
    expect(stub.seen[0]).toMatchObject({ method: 'PUT', url: '/roles/permission-matrix', body: { updates } });
  });
});
