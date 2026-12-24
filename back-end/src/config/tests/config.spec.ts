import 'reflect-metadata';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { aiConfig } from '../ai.config';
import { appConfig, parseTrustProxy } from '../app.config';
import { databaseConfig } from '../database.config';
import { DEV_JWT_ACCESS_SECRET, DEV_MEDIA_URL_SIGNING_SECRET, DEV_TOTP_ENCRYPTION_KEY, validateEnvironment } from '../env.validation';
import { jwtConfig } from '../jwt.config';
import { mailConfig } from '../mail.config';
import { reportsConfig } from '../reports.config';

const BASE = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' };
const ENV_KEYS = ['PORT', 'FRONTEND_ORIGIN', 'DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_ACCESS_TTL',
  'JWT_REFRESH_TTL_DAYS', 'REFRESH_COOKIE_NAME', 'BCRYPT_ROUNDS', 'SEED_ADMIN_EMAIL', 'SEED_ADMIN_PASSWORD', 'TRUST_PROXY',
  'REFRESH_RATE_LIMIT_PER_SESSION', 'REFRESH_RATE_LIMIT_PER_IP', 'REFRESH_RATE_LIMIT_INVALID_PER_IP', 'PUBLIC_REPORT_RATE_LIMIT', 'TOTP_ENCRYPTION_KEY',
  'PUBLIC_API_RATE_LIMIT', 'PUBLIC_MEDIA_RATE_LIMIT', 'PUBLIC_NEWSLETTER_RATE_LIMIT', 'PUBLIC_AI_RATE_LIMIT',
  'AI_EMBEDDING_API_KEY', 'AI_EMBEDDING_MODEL', 'AI_SECRET_KEY', 'AI_QUESTION_RETENTION_DAYS',
  'NODE_ENV', 'MAIL_LOG_PREVIEW', 'MAIL_FROM', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS'];
const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function invalidFields(input: Record<string, unknown>): string {
  try {
    validateEnvironment(input);
    return '';
  } catch (error) {
    return (error as Error).message;
  }
}

describe('validateEnvironment', () => {
  it('chấp nhận cấu hình tối thiểu và áp giá trị mặc định an toàn', () => {
    const env = validateEnvironment({ ...BASE });
    assert.equal(env.PORT, 3001);
    assert.equal(env.DATABASE_SSL, 'false');
    assert.equal(env.BCRYPT_ROUNDS, 12);
    assert.equal(env.JWT_REFRESH_TTL_DAYS, 7);
    assert.equal(env.MEDIA_STORAGE_DRIVER, 'local');
    assert.equal(env.REFRESH_RATE_LIMIT_PER_SESSION, 30);
    assert.equal(env.REFRESH_RATE_LIMIT_PER_IP, 300);
    assert.equal(env.REFRESH_RATE_LIMIT_INVALID_PER_IP, 20);
    assert.equal(env.PUBLIC_REPORT_RATE_LIMIT, 5);
    assert.equal(env.PUBLIC_API_RATE_LIMIT, 600);
    assert.equal(env.PUBLIC_MEDIA_RATE_LIMIT, 3000);
  });

  it('accepts report limits at both inclusive boundaries', () => {
    assert.equal(validateEnvironment({ ...BASE, PUBLIC_REPORT_RATE_LIMIT: '1' }).PUBLIC_REPORT_RATE_LIMIT, 1);
    assert.equal(validateEnvironment({ ...BASE, PUBLIC_REPORT_RATE_LIMIT: '100' }).PUBLIC_REPORT_RATE_LIMIT, 100);
  });

  for (const value of ['0', '101', '1.5']) {
    it(`rejects PUBLIC_REPORT_RATE_LIMIT=${value}`, () => {
      assert.match(invalidFields({ ...BASE, PUBLIC_REPORT_RATE_LIMIT: value }), /PUBLIC_REPORT_RATE_LIMIT/);
    });
  }

  it('ép kiểu chuỗi số từ biến môi trường', () => {
    const env = validateEnvironment({ ...BASE, PORT: '8080', BCRYPT_ROUNDS: '13' });
    assert.equal(env.PORT, 8080);
    assert.equal(env.BCRYPT_ROUNDS, 13);
  });

  it('thiếu DATABASE_URL → lỗi', () => {
    assert.match(invalidFields({}), /DATABASE_URL/);
  });

  for (const [field, value] of [
    ['JWT_ACCESS_SECRET', 'short'],
    ['BCRYPT_ROUNDS', '9'],
    ['BCRYPT_ROUNDS', '16'],
    ['JWT_REFRESH_TTL_DAYS', '0'],
    ['JWT_REFRESH_TTL_DAYS', '91'],
    ['DATABASE_POOL_MAX', '0'],
    ['DATABASE_POOL_MAX', '101'],
    ['DATABASE_SSL', 'yes'],
    ['PORT', '70000'],
    ['FRONTEND_ORIGIN', 'not a url'],
    ['MEDIA_URL_SIGNING_SECRET', 'too-short'],
    ['MEDIA_STORAGE_DRIVER', 's3'],
    ['NODE_ENV', 'staging'],
    ['TRUST_PROXY', 'yes'],
    ['REFRESH_RATE_LIMIT_PER_SESSION', '0'],
    ['REFRESH_RATE_LIMIT_PER_IP', '10001'],
    ['REFRESH_RATE_LIMIT_INVALID_PER_IP', 'abc'],
    ['PUBLIC_API_RATE_LIMIT', '0'],
    ['PUBLIC_MEDIA_RATE_LIMIT', '100001'],
    ['TRUST_PROXY', '10.0.0.0/8, proxy.local'],
  ] as const) {
    it(`từ chối ${field}=${value}`, () => {
      assert.match(invalidFields({ ...BASE, [field]: value }), new RegExp(field));
    });
  }

  it('driver supabase bắt buộc URL + khóa secret', () => {
    const message = invalidFields({ ...BASE, MEDIA_STORAGE_DRIVER: 'supabase' });
    assert.match(message, /SUPABASE_URL/);
    assert.match(message, /SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY/);
    validateEnvironment({
      ...BASE,
      MEDIA_STORAGE_DRIVER: 'supabase',
      SUPABASE_URL: 'https://ref.supabase.co',
      SUPABASE_SECRET_KEY: 'sb_secret_0123456789abcdef', // gitleaks:allow (dữ liệu giả cho test)
    });
  });
});

describe('validateEnvironment — production', () => {
  const STRONG_JWT = 'j'.repeat(32);
  const STRONG_MEDIA = 'm'.repeat(40);
  const STRONG_TOTP = 't'.repeat(32);
  const PROD = { ...BASE, NODE_ENV: 'production' };

  it('từ chối proxy mở, ghi đè TLS qua URL và Supabase không dùng HTTPS', () => {
    const fields = invalidFields({
      ...PROD, DATABASE_URL: BASE.DATABASE_URL + '?sslmode=disable', TRUST_PROXY: 'true',
      MEDIA_STORAGE_DRIVER: 'supabase', SUPABASE_URL: 'http://example.test',
    });
    for (const key of ['TRUST_PROXY', 'DATABASE_URL', 'DATABASE_SSL', 'SUPABASE_URL', 'FRONTEND_ORIGIN', 'MEDIA_PUBLIC_BASE_URL']) {
      assert.match(fields, new RegExp(key));
    }
    assert.doesNotMatch(fields, /sslmode|example.test/);
  });

  it('đủ khóa riêng, đủ dài → chạy được', () => {
    const env = validateEnvironment({
      ...PROD, JWT_ACCESS_SECRET: STRONG_JWT, MEDIA_URL_SIGNING_SECRET: STRONG_MEDIA, TOTP_ENCRYPTION_KEY: STRONG_TOTP,
    });
    assert.equal(env.NODE_ENV, 'production');
  });

  it('không đặt khóa (rơi về khóa dev mặc định) → từ chối cả ba', () => {
    const message = invalidFields({ ...PROD });
    assert.match(message, /JWT_ACCESS_SECRET/);
    assert.match(message, /MEDIA_URL_SIGNING_SECRET/);
    assert.match(message, /TOTP_ENCRYPTION_KEY/);
  });

  for (const [name, input] of [
    ['khóa dev mặc định', {
      JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET, MEDIA_URL_SIGNING_SECRET: DEV_MEDIA_URL_SIGNING_SECRET,
      TOTP_ENCRYPTION_KEY: DEV_TOTP_ENCRYPTION_KEY,
    }],
    ['khóa mẫu của .env.example', {
      JWT_ACCESS_SECRET: 'đổi-khóa-bí-mật-tối-thiểu-16-ký-tự',
      MEDIA_URL_SIGNING_SECRET: 'đổi-khóa-ký-url-media-tối-thiểu-32-ký-tự',
      TOTP_ENCRYPTION_KEY: 'đổi-khóa-mã-hóa-2fa-tối-thiểu-32-ký-tự',
    }],
    ['khóa ngắn hơn 32 ký tự', {
      JWT_ACCESS_SECRET: 'x'.repeat(31), MEDIA_URL_SIGNING_SECRET: 'y'.repeat(31), TOTP_ENCRYPTION_KEY: 'z'.repeat(31),
    }],
  ] as const) {
    it(`từ chối ${name}, thông báo chỉ nêu tên biến`, () => {
      const fields = invalidFields({ ...PROD, ...input }).replace('Invalid environment: ', '').split(', ');
      assert.deepEqual(fields.sort(), ['JWT_ACCESS_SECRET', 'MEDIA_URL_SIGNING_SECRET', 'TOTP_ENCRYPTION_KEY']);
    });
  }

  it('chỉ báo đúng khóa yếu, không lặp tên biến đã lỗi', () => {
    assert.equal(
      invalidFields({ ...PROD, JWT_ACCESS_SECRET: 'short', MEDIA_URL_SIGNING_SECRET: STRONG_MEDIA, TOTP_ENCRYPTION_KEY: STRONG_TOTP }),
      'Invalid environment: JWT_ACCESS_SECRET',
    );
  });

  it('development/test vẫn dùng được khóa mặc định', () => {
    validateEnvironment({ ...BASE });
    validateEnvironment({ ...BASE, NODE_ENV: 'test' });
    validateEnvironment({ ...BASE, NODE_ENV: 'development', JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET });
  });
});

describe('parseTrustProxy', () => {
  for (const [raw, expected] of [
    [undefined, false],
    ['', false],
    ['false', false],
    ['true', true],
    ['1', 1],
    [' 2 ', 2],
    ['loopback', ['loopback']],
    ['loopback, 10.0.0.0/8 ,fd00::/8', ['loopback', '10.0.0.0/8', 'fd00::/8']],
    ['203.0.113.7', ['203.0.113.7']],
  ] as const) {
    it(`${JSON.stringify(raw)} → ${JSON.stringify(expected)}`, () => {
      assert.deepEqual(parseTrustProxy(raw), expected);
    });
  }

  for (const raw of ['yes', '-1', '1.5', 'proxy.local', '10.0.0.0/8,,']) {
    it(`từ chối ${JSON.stringify(raw)}`, () => {
      assert.throws(() => parseTrustProxy(raw), /TRUST_PROXY/);
    });
  }
});

describe('registerAs config', () => {
  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  it('đọc giá trị từ process.env', () => {
    Object.assign(process.env, {
      PORT: '4000', FRONTEND_ORIGIN: 'https://museum.example', DATABASE_URL: 'postgres://x',
      JWT_ACCESS_SECRET: 's'.repeat(20), JWT_ACCESS_TTL: '5m', JWT_REFRESH_TTL_DAYS: '3', TOTP_ENCRYPTION_KEY: 'k'.repeat(32),
      REFRESH_COOKIE_NAME: 'rt', BCRYPT_ROUNDS: '11', SEED_ADMIN_EMAIL: 'a@b.c', TRUST_PROXY: '1',
      REFRESH_RATE_LIMIT_PER_SESSION: '12', REFRESH_RATE_LIMIT_PER_IP: '500', REFRESH_RATE_LIMIT_INVALID_PER_IP: '7',
      PUBLIC_API_RATE_LIMIT: '900', PUBLIC_MEDIA_RATE_LIMIT: '5000', PUBLIC_NEWSLETTER_RATE_LIMIT: '3', PUBLIC_AI_RATE_LIMIT: '4',
    });
    assert.deepEqual(appConfig(), {
      port: 4000, frontendOrigin: 'https://museum.example', apiPrefix: 'api', trustProxy: 1,
      seedAdminEmail: 'a@b.c', seedAdminPassword: process.env.SEED_ADMIN_PASSWORD,
      publicRateLimit: { api: 900, media: 5000, newsletter: 3, ai: 4 },
    });
    assert.deepEqual(databaseConfig(), { url: 'postgres://x' });
    assert.deepEqual(jwtConfig(), {
      accessSecret: 's'.repeat(20), accessTtl: '5m', refreshTtlDays: 3, refreshCookieName: 'rt', bcryptRounds: 11,
      totpEncryptionKey: 'k'.repeat(32),
      refreshRateLimit: { perSession: 12, perIp: 500, invalidPerIp: 7 },
    });
    assert.deepEqual(reportsConfig(), { publicRateLimit: 5 });
  });

  it('rơi về mặc định khi biến môi trường vắng', () => {
    for (const key of ENV_KEYS) delete process.env[key];
    assert.equal(appConfig().port, 3001);
    assert.equal(appConfig().frontendOrigin, 'http://localhost:5173');
    assert.equal(appConfig().trustProxy, false);
    assert.equal(jwtConfig().accessTtl, '15m');
    assert.equal(jwtConfig().bcryptRounds, 12);
    assert.equal(jwtConfig().refreshCookieName, 'aura_rt');
    assert.deepEqual(jwtConfig().refreshRateLimit, { perSession: 30, perIp: 300, invalidPerIp: 20 });
    assert.equal(reportsConfig().publicRateLimit, 5);
  });

  it('đọc giới hạn báo cáo từ biến môi trường dưới dạng số', () => {
    process.env.PUBLIC_REPORT_RATE_LIMIT = '23';
    assert.deepEqual(reportsConfig(), { publicRateLimit: 23 });
  });

  it('mail: không đặt SMTP_HOST → host null, không in mail ra log, có mặc định cổng 587', () => {
    for (const key of ENV_KEYS) delete process.env[key];
    assert.deepEqual(mailConfig().smtp, { host: null, port: 587, secure: false, user: null, pass: null });
    assert.equal(mailConfig().logPreview, false);
    assert.match(mailConfig().from, /Aura Museum/);
    assert.equal(appConfig().publicRateLimit.newsletter, 5);
  });

  it('mail: MAIL_LOG_PREVIEW chỉ có tác dụng ngoài production; giá trị lạ → lỗi env', () => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.MAIL_LOG_PREVIEW = 'true';
    assert.equal(mailConfig().logPreview, true);
    process.env.NODE_ENV = 'production';
    assert.equal(mailConfig().logPreview, false);
    assert.match(invalidFields({ ...BASE, MAIL_LOG_PREVIEW: 'yes' }), /MAIL_LOG_PREVIEW/);
  });

  it('mail: đọc cấu hình SMTP; SMTP_SECURE/SMTP_PORT/giới hạn nhận tin sai → lỗi env', () => {
    Object.assign(process.env, { SMTP_HOST: ' smtp.example.com ', SMTP_PORT: '465', SMTP_SECURE: 'true', SMTP_USER: 'u', SMTP_PASS: 'p', MAIL_FROM: 'A <a@b.c>' });
    assert.deepEqual(mailConfig(), { from: 'A <a@b.c>', logPreview: false, smtp: { host: 'smtp.example.com', port: 465, secure: true, user: 'u', pass: 'p' } });
    assert.match(invalidFields({ ...BASE, SMTP_SECURE: 'yes' }), /SMTP_SECURE/);
    assert.match(invalidFields({ ...BASE, SMTP_PORT: '70000' }), /SMTP_PORT/);
    assert.match(invalidFields({ ...BASE, PUBLIC_NEWSLETTER_RATE_LIMIT: '0' }), /PUBLIC_NEWSLETTER_RATE_LIMIT/);
  });

  it('ai: không có khóa embedding → null; khóa mã hóa rơi về TOTP_ENCRYPTION_KEY; giới hạn hỏi mặc định 10', () => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.TOTP_ENCRYPTION_KEY = 't'.repeat(32);
    assert.equal(aiConfig().embedding.apiKey, null);
    assert.equal(aiConfig().embedding.model, 'gemini-embedding-001');
    assert.equal(aiConfig().secretKey, 't'.repeat(32));
    assert.equal(aiConfig().questionRetentionDays, 365);
    assert.equal(appConfig().publicRateLimit.ai, 10);
  });

  it('ai: đọc khóa embedding/model/khóa mã hóa; AI_SECRET_KEY ngắn hoặc giới hạn hỏi 0 → lỗi env', () => {
    Object.assign(process.env, { AI_EMBEDDING_API_KEY: ' key ', AI_EMBEDDING_MODEL: 'gemini-embedding-2', AI_SECRET_KEY: 's'.repeat(40), AI_QUESTION_RETENTION_DAYS: '90' });
    assert.equal(aiConfig().embedding.apiKey, 'key');
    assert.equal(aiConfig().embedding.model, 'gemini-embedding-2');
    assert.equal(aiConfig().secretKey, 's'.repeat(40));
    assert.equal(aiConfig().questionRetentionDays, 90);
    for (const days of ['0', '3651', 'abc']) {
      assert.match(invalidFields({ ...BASE, AI_QUESTION_RETENTION_DAYS: days }), /AI_QUESTION_RETENTION_DAYS/, days);
    }
    assert.match(invalidFields({ ...BASE, AI_SECRET_KEY: 'short' }), /AI_SECRET_KEY/);
    assert.equal(invalidFields({ ...BASE, AI_SECRET_KEY: '' }), '', 'để trống như .env.example vẫn khởi động được');
    assert.match(invalidFields({ ...BASE, PUBLIC_AI_RATE_LIMIT: '0' }), /PUBLIC_AI_RATE_LIMIT/);
  });
});
