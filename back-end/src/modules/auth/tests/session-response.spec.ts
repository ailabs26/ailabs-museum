import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toSessionResponse } from '../dto/session-response.dto';
import type { RefreshSession } from '../entities/refresh-session.entity';

const session = {
  id: 'row-id', familyId: 'family-1', tokenHash: 'h'.repeat(64), userId: 'user-1', userAgent: 'Edge', ip: '10.0.0.1',
  signedInAt: new Date('2026-12-01T00:00:00Z'), createdAt: new Date('2026-12-02T00:00:00Z'), expiresAt: new Date('2026-12-31T00:00:00Z'),
} as RefreshSession;

describe('toSessionResponse', () => {
  it('id là familyId; hoạt động cuối là lần xoay vòng gần nhất; không lộ token hash, id dòng, userId', () => {
    const view = toSessionResponse(session, 'family-1');
    assert.deepEqual([view.id, view.current], ['family-1', true]);
    assert.deepEqual(view.lastActiveAt, session.createdAt);
    assert.deepEqual(Object.keys(view).sort(), ['current', 'expiresAt', 'id', 'ip', 'lastActiveAt', 'signedInAt', 'userAgent']);
  });

  it('phiên khác hoặc không rõ phiên hiện tại → current=false', () => {
    assert.equal(toSessionResponse(session, 'family-2').current, false);
    assert.equal(toSessionResponse(session).current, false);
  });
});
