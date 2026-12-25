import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { EntityManager } from 'typeorm';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { AuthUser } from '../../../common/types/auth-user.type';
import { JwtAccessPayload } from '../../../common/types/jwt.payload';
import { RefreshFailedException, type RefreshFailureReason } from '../exceptions/refresh-failed.exception';
import { RefreshSession } from '../entities/refresh-session.entity';
import { RefreshSessionsRepository } from '../repositories/refresh-sessions.repository';
import { UsersRepository } from '../../users/repositories/users.repository';
import { UserStatus } from '../../users/entities/user.entity';
import { toAuthUser } from '../../users/user-access.util';

/** Thông tin thiết bị lưu kèm refresh session (màn "Phiên đăng nhập"). */
export interface SessionClient {
  userAgent?: string | null;
  ip?: string | null;
}

export interface IssuedRefresh {
  raw: string;
  session: RefreshSession;
}

export interface RotatedRefresh {
  userId: string;
  raw: string;
  session: RefreshSession;
  accessToken: string;
}

/** Ân hạn cho token vừa xoay vòng bị gửi lại: không thu hồi family, không ghi audit reuse. */
export const REFRESH_REUSE_GRACE_MS = 10_000;

/**
 * Số bước tối đa khi lần theo chuỗi token kế tiếp trong ân hạn: mỗi lần tải lại trang mà mất cookie thêm một bước.
 * Bằng trần refresh mặc định mỗi phiên mỗi phút (`refreshPerSession`), nên không giới hạn chặt hơn người dùng thật.
 */
const MAX_GRACE_HOPS = 30;

