import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { Role } from '../entities/role.entity';
import { PermissionsRepository } from '../repositories/permissions.repository';
import { RolesRepository } from '../repositories/roles.repository';
import { RolesService } from '../services/roles.service';

interface RoleRecord extends Role {
  permissions: string[];
}

function makeRole(id: string, code: string, name: string, overrides: Partial<RoleRecord> = {}): RoleRecord {
  return {
    id,
    code,
    name,
    isDeleted: false,
    deletedAt: null,
    permissions: ['room:read'],
    ...overrides,
  } as unknown as RoleRecord;
}

function createHarness(
  initial: RoleRecord[],
  options: { restoreConflictError?: Error; failSecondMatrixRole?: boolean } = {},
) {
  let rows = new Map(initial.map((r) => [r.id, { ...r, permissions: [...r.permissions] } as RoleRecord]));
  const events: string[] = [];

  const withPerms = (role?: RoleRecord) =>
    role
      ? ({ ...role, rolePermissions: role.permissions.map((code) => ({ permission: { code } })) } as unknown as Role)
      : null;

  const rolesRepo = {
    listWithPermissions: async (deleted = false) =>
      [...rows.values()].filter((r) => Boolean(r.isDeleted) === deleted).map((r) => withPerms(r)!),
    findWithPermissions: async (id: string) => {
      const r = rows.get(id);
      return r && !r.isDeleted ? withPerms(r) : null;
    },
    findById: async (id: string) => {
      const r = rows.get(id);
      return r && !r.isDeleted ? r : null;
    },
    findManyByIds: async (ids: string[]) =>
      ids.map((id) => rows.get(id)).filter((r): r is RoleRecord => Boolean(r && !r.isDeleted)),
    lockDeletedByIds: async (ids: string[]) => {
      events.push(`lockDeleted:${ids.join(',')}`);
      return ids.map((id) => rows.get(id)).filter((r): r is RoleRecord => Boolean(r && r.isDeleted));
    },
    findActiveByCodes: async (codes: string[]) => {
      const set = new Set(codes);
      return [...rows.values()].filter((r) => !r.isDeleted && set.has(r.code));
    },
    markRestored: async (ids: string[]) => {
      if (options.restoreConflictError) throw options.restoreConflictError;
      events.push(`markRestored:${ids.join(',')}`);
      for (const id of ids) Object.assign(rows.get(id)!, { isDeleted: false, deletedAt: null });
    },
    isActiveCodeConflict: (err: unknown) => err === options.restoreConflictError && (err as { code?: string }).code === '23505',
  } as unknown as RolesRepository;

  let matrixWrites = 0;
  const permissionsRepo = {
    lockMatrix: async () => { events.push('lockMatrix'); },
    findMissingCodes: async (codes: string[]) => codes.filter((c) => !['room:read', 'exhibit:read'].includes(c)),
    setForRole: async (roleId: string, codes: string[]) => {
      matrixWrites++;
      if (options.failSecondMatrixRole && matrixWrites === 2) throw new Error('matrix write failed');
      rows.get(roleId)!.permissions = [...codes];
    },
  } as unknown as PermissionsRepository;

  const tx = {
    run: async <T>(work: (m: EntityManager) => Promise<T>) => {
      const snap = new Map([...rows].map(([id, r]) => [id, { ...r, permissions: [...r.permissions] } as RoleRecord]));
      try {
        return await work({} as EntityManager);
      } catch (err) {
        rows = snap;
        throw err;
      }
    },
  } as TransactionManager;

  return { service: new RolesService(rolesRepo, permissionsRepo, tx), getRows: () => rows, events };
}

