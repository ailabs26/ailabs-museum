import { describe, expect, it } from 'vitest';
import { ApiException, endsSession } from '@/core/api/api-error';
import { authUserSchema, loginOutcomeSchema, parseAuthResponse, sessionsResultSchema } from './authSchema';

const USER = { id: 'a1111111-1111-4111-8111-111111111111', email: 'a@example.test', displayName: 'A', roles: ['admin'], permissions: ['user:read'] };
const SESSION = {
  id: USER.id, userAgent: null, ip: null, current: true,
  signedInAt: '2026-12-01T08:00:00+07:00', lastActiveAt: '2026-12-01T01:00:00Z', expiresAt: '2026-12-08T01:00:00.000Z',
};

const errorOf = (run: () => unknown) => {
  try { run(); } catch (error) { return error; }
  return undefined;
};

describe('parseAuthResponse', () => {
  it('bỏ trường lạ để passwordHash không lọt vào context', () => {
    expect(parseAuthResponse(authUserSchema, { ...USER, passwordHash: 'x' })).toEqual(USER);
  });

  it.each([
    ['null', null], ['id không phải UUID', { ...USER, id: '1' }], ['email sai', { ...USER, email: 'a' }],
    ['permissions không phải mảng', { ...USER, permissions: 'user:read' }], ['thiếu roles', { ...USER, roles: undefined }],
  ])('%s → ApiException 502, không bị hiểu là hết phiên', (_name, value) => {
    const error = errorOf(() => parseAuthResponse(authUserSchema, value));
    expect(error).toBeInstanceOf(ApiException);
    expect(error).toMatchObject({ status: 502 });
    expect(endsSession(error)).toBe(false);
  });
});

describe('loginOutcomeSchema', () => {
  it('phân biệt phiên ngay và thử thách 2FA', () => {
    expect(loginOutcomeSchema.parse({ accessToken: 't', user: USER })).toEqual({ accessToken: 't', user: USER });
    expect(loginOutcomeSchema.parse({ mfaRequired: true, mfaToken: 'm' })).toEqual({ mfaRequired: true, mfaToken: 'm' });
  });

  it('phản hồi còn đòi 2FA thì không kèm được access token vào kết quả', () => {
    expect(loginOutcomeSchema.parse({ mfaRequired: true, mfaToken: 'm', accessToken: 't', user: USER })).not.toHaveProperty('accessToken');
  });

  it.each([
    ['mfaToken rỗng', { mfaRequired: true, mfaToken: '' }], ['mfaRequired=false không có phiên', { mfaRequired: false, mfaToken: 'm' }],
    ['accessToken rỗng', { accessToken: '', user: USER }], ['thiếu user', { accessToken: 't' }],
  ])('từ chối %s', (_name, value) => {
    expect(loginOutcomeSchema.safeParse(value).success).toBe(false);
  });
});

describe('sessionsResultSchema', () => {
  it('nhận thời gian UTC lẫn có offset; từ chối ngày không có múi giờ', () => {
    expect(sessionsResultSchema.parse([SESSION])).toEqual([SESSION]);
    expect(sessionsResultSchema.safeParse([{ ...SESSION, expiresAt: '2026-12-08 01:00' }]).success).toBe(false);
    expect(sessionsResultSchema.safeParse([{ ...SESSION, expiresAt: '2026-12-08T01:00:00' }]).success).toBe(false);
  });
});
