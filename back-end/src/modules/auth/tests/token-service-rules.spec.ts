import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { EntityManager } from 'typeorm';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { User, UserStatus } from '../../users/entities/user.entity';
import { UsersRepository } from '../../users/repositories/users.repository';
import { RefreshSession } from '../entities/refresh-session.entity';
import { RefreshFailedException, type RefreshFailureReason } from '../exceptions/refresh-failed.exception';
import { RefreshSessionsRepository } from '../repositories/refresh-sessions.repository';
import { passwordFingerprint, TokenService } from '../services/token.service';

const SECRET = 'token-rules-secret-0123456789abcdef';
const CONFIG: Record<string, unknown> = {
  'jwt.accessSecret': SECRET,
  'jwt.accessTtl': '15m',
  'jwt.refreshTtlDays': 7,
};

const failedWith = (reason: RefreshFailureReason) => (error: unknown) => {
  assert.ok(error instanceof RefreshFailedException);
  assert.equal(error.reason, reason);
  return true;
};

class InMemorySessions {
  rows = new Map<string, RefreshSession>();
  events: string[] = [];
  private seq = 0;

  repository(): RefreshSessionsRepository {
    return {
      findByTokenHash: async (hash: string) => [...this.rows.values()].find((row) => row.tokenHash === hash) ?? null,
      lockFamily: async (familyId: string) => { this.events.push(`lockFamily:${familyId}`); },
      lockUser: async (userId: string) => { this.events.push(`lockUser:${userId}`); },
      create: async (session: Partial<RefreshSession>) => {
        const row = { id: `s${++this.seq}`, usedAt: null, revokedAt: null, replacedById: null, ...session } as RefreshSession;
        this.rows.set(row.id, row);
        return row;
      },
      findByIdForUpdate: async (id: string) => this.rows.get(id) ?? null,
      markUsed: async (id: string, replacedById: string) => {
        Object.assign(this.rows.get(id)!, { usedAt: new Date(), replacedById });
      },
      revoke: async (id: string) => {
        this.events.push(`revoke:${id}`);
        this.rows.get(id)!.revokedAt = new Date();
      },
      revokeFamily: async (familyId: string) => {
        this.events.push(`revokeFamily:${familyId}`);
        for (const row of this.rows.values()) {
          if (row.familyId === familyId && !row.revokedAt) row.revokedAt = new Date();
        }
      },
    } as unknown as RefreshSessionsRepository;
  }

  transactions(): TransactionManager {
    return {
      run: async <T>(work: (manager: EntityManager) => Promise<T>): Promise<T> => {
        const snapshot = new Map([...this.rows].map(([id, row]) => [id, { ...row }]));
        try {
          return await work({} as EntityManager);
        } catch (error) {
          this.rows = snapshot;
          throw error;
        }
      },
    } as unknown as TransactionManager;
  }
}

function makeUser(): User {
  return {
    id: 'user-1',
    email: 'admin@aura.local',
    displayName: 'Admin',
    status: UserStatus.ACTIVE,
    userRoles: [{ role: { code: 'admin', rolePermissions: [{ permission: { code: 'room:read' } }] } }],
  } as unknown as User;
}