describe('RolesService — khôi phục thùng rác, danh sách đã xóa và rollback ma trận quyền', () => {
  it('list(true) trả về vai trò đã xóa kèm deletedAt; list() không có deletedAt', async () => {
    const deletedAt = new Date('2026-02-10T00:00:00Z');
    const { service } = createHarness([
      makeRole('r1', 'editor', 'Editor'),
      makeRole('r2', 'guide', 'Guide', { isDeleted: true, deletedAt }),
    ]);

    const active = await service.list();
    assert.equal(active.length, 1);
    assert.equal('deletedAt' in active[0], false);

    const trash = await service.list(true);
    assert.equal(trash.length, 1);
    assert.equal(trash[0].code, 'guide');
    assert.deepEqual((trash[0] as { deletedAt: Date | null }).deletedAt, deletedAt);
  });

  it('restoreMany: khôi phục thành công nhiều vai trò hợp lệ trong một transaction', async () => {
    const { service, getRows, events } = createHarness([
      makeRole('r1', 'guide', 'Guide', { isDeleted: true, deletedAt: new Date() }),
      makeRole('r2', 'curator', 'Curator', { isDeleted: true, deletedAt: new Date() }),
    ]);

    assert.deepEqual(await service.restoreMany(['r1', 'r2']), { ids: ['r1', 'r2'] });
    assert.equal(getRows().get('r1')!.isDeleted, false);
    assert.equal(getRows().get('r2')!.isDeleted, false);
    assert.deepEqual(events, ['lockDeleted:r1,r2', 'markRestored:r1,r2']);
  });

  it('restoreMany: chặn khi thiếu ID trong thùng rác, trùng mã với vai trò đang hoạt động, hoặc 2 vai trò cùng mã trong lô', async () => {
    const { service, getRows, events } = createHarness([
      makeRole('r-active', 'editor', 'Biên tập viên'),
      makeRole('r-dup-active', 'editor', 'Biên tập cũ', { isDeleted: true, deletedAt: new Date() }),
      makeRole('r-batch-1', 'guide', 'Hướng dẫn 1', { isDeleted: true, deletedAt: new Date() }),
      makeRole('r-batch-2', 'guide', 'Hướng dẫn 2', { isDeleted: true, deletedAt: new Date() }),
      makeRole('r-ok', 'analyst', 'Phân tích', { isDeleted: true, deletedAt: new Date() }),
    ]);

    await assert.rejects(
      service.restoreMany(['r-ok', 'r-dup-active', 'r-batch-1', 'r-batch-2', 'ghost']),
      (err: unknown) => {
        assert.ok(err instanceof ConflictException);
        const body = err.getResponse() as { errors: Array<{ field: string; message: string }> };
        assert.deepEqual(body.errors.map((e) => e.field), ['r-dup-active', 'r-batch-2', 'ghost']);
        assert.match(body.errors[0].message, /đang được vai trò "Biên tập viên" sử dụng/);
        assert.match(body.errors[1].message, /trùng với một vai trò khác cũng đang được khôi phục/);
        assert.match(body.errors[2].message, /Không tìm thấy vai trò trong mục đã xóa/);
        return true;
      },
    );
    assert.equal(events.some((e) => e.startsWith('markRestored:')), false);
    assert.equal(getRows().get('r-ok')!.isDeleted, true, 'tất cả hoặc không: vai trò hợp lệ cũng không được khôi phục');
  });

  it('restoreMany: xung đột unique code đồng thời từ DB → 409 thân thiện; lỗi khác được giữ nguyên', async () => {
    const conflictErr = Object.assign(new Error('duplicate key'), { code: '23505' });
    const c = createHarness([makeRole('r1', 'guide', 'Guide', { isDeleted: true, deletedAt: new Date() })], {
      restoreConflictError: conflictErr,
    });
    await assert.rejects(c.service.restoreMany(['r1']), (err: unknown) =>
      err instanceof ConflictException && /vừa được vai trò khác sử dụng/.test(err.message));

    const otherErr = new Error('connection reset');
    const o = createHarness([makeRole('r1', 'guide', 'Guide', { isDeleted: true, deletedAt: new Date() })], {
      restoreConflictError: otherErr,
    });
    await assert.rejects(o.service.restoreMany(['r1']), (err: unknown) => err === otherErr);
  });

  it('getPermissions / setPermissions với vai trò không tồn tại → 404; lỗi giữa setPermissionMatrix → rollback cả vai trò trước', async () => {
    const { service, getRows } = createHarness(
      [
        makeRole('r1', 'editor', 'Editor', { permissions: ['room:read'] }),
        makeRole('r2', 'curator', 'Curator', { permissions: ['room:read'] }),
      ],
      { failSecondMatrixRole: true },
    );

    await assert.rejects(service.getPermissions('ghost'), NotFoundException);
    await assert.rejects(service.setPermissions('ghost', { permissions: ['room:read'] }), NotFoundException);

    await assert.rejects(
      service.setPermissionMatrix({
        updates: [
          { roleId: 'r1', permissions: ['exhibit:read'] },
          { roleId: 'r2', permissions: ['exhibit:read'] },
        ],
      }),
      /matrix write failed/,
    );
    assert.deepEqual(getRows().get('r1')!.permissions, ['room:read']);
  });
});
