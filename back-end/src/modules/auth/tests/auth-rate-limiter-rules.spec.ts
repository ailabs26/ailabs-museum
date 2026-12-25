import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpException } from '@nestjs/common';
import { AuthRateLimiter } from '../services/auth-rate-limiter.service';

function catchHttp(fn: () => void): HttpException | null {
  try {
    fn();
    return null;
  } catch (err) {
    return err instanceof HttpException ? err : null;
  }
}

describe('AuthRateLimiter — quy tắc MFA, chuẩn hóa email và cửa sổ audit', () => {
  const make = () => {
    const limiter = new AuthRateLimiter();
    let now = 5_000_000;
    limiter.now = () => now;
    return { limiter, advance: (ms: number) => { now += ms; } };
  };

  it('MFA: 5 lần sai trong 15 phút → 429 kèm retryAfter, cách ly theo userId, resetMfa xóa bộ đếm và hết hạn tự mở', () => {
    const { limiter, advance } = make();
    for (let i = 0; i < 5; i++) {
      assert.equal(catchHttp(() => limiter.assertMfaAllowed('u1')), null);
      limiter.recordMfaFailure('u1');
    }

    const err = catchHttp(() => limiter.assertMfaAllowed('u1'));
    assert.ok(err);
    assert.equal(err.getStatus(), 429);
    const body = err.getResponse() as { retryAfter: number };
    assert.equal(body.retryAfter, 15 * 60);
    assert.equal(catchHttp(() => limiter.assertMfaAllowed('u2')), null);

    limiter.resetMfa('u1');
    assert.equal(catchHttp(() => limiter.assertMfaAllowed('u1')), null);

    for (let i = 0; i < 5; i++) limiter.recordMfaFailure('u1');
    assert.equal(catchHttp(() => limiter.assertMfaAllowed('u1'))?.getStatus(), 429);
    advance(15 * 60_000 + 1);
    assert.equal(catchHttp(() => limiter.assertMfaAllowed('u1')), null);
  });

  it('email: cắt khoảng trắng và không phân biệt hoa thường cho cả đếm sai, reset và audit', () => {
    const { limiter } = make();
    limiter.recordEmailFailure('  Admin@Aura.Local ');
    limiter.recordEmailFailure('admin@aura.local');
    limiter.recordEmailFailure('ADMIN@AURA.LOCAL');
    limiter.recordEmailFailure(' admin@aura.local ');
    limiter.recordEmailFailure('Admin@aura.local');

    assert.equal(catchHttp(() => limiter.assertEmailAllowed('  admin@aura.local  '))?.getStatus(), 429);
    assert.equal(limiter.shouldAuditBlock('email', '  ADMIN@AURA.LOCAL '), true);
    assert.equal(limiter.shouldAuditBlock('email', 'admin@aura.local'), false);

    limiter.resetEmail('  ADMIN@AURA.LOCAL  ');
    assert.equal(catchHttp(() => limiter.assertEmailAllowed('admin@aura.local')), null);
  });

  it('shouldAuditBlock dùng cửa sổ 15 phút cho email/mfa và 1 phút cho ip', () => {
    const { limiter, advance } = make();
    assert.equal(limiter.shouldAuditBlock('email', 'a@b.c'), true);
    assert.equal(limiter.shouldAuditBlock('mfa', 'u1'), true);
    assert.equal(limiter.shouldAuditBlock('ip', '1.2.3.4'), true);

    advance(60_001);
    // Hết 1 phút: IP được ghi audit lại, email và mfa vẫn trong cửa sổ 15 phút.
    assert.equal(limiter.shouldAuditBlock('ip', '1.2.3.4'), true);
    assert.equal(limiter.shouldAuditBlock('email', 'a@b.c'), false);
    assert.equal(limiter.shouldAuditBlock('mfa', 'u1'), false);

    advance(14 * 60_000);
    assert.equal(limiter.shouldAuditBlock('email', 'a@b.c'), true);
    assert.equal(limiter.shouldAuditBlock('mfa', 'u1'), true);
  });

  it('prune dọn khóa hết hạn khi vượt 10.000 khóa mà vẫn giữ nguyên khóa đang hoạt động', () => {
    const { limiter, advance } = make();
    for (let i = 0; i < 10_002; i++) {
      limiter.consumeIp(`10.0.${Math.floor(i / 256)}.${i % 256}`);
    }
    advance(30_000);
    for (let i = 0; i < 20; i++) limiter.consumeIp('active-ip');
    advance(31_000);
    // 10.002 IP đầu đã quá 60s nên bị dọn khi prune, nhưng active-ip mới qua 31s vẫn phải bị chặn ở lần 21.
    assert.equal(catchHttp(() => limiter.consumeIp('active-ip'))?.getStatus(), 429);
  });
});