describe('TokenService — MFA challenge, findSessionOwner, grace hops và revokeByRaw', () => {
  const jwt = new JwtService();
  let store: InMemorySessions;
  let service: TokenService;

  beforeEach(() => {
    store = new InMemorySessions();
    const users = { findByIdWithAccess: async () => makeUser() } as unknown as UsersRepository;
    const config = { getOrThrow: (key: string) => CONFIG[key] } as unknown as ConfigService;
    service = new TokenService(jwt, config, store.repository(), users, store.transactions());
  });

  it('verifyMfaChallenge: token hết hạn hoặc thiếu sub/pwd trả null; token hợp lệ trả đúng userId và dấu vân tay mật khẩu', async () => {
    const valid = await service.signMfaChallenge('user-1', 'bcrypt-hash-a');
    assert.deepEqual(await service.verifyMfaChallenge(valid), {
      userId: 'user-1',
      pwd: passwordFingerprint('bcrypt-hash-a'),
    });
    assert.notEqual(passwordFingerprint('bcrypt-hash-a'), passwordFingerprint('bcrypt-hash-b'));

    const expired = await jwt.signAsync(
      { sub: 'user-1', purpose: 'mfa', pwd: passwordFingerprint('bcrypt-hash-a') },
      { secret: SECRET, expiresIn: -1 },
    );
    const missingPwd = await jwt.signAsync({ sub: 'user-1', purpose: 'mfa' }, { secret: SECRET, expiresIn: '5m' });
    const missingSub = await jwt.signAsync({ purpose: 'mfa', pwd: '0123456789abcdef' }, { secret: SECRET, expiresIn: '5m' });

    assert.equal(await service.verifyMfaChallenge(expired), null);
    assert.equal(await service.verifyMfaChallenge(missingPwd), null);
    assert.equal(await service.verifyMfaChallenge(missingSub), null);
  });

  it('findSessionOwner: trả familyId và userId kể cả khi phiên đã hết hạn/thu hồi; token lạ trả null', async () => {
    const issued = await service.issueRefresh('user-1', 'fam-owner');
    store.rows.get(issued.session.id)!.expiresAt = new Date(Date.now() - 10_000);
    store.rows.get(issued.session.id)!.revokedAt = new Date();

    assert.deepEqual(await service.findSessionOwner(issued.raw), { familyId: 'fam-owner', userId: 'user-1' });
    assert.equal(await service.findSessionOwner('non-existent-raw-token'), null);
  });

  it('rotate trong ân hạn: vượt trần 30 bước chuyển tiếp (MAX_GRACE_HOPS) → 401 rotated_recently, không cấp thêm phiên', async () => {
    const browser = { userAgent: 'Mozilla/5.0', ip: '203.0.113.10' };
    const issued = await service.issueRefresh('user-1', undefined, undefined, browser);
    for (let i = 0; i < 31; i++) {
      await service.rotate(issued.raw, browser);
    }
    const sizeBefore = store.rows.size;
    await assert.rejects(service.rotate(issued.raw, browser), failedWith('rotated_recently'));
    assert.equal(store.rows.size, sizeBefore);
  });

  it('rotate trong ân hạn: chuỗi đứt (replacedById không tồn tại) → 401 rotated_recently, giữ nguyên family', async () => {
    const browser = { userAgent: 'Mozilla/5.0', ip: '203.0.113.11' };
    const issued = await service.issueRefresh('user-1', undefined, undefined, browser);
    const rotated = await service.rotate(issued.raw, browser);
    store.rows.get(issued.session.id)!.replacedById = 'missing-session-id';

    await assert.rejects(service.rotate(issued.raw, browser), failedWith('rotated_recently'));
    assert.equal(store.rows.get(rotated.session.id)!.revokedAt, null);
  });

  it('rotate trong ân hạn: token cuối chuỗi đã hết hạn → 401 expired và thu hồi đúng token cuối', async () => {
    const browser = { userAgent: 'Mozilla/5.0', ip: '203.0.113.12' };
    const issued = await service.issueRefresh('user-1', undefined, undefined, browser);
    const tip = await service.rotate(issued.raw, browser);
    store.rows.get(tip.session.id)!.expiresAt = new Date(Date.now() - 1);

    await assert.rejects(service.rotate(issued.raw, browser), failedWith('expired'));
    assert.ok(store.rows.get(tip.session.id)!.revokedAt);
  });

  it('rotate giữ nguyên IP cũ khi request mới không truyền IP và cắt IP > 64 ký tự khi so khớp thiết bị', async () => {
    const longIp = `2001:db8::${'a'.repeat(80)}`;
    const client = { userAgent: 'Browser/1.0', ip: longIp };
    const issued = await service.issueRefresh('user-1', undefined, undefined, client);
    assert.equal(issued.session.ip?.length, 64);

    const rotated = await service.rotate(issued.raw, { userAgent: 'Browser/1.0' });
    assert.equal(rotated.session.ip, longIp.slice(0, 64));

    // Gửi lại token cũ cùng thiết bị (IP dài giống nhau sau cắt 64 ký tự) → vẫn nhận diện cùng thiết bị trong ân hạn.
    const recovered = await service.rotate(issued.raw, { userAgent: 'Browser/1.0', ip: longIp });
    assert.equal(recovered.session.familyId, issued.session.familyId);
  });

  it('revokeByRaw khóa family trước khi thu hồi và trả userId (trả null nếu token lạ)', async () => {
    const issued = await service.issueRefresh('user-1', 'fam-logout');
    store.events.length = 0;

    assert.equal(await service.revokeByRaw(issued.raw), 'user-1');
    assert.deepEqual(store.events, ['lockFamily:fam-logout', 'revokeFamily:fam-logout']);
    assert.equal(await service.revokeByRaw('unknown-raw'), null);
  });
});