/** Cùng IP và User-Agent đã lưu với session (request phải có cả hai): dấu hiệu là chính trình duyệt đó gửi lại. */
function sameDevice(session: RefreshSession, client: SessionClient): boolean {
  return !!client.ip && !!client.userAgent
    && session.ip === client.ip.slice(0, 64) && session.userAgent === client.userAgent.slice(0, 512);
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly sessions: RefreshSessionsRepository,
    private readonly users: UsersRepository,
    private readonly tx: TransactionManager,
  ) {}

  /**
   * Token tạm cho bước 2 đăng nhập (đã đúng mật khẩu, chờ mã 2FA): 5 phút, `purpose: 'mfa'` nên không dùng thay access
   * token được; mang dấu vân tay passwordHash để đổi mật khẩu giữa chừng thì token mất hiệu lực.
   */
  signMfaChallenge(userId: string, passwordHash: string): Promise<string> {
    return this.jwt.signAsync({ sub: userId, purpose: 'mfa', pwd: passwordFingerprint(passwordHash) }, {
      secret: this.config.getOrThrow<string>('jwt.accessSecret'),
      expiresIn: '5m',
    });
  }

  /** null nếu token sai chữ ký, hết hạn hoặc không phải token 2FA. */
  async verifyMfaChallenge(token: string): Promise<{ userId: string; pwd: string } | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string; purpose?: string; pwd?: string }>(token, {
        secret: this.config.getOrThrow<string>('jwt.accessSecret'),
      });
      return payload.purpose === 'mfa' && payload.sub && payload.pwd ? { userId: payload.sub, pwd: payload.pwd } : null;
    } catch {
      return null;
    }
  }

  /** Ký access token mang roles + permissions và `sid` = familyId của phiên. */
  signAccess(user: AuthUser, sessionId: string): Promise<string> {
    const payload: JwtAccessPayload = {
      sub: user.id,
      email: user.email,
      displayName: user.displayName,
      roles: user.roles,
      permissions: user.permissions,
      sid: sessionId,
    };
    return this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>('jwt.accessSecret'),
      expiresIn: this.config.getOrThrow<string>('jwt.accessTtl'),
    });
  }

  /** Phát hành refresh token mới (lưu hash); familyId mới nếu không truyền. */
  async issueRefresh(
    userId: string,
    familyId?: string,
    manager?: EntityManager,
    client: SessionClient = {},
    signedInAt = new Date(),
  ): Promise<IssuedRefresh> {
    const raw = randomBytes(32).toString('hex');
    const session = await this.sessions.create(
      {
        userId,
        familyId: familyId ?? randomUUID(),
        tokenHash: this.hash(raw),
        expiresAt: this.refreshExpiry(),
        signedInAt,
        userAgent: client.userAgent?.slice(0, 512) ?? null,
        ip: client.ip?.slice(0, 64) ?? null,
      },
      manager,
    );
    return { raw, session };
  }

  /**
   * Xoay vòng refresh token. Token cũ đã dùng/bị thu hồi → thu hồi cả family
   * và từ chối (reuse-detection). Token hợp lệ → phát hành token mới cùng family.
   */
  async rotate(raw: string, client: SessionClient = {}): Promise<RotatedRefresh> {
    const tokenHash = this.hash(raw);
    const result = await this.tx.run(async (manager): Promise<RotatedRefresh | RefreshFailedException> => {
      const found = await this.sessions.findByTokenHash(tokenHash, manager);
      if (!found) {
        return new RefreshFailedException('unknown_token');
      }

      await this.sessions.lockFamily(found.familyId, manager);
      await this.sessions.lockUser(found.userId, manager);
      const current = await this.sessions.findByTokenHash(tokenHash, manager, true);
      if (!current) {
        return new RefreshFailedException('unknown_token');
      }

      const fail = (reason: RefreshFailureReason) =>
        new RefreshFailedException(reason, current.userId, current.familyId);
      // Token sẽ được xoay vòng: thường là chính token gửi lên.
      let target = current;
      // Vừa xoay vòng (tab khác/mất phản hồi mạng gửi lại token cũ): 401 nhưng giữ phiên, không coi là đánh cắp.
      // Không cấp token nào nên kẻ gian replay trong khoảng này cũng không vào được (issue #141).
      if (current.usedAt && !current.revokedAt
        && Date.now() - current.usedAt.getTime() < REFRESH_REUSE_GRACE_MS) {
        // Ngoại lệ (issue #378): tải lại trang giữa lúc refresh làm trình duyệt mất cookie của token kế tiếp, nên lần
        // tải sau gửi lại token cũ. Lần theo chuỗi tới token cuối chưa dùng; nếu nó do chính IP + trình duyệt này
        // nhận thì xoay vòng thay cho nó. Khác IP hoặc trình duyệt vẫn chỉ nhận 401.
        let tip = current;
        for (let hop = 0; tip.usedAt && tip.replacedById && hop < MAX_GRACE_HOPS; hop++) {
          const next = await this.sessions.findByIdForUpdate(tip.replacedById, manager);
          if (!next) break;
          tip = next;
        }
        if (tip === current || tip.usedAt || tip.revokedAt || !sameDevice(tip, client)) {
          return fail('rotated_recently');
        }
        target = tip;
      }

      if (target.usedAt || target.revokedAt) {
        await this.sessions.revokeFamily(target.familyId, manager);
        // Token đã xoay vòng bị gửi lại mới là dấu hiệu bị đánh cắp; token chỉ bị thu hồi là bình thường.
        return fail(target.usedAt ? 'reuse' : 'revoked');
      }

      if (target.expiresAt.getTime() <= Date.now()) {
        await this.sessions.revoke(target.id, manager);
        return fail('expired');
      }

      const user = await this.users.findByIdWithAccess(target.userId, manager);
      if (!user || user.status !== UserStatus.ACTIVE) {
        await this.sessions.revokeFamily(target.familyId, manager);
        return fail('inactive_user');
      }

      const accessToken = await this.signAccess(toAuthUser(user), target.familyId);
      const next = await this.issueRefresh(
        target.userId,
        target.familyId,
        manager,
        { userAgent: client.userAgent ?? target.userAgent, ip: client.ip ?? target.ip },
        target.signedInAt,
      );
      await this.sessions.markUsed(target.id, next.session.id, manager);
      return { userId: target.userId, raw: next.raw, session: next.session, accessToken };
    });

    // Ném lỗi sau commit để việc revoke do expiry/reuse không bị rollback.
    if (result instanceof RefreshFailedException) {
      throw result;
    }
    return result;
  }

  /**
   * Phiên (family) và chủ của refresh token, để giới hạn refresh theo phiên trước khi xoay vòng.
   * Không kiểm hạn/thu hồi (rotate làm việc đó); null nếu token không tồn tại.
   */
  async findSessionOwner(raw: string): Promise<{ familyId: string; userId: string } | null> {
    const session = await this.sessions.findByTokenHash(this.hash(raw));
    return session ? { familyId: session.familyId, userId: session.userId } : null;
  }

  /** Thu hồi session theo raw token (dùng khi logout). */
  /** Trả userId của phiên vừa thu hồi; null nếu token không tồn tại. */
  async revokeByRaw(raw: string): Promise<string | null> {
    return this.tx.run(async (manager) => {
      const session = await this.sessions.findByTokenHash(this.hash(raw), manager);
      if (!session) return null;
      await this.sessions.lockFamily(session.familyId, manager);
      // Cookie cũ vẫn phải thu hồi được token kế tiếp nếu logout đụng refresh.
      await this.sessions.revokeFamily(session.familyId, manager);
      return session.userId;
    });
  }

  refreshCookieMaxAgeMs(): number {
    return this.config.getOrThrow<number>('jwt.refreshTtlDays') * 24 * 60 * 60 * 1000;
  }

  private hash(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.refreshCookieMaxAgeMs());
  }
}

/** 16 ký tự đầu SHA-256 của passwordHash — đủ để phát hiện mật khẩu đã đổi, không lộ hash. */
export function passwordFingerprint(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
}
