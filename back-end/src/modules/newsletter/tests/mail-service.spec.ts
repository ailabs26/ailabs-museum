import 'reflect-metadata';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { ConsoleLogger, Logger, type LoggerService } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mailConfig } from '../../../config/mail.config';
import { MailService } from '../services/mail.service';
import { buildConfirmEmail, buildDigestEmail } from '../services/newsletter-templates';

const ENV_KEYS = ['NODE_ENV', 'MAIL_LOG_PREVIEW', 'SMTP_HOST'];
const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const EMAIL = 'khach@example.com';
const ORIGIN = 'https://museum.example';
const MAILS = {
  'xác nhận': buildConfirmEmail(EMAIL, 'vi', ORIGIN, 'token-xac-nhan'),
  'bản tin': buildDigestEmail(EMAIL, 'vi', ORIGIN, 'token-huy', [{ slug: 's', name: 'P', exhibits: [{ id: 'e1', name: 'X' }] }]),
};

describe('MailService khi chưa cấu hình SMTP', () => {
  let logs: string[];

  beforeEach(() => {
    for (const key of ENV_KEYS) delete process.env[key];
    logs = [];
    const capture = (...args: unknown[]) => { logs.push(args.map(String).join(' ')); };
    const logger: LoggerService = { log: capture, warn: capture, error: capture, debug: capture, verbose: capture };
    Logger.overrideLogger(logger);
  });

  afterEach(() => {
    Logger.overrideLogger(new ConsoleLogger());
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  const createService = () => new MailService(new ConfigService({ mail: mailConfig() }));

  for (const [kind, message] of Object.entries(MAILS)) {
    it(`production: mail ${kind} bị từ chối, log và lỗi không lộ email, token hay link dù bật MAIL_LOG_PREVIEW`, async () => {
      process.env.NODE_ENV = 'production';
      process.env.MAIL_LOG_PREVIEW = 'true';
      const service = createService();
      assert.equal(service.canSend, false);
      await assert.rejects(service.send(message), (error: Error) => {
        assert.doesNotMatch([...logs, error.stack].join('\n'), /khach@example\.com|token-|museum\.example/);
        return true;
      });
    });

    it(`dev bật MAIL_LOG_PREVIEW: mail ${kind} được in ra log`, async () => {
      process.env.MAIL_LOG_PREVIEW = 'true';
      const service = createService();
      assert.equal(service.canSend, true);
      assert.equal(service.isLive, false);
      await service.send(message);
      assert.match(logs.join('\n'), /khach@example\.com[\s\S]*token-/);
    });
  }

  it('dev không bật MAIL_LOG_PREVIEW: không gửi, không ghi log', async () => {
    const service = createService();
    assert.equal(service.canSend, false);
    await assert.rejects(service.send(MAILS['xác nhận']));
    assert.deepEqual(logs, []);
  });
});
