import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { PasswordService } from '../../../common/security/password.service';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { RefreshSessionsRepository } from '../../auth/repositories/refresh-sessions.repository';
import { User, UserStatus } from '../entities/user.entity';
import { UserRolesRepository } from '../repositories/user-roles.repository';
import { UsersRepository } from '../repositories/users.repository';
import { UsersService } from '../services/users.service';

const ADMIN_ROLE = { id: 'r-admin', code: 'admin' };
const EDITOR_ROLE = { id: 'r-editor', code: 'editor' };
const ROLES = new Map([ADMIN_ROLE, EDITOR_ROLE].map((r) => [r.id, r]));

const ACTOR: AuthUser = {
  id: 'actor-1',
  email: 'admin@aura.local',
  displayName: 'Admin',
  roles: ['admin'],
  permissions: [PERMISSIONS.USER_CREATE, PERMISSIONS.USER_UPDATE, PERMISSIONS.ROLE_ASSIGN],
};

function makeUser(id: string, roleIds: string[], overrides: Partial<User> = {}): User {
  return {
    id,
    email: `${id}@aura.local`,
    displayName: `Người dùng ${id}`,
    passwordHash: 'hashed(Initial-99)',
    status: UserStatus.ACTIVE,
    isDeleted: false,
    deletedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    userRoles: roleIds.map((roleId) => ({ roleId, role: ROLES.get(roleId) })),
    ...overrides,
  } as unknown as User;
}

function createHarness(initial: User[] = [], options: { activeAdmins?: number; failRevoke?: boolean; failAssign?: boolean } = {}) {
  let users = new Map(initial.map((u) => [u.id, { ...u } as User]));
  const events: string[] = [];

  const setRoles = (userId: string, roleIds: string[]) => {
    users.get(userId)!.userRoles = roleIds.map((roleId) => ({ roleId, role: ROLES.get(roleId) })) as never;
  };

  const usersRepo = {
    listPaginated: async (query: { deleted?: boolean }) => {
      const items = [...users.values()].filter((u) => Boolean(u.isDeleted) === Boolean(query.deleted));
      return { items, total: items.length, page: 1, pageSize: 20 };
    },
    findDetail: async (id: string) => {
      const u = users.get(id);
      return u && !u.isDeleted ? u : null;
    },
    existsByEmail: async (email: string) => [...users.values()].some((u) => u.email === email),
    lockManagement: async () => { events.push('lock'); },
    create: (data: Partial<User>) => ({ ...data }) as User,
    saveNew: async (user: User) => {
      const saved = { ...user, id: 'u-new', status: UserStatus.ACTIVE, isDeleted: false, deletedAt: null, userRoles: [] } as unknown as User;
      users.set(saved.id, saved);
      events.push('saveNew');
      return saved;
    },
    update: async (id: string, patch: Partial<User>) => {
      events.push(`update:${id}`);
      Object.assign(users.get(id)!, patch);
    },
    countActiveAdmins: async () => options.activeAdmins ?? 1,
    lockDeletedByIds: async (ids: string[]) =>
      ids.map((id) => users.get(id)).filter((u): u is User => Boolean(u && u.isDeleted)),
    markRestored: async (ids: string[]) => {
      events.push(`markRestored:${ids.join(',')}`);
      for (const id of ids) Object.assign(users.get(id)!, { isDeleted: false, deletedAt: null });
      return ids.length;
    },
  } as unknown as UsersRepository;

  const userRolesRepo = {
    findMissingRoleIds: async (ids: string[]) => ids.filter((id) => !ROLES.has(id)),
    findCodes: async (ids: string[]) => ids.map((id) => ROLES.get(id)!.code),
    assignMany: async (userId: string, ids: string[]) => {
      if (options.failAssign) throw new Error('assign failed');
      const cur = (users.get(userId)!.userRoles ?? []).map((r) => r.roleId);
      setRoles(userId, [...new Set([...cur, ...ids])]);
    },
    replace: async (userId: string, ids: string[]) => { setRoles(userId, ids); },
    remove: async (userId: string, roleId: string) => {
      const cur = (users.get(userId)!.userRoles ?? []).map((r) => r.roleId);
      setRoles(userId, cur.filter((r) => r !== roleId));
    },
    removeDeletedRoleLinks: async (ids: string[]) => { events.push(`cleanupLinks:${ids.join(',')}`); },
  } as unknown as UserRolesRepository;

  const sessionsRepo = {
    revokeAllForUser: async (userId: string) => {
      if (options.failRevoke) throw new Error('revoke failed');
      events.push(`revoke:${userId}`);
    },
  } as unknown as RefreshSessionsRepository;

  const passwords = { hash: async (plain: string) => `hashed(${plain})` } as unknown as PasswordService;
  const tx = {
    run: async <T>(work: (m: EntityManager) => Promise<T>) => {
      const snap = new Map(
        [...users].map(([id, u]) => [id, { ...u, userRoles: [...(u.userRoles ?? [])] } as User]),
      );
      try {
        return await work({} as EntityManager);
      } catch (err) {
        users = snap;
        throw err;
      }
    },
  } as TransactionManager;

  return {
    service: new UsersService(usersRepo, userRolesRepo, passwords, tx, sessionsRepo),
    getUsers: () => users,
    events,
  };
}

