import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { authenticator } from 'otplib';
import type { EntityManager } from 'typeorm';
import type { TransactionManager } from '../../../common/database/transaction.manager';
import type { PasswordService } from '../../../common/security/password.service';
import type { AuthUser } from '../../../common/types/auth-user.type';
import type { UsersRepository } from '../../users/repositories/users.repository';
import { WrongCurrentPasswordException } from '../exceptions/wrong-current-password.exception';
import type { RefreshSessionsRepository } from '../repositories/refresh-sessions.repository';
import type { TwoFactorRepository, TwoFactorState } from '../repositories/two-factor.repository';
import { TwoFactorService } from '../services/two-factor.service';

const KEY = 'test-totp-rules-key-0123456789abcdef'; // gitleaks:allow
const USER: AuthUser = { id: 'u1', email: 'lan@aura.local', displayName: 'Lan', roles: [], permissions: [], sessionId: 'fam-1' };
const T0 = Date.UTC(2026, 10, 3, 9, 0, 0);
const codeAt = (secret: string, ms: number) => authenticator.clone({ epoch: ms }).generate(secret);

function createHarness(options: { missingUser?: boolean; missingAccount?: boolean; failRevoke?: boolean } = {}) {
  let state: TwoFactorState = { enabledAt: null, secretEnc: null, pendingEnc: null, lastStep: null };
  let codes = new Map<string, boolean>();
  let countCalls = 0;
  const revoked: Array<{ userId: string; except?: string }> = [];

  const repo = {
    getState: async (id: string) => (options.missingUser || id !== USER.id ? null : { ...state }),
    setPending: async (_id: string, enc: string) => { state.pendingEnc = enc; },
    enable: async (_id: string, secretEnc: string, step: number, hashes: string[]) => {
      Object.assign(state, { secretEnc, pendingEnc: null, enabledAt: new Date(), lastStep: step });
      codes = new Map(hashes.map((h) => [h, false]));
    },
    disable: async () => {
      state = { enabledAt: null, secretEnc: null, pendingEnc: null, lastStep: null };
      codes = new Map();
    },
    claimStep: async (_id: string, step: number) => {
      if (!state.enabledAt || (state.lastStep !== null && state.lastStep >= step)) return false;
      state.lastStep = step;
      return true;
    },
    consumeRecoveryCode: async (_id: string, hash: string) => {
      if (codes.get(hash) !== false) return false;
      codes.set(hash, true);
      return true;
    },
    replaceRecoveryCodes: async (_id: string, hashes: string[]) => {
      codes = new Map(hashes.map((h) => [h, false]));
    },
    countRemainingRecoveryCodes: async () => {
      countCalls++;
      return [...codes.values()].filter((used) => !used).length;
    },
  } as unknown as TwoFactorRepository;

  const users = {
    findByIdWithAccess: async () => (options.missingAccount ? null : { id: USER.id, passwordHash: 'hash:right' }),
  } as unknown as UsersRepository;

  const sessions = {
    revokeAllForUser: async (userId: string, _manager: EntityManager, except?: string) => {
      if (options.failRevoke) throw new Error('session revoke failed');
      revoked.push({ userId, except });
    },
  } as unknown as RefreshSessionsRepository;

  const passwords = { compare: async (plain: string, hash?: string) => hash === `hash:${plain}` } as unknown as PasswordService;
  const tx = {
    run: async <T>(work: (m: EntityManager) => Promise<T>) => {
      const stateSnap = { ...state };
      const codesSnap = new Map(codes);
      try {
        return await work({} as EntityManager);
      } catch (err) {
        state = stateSnap;
        codes = codesSnap;
        throw err;
      }
    },
  } as TransactionManager;
  const config = { getOrThrow: () => KEY } as unknown as ConfigService;

  const service = new TwoFactorService(repo, users, sessions, passwords, tx, config);
  let now = T0;
  service.now = () => now;
  return {
    service,
    getState: () => state,
    getCodesCount: () => codes.size,
    getCountCalls: () => countCalls,
    revoked,
    setNow: (ms: number) => { now = ms; },
  };
}

