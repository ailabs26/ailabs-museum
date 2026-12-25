import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { TransactionManager } from '../../../common/database/transaction.manager';
import type { PasswordService } from '../../../common/security/password.service';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { User, UserStatus } from '../../users/entities/user.entity';
import type { UsersRepository } from '../../users/repositories/users.repository';
import { LoginFailedException } from '../exceptions/login-failed.exception';
import type { RefreshSessionsRepository } from '../repositories/refresh-sessions.repository';
import { AuthRateLimiter } from '../services/auth-rate-limiter.service';
import { AuthService } from '../services/auth.service';
import { passwordFingerprint, type SessionClient, type TokenService } from '../services/token.service';
import type { TwoFactorService } from '../services/two-factor.service';

const ACTOR: AuthUser = {
  id: 'u1',
  email: 'nguyenvan@aura.local',
  displayName: 'Nguyễn Thắng',
  roles: ['editor'],
  permissions: ['room:read'],
  sessionId: 'fam-cur',
};

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: ACTOR.id,
    email: ACTOR.email,
    displayName: ACTOR.displayName,
    passwordHash: 'hash(Old-Secret-99)',
    status: UserStatus.ACTIVE,
    totpEnabledAt: new Date('2026-01-01T00:00:00Z'),
    userRoles: [{ role: { code: 'editor', rolePermissions: [{ permission: { code: 'room:read' } }] } }],
    ...overrides,
  } as unknown as User;
}

function harness(options: {
  user?: User | null;
  freshUser?: User | null;
  claims?: { userId: string; pwd: string } | null;
  verifyCode?: (code?: string, recoveryCode?: string) => boolean;
  failRevoke?: boolean;
} = {}) {
  let storedUser = options.user === undefined ? makeUser() : options.user;
  const issuedClients: SessionClient[] = [];
  let txCalled = false;

  const users = {
    findByEmailWithAccess: async () => storedUser,
    findByIdWithAccess: async (_id: string, manager?: EntityManager) => {
      if (manager) return options.freshUser === undefined ? storedUser : options.freshUser;
      return storedUser;
    },
    update: async (_id: string, patch: Partial<User>) => {
      if (storedUser) storedUser = { ...storedUser, ...patch } as User;
    },
  } as unknown as UsersRepository;

  const passwords = {
    compare: async (plain: string, hash?: string) => hash === `hash(${plain})`,
    hash: async (plain: string) => `hash(${plain})`,
  } as unknown as PasswordService;

  const tokens = {
    verifyMfaChallenge: async () =>
      options.claims === undefined
        ? { userId: ACTOR.id, pwd: passwordFingerprint('hash(Old-Secret-99)') }
        : options.claims,
    issueRefresh: async (_userId: string, _family: unknown, _manager: EntityManager, client: SessionClient) => {
      issuedClients.push(client);
      return { raw: 'rt-2fa', session: { familyId: 'fam-2fa' } };
    },
    signAccess: async () => 'acc-2fa',
    revokeByRaw: async (raw: string) => (raw === 'valid-rt' ? ACTOR.id : null),
  } as unknown as TokenService;

  const sessions = {
    lockUser: async () => undefined,
    revokeAllForUser: async () => {
      if (options.failRevoke) throw new Error('revoke failed');
    },
  } as unknown as RefreshSessionsRepository;

  const tx = {
    run: async <T>(work: (m: EntityManager) => Promise<T>) => {
      txCalled = true;
      const snapshot = storedUser ? { ...storedUser } : null;
      try {
        return await work({} as EntityManager);
      } catch (err) {
        storedUser = snapshot as User | null;
        throw err;
      }
    },
  } as TransactionManager;

  const twoFactor = {
    verifyLoginCode: async (_id: string, input: { code?: string; recoveryCode?: string }) =>
      options.verifyCode ? options.verifyCode(input.code, input.recoveryCode) : input.code === '246810',
  } as unknown as TwoFactorService;

  const limiter = new AuthRateLimiter();
  const service = new AuthService(users, passwords, tokens, tx, sessions, twoFactor, limiter);
  return {
    service,
    limiter,
    issuedClients,
    getStoredUser: () => storedUser,
    wasTxCalled: () => txCalled,
  };
}