describe('UsersService — quy tắc nghiệp vụ bổ sung', () => {
  it('list kèm deletedAt khi xem thùng rác (deleted=true) và bỏ deletedAt ở danh sách thường', async () => {
    const deletedAt = new Date('2026-02-01T00:00:00Z');
    const { service } = createHarness([
      makeUser('active-1', ['r-editor']),
      makeUser('trashed-1', ['r-editor'], { isDeleted: true, deletedAt }),
    ]);

    const active = await service.list({ page: 1, pageSize: 20 } as never);
    assert.equal(active.items.length, 1);
    assert.equal('deletedAt' in active.items[0], false);

    const trash = await service.list({ page: 1, pageSize: 20, deleted: true } as never);
    assert.equal(trash.items.length, 1);
    assert.deepEqual((trash.items[0] as { deletedAt: Date | null }).deletedAt, deletedAt);
  });

  it('update: từ chối mật khẩu chứa email hoặc tên hiển thị mới khi đổi cùng lúc → 400, không ghi DB hay thu hồi phiên', async () => {
    const { service, events, getUsers } = createHarness([
      makeUser('minhchau', ['r-editor'], { email: 'minhchau@aura.local', displayName: 'Trần An' }),
    ]);

    await assert.rejects(
      service.update('minhchau', { password: 'MinhChau-New-2026' }, ACTOR),
      (err: unknown) => err instanceof BadRequestException && JSON.stringify(err.getResponse()).includes('password_personal'),
    );

    await assert.rejects(
      service.update('minhchau', { displayName: 'Lê Hoàng', password: 'Hoang-Strong-2026' }, ACTOR),
      (err: unknown) => err instanceof BadRequestException && JSON.stringify(err.getResponse()).includes('password_personal'),
    );

    assert.equal(events.some((e) => e.startsWith('update:') || e.startsWith('revoke:')), false);
    assert.equal(getUsers().get('minhchau')!.displayName, 'Trần An');
  });

  it('update: 404 khi user không tồn tại; 422 khi roleId không tồn tại (không ghi patch)', async () => {
    const { service, events } = createHarness([makeUser('u1', ['r-editor'])]);
    await assert.rejects(service.update('ghost', { displayName: 'X' }, ACTOR), NotFoundException);
    await assert.rejects(
      service.update('u1', { displayName: 'X', roleIds: ['missing-role'] }, ACTOR),
      UnprocessableEntityException,
    );
    assert.equal(events.some((e) => e.startsWith('update:')), false);
  });

  it('update: cho phép khóa Admin khi còn từ 2 Admin hoạt động và thu hồi phiên; lỗi thu hồi phiên thì rollback toàn bộ', async () => {
    const ok = createHarness([makeUser('a1', ['r-admin'])], { activeAdmins: 2 });
    await ok.service.update('a1', { status: UserStatus.DISABLED }, ACTOR);
    assert.equal(ok.getUsers().get('a1')!.status, UserStatus.DISABLED);
    assert.ok(ok.events.includes('revoke:a1'));

    const fail = createHarness([makeUser('a1', ['r-admin'])], { activeAdmins: 2, failRevoke: true });
    await assert.rejects(fail.service.update('a1', { status: UserStatus.DISABLED }, ACTOR), /revoke failed/);
    assert.equal(fail.getUsers().get('a1')!.status, UserStatus.ACTIVE);
  });

  it('create: lỗi gán vai trò giữa transaction → rollback việc lưu user mới', async () => {
    const { service, getUsers } = createHarness([], { failAssign: true });
    await assert.rejects(
      service.create({ email: 'new@aura.local', password: 'Strong-Password-2026', displayName: 'New', roleIds: ['r-editor'] }, ACTOR),
      /assign failed/,
    );
    assert.equal(getUsers().has('u-new'), false);
  });

  it('restoreMany: tất cả hoặc không khi có ID không nằm trong thùng rác → 409 liệt kê đúng ID, không khôi phục mục nào', async () => {
    const deletedAt = new Date('2026-02-01T00:00:00Z');
    const { service, events, getUsers } = createHarness([
      makeUser('u-del', ['r-editor'], { isDeleted: true, deletedAt }),
      makeUser('u-live', ['r-editor']),
    ]);

    await assert.rejects(
      service.restoreMany(['u-del', 'u-live', 'ghost']),
      (err: unknown) => {
        assert.ok(err instanceof ConflictException);
        const body = err.getResponse() as { errors: Array<{ field: string; message: string }> };
        assert.deepEqual(body.errors.map((e) => e.field), ['u-live', 'ghost']);
        return true;
      },
    );
    assert.equal(events.some((e) => e.startsWith('markRestored:') || e.startsWith('cleanupLinks:')), false);
    assert.equal(getUsers().get('u-del')!.isDeleted, true);
  });

  it('setRoles / removeRole: 404 khi user không tồn tại, 422 khi role sai; gỡ vai trò phụ khỏi Admin cuối vẫn hợp lệ', async () => {
    const { service } = createHarness([makeUser('last-admin', ['r-admin', 'r-editor'])], { activeAdmins: 1 });
    await assert.rejects(service.setRoles('ghost', ['r-editor']), NotFoundException);
    await assert.rejects(service.setRoles('last-admin', ['ghost-role']), UnprocessableEntityException);
    await assert.rejects(service.removeRole('ghost', 'r-editor'), NotFoundException);

    const updated = await service.removeRole('last-admin', 'r-editor');
    assert.deepEqual(updated.roles, ['admin']);
  });
});