describe('TwoFactorService — quy tắc biên, mã khôi phục và rollback', () => {
  let h: ReturnType<typeof createHarness>;
  beforeEach(() => { h = createHarness(); });

  it('status: tài khoản chưa bật 2FA hoặc không tồn tại trả enabled=false, 0 mã mà không truy vấn đếm mã', async () => {
    assert.deepEqual(await h.service.status(USER.id), { enabled: false, recoveryCodesRemaining: 0 });
    assert.deepEqual(await h.service.status('missing-id'), { enabled: false, recoveryCodesRemaining: 0 });
    assert.equal(h.getCountCalls(), 0);
  });

  it('setup / enable / disable / regenerateRecoveryCodes / adminReset với tài khoản không tồn tại → 404', async () => {
    const missing = createHarness({ missingUser: true }).service;
    await assert.rejects(missing.setup(USER), NotFoundException);
    await assert.rejects(missing.enable(USER, '123456'), NotFoundException);
    await assert.rejects(missing.disable(USER, 'right', { code: '123456' }), NotFoundException);
    await assert.rejects(missing.regenerateRecoveryCodes(USER, '123456'), NotFoundException);
    await assert.rejects(missing.adminReset(USER.id), NotFoundException);
  });

  it('setup gọi lại trước khi bật sẽ thay secret chờ cũ; enable chấp nhận mã có khoảng trắng và chặn khi đã bật', async () => {
    const first = await h.service.setup(USER);
    const second = await h.service.setup(USER);
    assert.notEqual(first.secret, second.secret);

    // Mã của secret cũ không còn bật được nữa.
    await assert.rejects(h.service.enable(USER, codeAt(first.secret, T0)), BadRequestException);
    const raw = codeAt(second.secret, T0);
    await h.service.enable(USER, `${raw.slice(0, 3)} ${raw.slice(3)}`);
    assert.ok(h.getState().enabledAt);

    await assert.rejects(h.service.enable(USER, codeAt(second.secret, T0 + 30_000)), ConflictException);
  });

  it('disable: chưa bật → 409; không còn account → WrongCurrentPassword; sai recoveryCode gắn đúng field recoveryCode; tắt được bằng recoveryCode hợp lệ', async () => {
    await assert.rejects(h.service.disable(USER, 'right', { code: '123456' }), ConflictException);

    const setup = await h.service.setup(USER);
    const { recoveryCodes } = await h.service.enable(USER, codeAt(setup.secret, T0));

    await assert.rejects(
      h.service.disable(USER, 'right', { recoveryCode: 'wrong-code0' }),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        const body = err.getResponse() as { errors?: Array<{ field: string }> };
        assert.equal(body.errors?.[0]?.field, 'recoveryCode');
        return true;
      },
    );

    await h.service.disable(USER, 'right', { recoveryCode: recoveryCodes[0] });
    assert.equal(h.getState().enabledAt, null);

    // Tài khoản bị xóa khỏi UsersRepository khi gọi disable → WrongCurrentPasswordException
    const ghost = createHarness({ missingAccount: true });
    const s2 = await ghost.service.setup(USER);
    await ghost.service.enable(USER, codeAt(s2.secret, T0));
    await assert.rejects(ghost.service.disable(USER, 'right', { code: codeAt(s2.secret, T0 + 30_000) }), WrongCurrentPasswordException);
  });

  it('regenerateRecoveryCodes: chưa bật → 409; không được dùng lại cùng một bước TOTP đã dùng trước đó', async () => {
    await assert.rejects(h.service.regenerateRecoveryCodes(USER, '123456'), ConflictException);

    const setup = await h.service.setup(USER);
    await h.service.enable(USER, codeAt(setup.secret, T0));
    h.setNow(T0 + 30_000);
    const stepCode = codeAt(setup.secret, T0 + 30_000);
    await h.service.regenerateRecoveryCodes(USER, stepCode);
    await assert.rejects(h.service.regenerateRecoveryCodes(USER, stepCode), BadRequestException);
  });

  it('verifyLoginCode: đồng hồ điện thoại chậm 1 bước (-30s) vẫn hợp lệ; bỏ trống cả hai mã trả false', async () => {
    const setup = await h.service.setup(USER);
    await h.service.enable(USER, codeAt(setup.secret, T0));

    assert.equal(await h.service.verifyLoginCode(USER.id, {}), false);
    h.setNow(T0 + 90_000);
    assert.equal(await h.service.verifyLoginCode(USER.id, { code: codeAt(setup.secret, T0 + 60_000) }), true);
  });

  it('enable / disable / adminReset: lỗi khi thu hồi phiên giữa transaction → rollback trạng thái 2FA', async () => {
    const brokenEnable = createHarness({ failRevoke: true });
    const setup = await brokenEnable.service.setup(USER);
    await assert.rejects(brokenEnable.service.enable(USER, codeAt(setup.secret, T0)), /session revoke failed/);
    assert.equal(brokenEnable.getState().enabledAt, null);
    assert.equal(brokenEnable.getCodesCount(), 0);

    // Bật xong rồi mới làm hỏng revoke ở disable và adminReset.
    let failRevoke = false;
    const h2 = createHarness();
    const origSessions = (h2.service as unknown as { sessions: RefreshSessionsRepository }).sessions;
    const origRevoke = origSessions.revokeAllForUser.bind(origSessions);
    origSessions.revokeAllForUser = async (userId, manager, except) => {
      if (failRevoke) throw new Error('revoke down');
      return origRevoke(userId, manager, except);
    };
    const s2 = await h2.service.setup(USER);
    const { recoveryCodes } = await h2.service.enable(USER, codeAt(s2.secret, T0));
    failRevoke = true;
    await assert.rejects(h2.service.adminReset(USER.id), /revoke down/);
    assert.ok(h2.getState().enabledAt, 'adminReset lỗi phải rollback trạng thái đang bật');
    assert.equal(h2.getCodesCount(), 10);

    await assert.rejects(h2.service.disable(USER, 'right', { recoveryCode: recoveryCodes[1] }), /revoke down/);
    assert.ok(h2.getState().enabledAt, 'disable lỗi phải rollback trạng thái đang bật');
  });
});