describe('AuthService — quy tắc nghiệp vụ bổ sung', () => {
  it('loginTwoFactor: user bị xóa giữa bước 1 và bước 2 → mfa_expired', async () => {
    const { service } = harness({ user: null });
    await assert.rejects(
      service.loginTwoFactor({ mfaToken: 't', code: '246810' }),
      (err: unknown) => err instanceof LoginFailedException && err.reason === 'mfa_expired',
    );
  });

  it('loginTwoFactor: thành công đặt lại bộ đếm sai 2FA và truyền thông tin thiết bị client vào issueSession', async () => {
    const { service, issuedClients } = harness();
    for (let i = 0; i < 4; i++) {
      await assert.rejects(service.loginTwoFactor({ mfaToken: 't', code: '000000' }), LoginFailedException);
    }
    const client = { userAgent: 'Edge/130', ip: '192.0.2.5' };
    const result = await service.loginTwoFactor({ mfaToken: 't', code: '246810' }, client);
    assert.equal(result.refreshToken, 'rt-2fa');
    assert.deepEqual(issuedClients, [client]);

    // Bộ đếm đã được đặt lại nên 4 lần sai tiếp theo vẫn chưa bị 429 (chỉ là invalid_2fa).
    for (let i = 0; i < 4; i++) {
      await assert.rejects(
        service.loginTwoFactor({ mfaToken: 't', code: '000000' }),
        (err: unknown) => err instanceof LoginFailedException && err.reason === 'invalid_2fa',
      );
    }
  });

  it('loginTwoFactor: mật khẩu hoặc trạng thái đổi trong lúc cấp phiên → credentials_changed, không cấp phiên', async () => {
    const { service, issuedClients } = harness({
      freshUser: makeUser({ status: UserStatus.DISABLED }),
    });
    await assert.rejects(
      service.loginTwoFactor({ mfaToken: 't', code: '246810' }),
      (err: unknown) => err instanceof LoginFailedException && err.reason === 'credentials_changed',
    );
    assert.deepEqual(issuedClients, []);
  });

  it('changePassword: mật khẩu mới chứa tên/email cá nhân vi phạm chính sách → 400 password_personal, không mở transaction', async () => {
    const { service, wasTxCalled } = harness();
    await assert.rejects(
      service.changePassword(ACTOR, {
        currentPassword: 'Old-Secret-99',
        newPassword: 'Thang-Strong-2026', // gitleaks:allow
      }),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        const body = err.getResponse() as { errors?: Array<{ code: string; field: string }> };
        assert.equal(body.errors?.[0]?.code, 'password_personal');
        assert.equal(body.errors?.[0]?.field, 'newPassword');
        return true;
      },
    );
    assert.equal(wasTxCalled(), false);
  });

  it('changePassword: user bị khóa trong lúc so bcrypt → 409 ConflictException, giữ nguyên hash cũ', async () => {
    const { service, getStoredUser } = harness({
      freshUser: makeUser({ status: UserStatus.DISABLED }),
    });
    await assert.rejects(
      service.changePassword(ACTOR, {
        currentPassword: 'Old-Secret-99',
        newPassword: 'Valid-Brand-New-2026',
      }),
      ConflictException,
    );
    assert.equal(getStoredUser()?.passwordHash, 'hash(Old-Secret-99)');
  });

  it('changePassword: lỗi khi thu hồi phiên giữa transaction → rollback mật khẩu về hash cũ', async () => {
    const { service, getStoredUser } = harness({ failRevoke: true });
    await assert.rejects(
      service.changePassword(ACTOR, {
        currentPassword: 'Old-Secret-99',
        newPassword: 'Valid-Brand-New-2026',
      }),
      /revoke failed/,
    );
    assert.equal(getStoredUser()?.passwordHash, 'hash(Old-Secret-99)');
  });

  it('me trả cờ twoFactorEnabled khớp totpEnabledAt; logout trả userId của phiên hoặc null khi thiếu cookie', async () => {
    const on = harness({ user: makeUser({ totpEnabledAt: new Date() }) }).service;
    const off = harness({ user: makeUser({ totpEnabledAt: null }) }).service;
    assert.equal((await on.me(ACTOR.id)).twoFactorEnabled, true);
    assert.equal((await off.me(ACTOR.id)).twoFactorEnabled, false);

    assert.equal(await on.logout(undefined), null);
    assert.equal(await on.logout('valid-rt'), ACTOR.id);
    assert.equal(await on.logout('unknown-rt'), null);
  });
});
