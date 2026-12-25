import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { CanActivate, ConflictException, ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { AllExceptionsFilter } from '../../../common/filters/all-exceptions.filter';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { ResponseInterceptor } from '../../../common/interceptors/response.interceptor';
import { PublicRateLimiter } from '../../../common/rate-limit/public-rate-limiter';
import { AuditService, RecordAuditInput } from '../../audit/services/audit.service';
import { NewsletterController } from '../controllers/newsletter.controller';
import { PublicNewsletterController } from '../controllers/public-newsletter.controller';
import { SubscribeNewsletterDto } from '../dto/newsletter.dto';
import { NewsletterService } from '../services/newsletter.service';

/** `x-test-user: publisher` → có quyền xuất bản; `editor` → không có; không gửi → khách (route @Public vẫn qua). */
class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const mode = req.headers['x-test-user'];
    if (mode === 'publisher') req.user = { id: 'u1', permissions: [PERMISSIONS.REVISION_PUBLISH] };
    if (mode === 'editor') req.user = { id: 'u2', permissions: [PERMISSIONS.EXHIBIT_UPDATE] };
    return true;
  }
}

describe('Newsletter HTTP', () => {
  let app: INestApplication;
  let digestBusy = false;
  const audited: RecordAuditInput[] = [];
  const calls: { subscribe: SubscribeNewsletterDto[]; confirm: string[]; digest: number } = { subscribe: [], confirm: [], digest: 0 };

  before(async () => {
    const limiter = new PublicRateLimiter();
    limiter.limits.newsletter = 2;
    const moduleRef = await Test.createTestingModule({
      controllers: [PublicNewsletterController, NewsletterController],
      providers: [
        { provide: PublicRateLimiter, useValue: limiter },
        { provide: AuditService, useValue: { recordSafely: async (input: RecordAuditInput) => void audited.push(input) } },
        {
          provide: NewsletterService,
          useValue: {
            subscribe: (dto: SubscribeNewsletterDto) => { calls.subscribe.push(dto); return Promise.resolve({ status: 'pending_confirmation' }); },
            confirm: (token: string) => { calls.confirm.push(token); return Promise.resolve({ status: 'confirmed' }); },
            unsubscribe: () => Promise.resolve({ status: 'unsubscribed' }),
            stats: () => Promise.resolve({ activeSubscribers: 1, pendingSubscribers: 0, newExhibits: 2, mailLive: false }),
            sendDigest: () => {
              if (digestBusy) return Promise.reject(new ConflictException('Bản tin đang được gửi, vui lòng đợi'));
              calls.digest += 1; return Promise.resolve({ exhibits: 2, recipients: 1, failed: 0 });
            },
          },
        },
        { provide: APP_GUARD, useClass: TestAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    // Tin X-Forwarded-For để mỗi test dùng IP riêng (bộ đếm rate-limit không lẫn giữa các test).
    app.getHttpAdapter().getInstance().set('trust proxy', true);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  after(async () => {
    await app.close();
  });

  const subscribe = (body: object, ip: string) =>
    request(app.getHttpServer()).post('/public/newsletter/subscribe').set('X-Forwarded-For', ip).send(body);

  it('đăng ký hợp lệ → 202, email đã chuẩn hóa trước khi vào service', async () => {
    const res = await subscribe({ email: '  Khach@Example.COM ', locale: 'en', consent: true, website: '' }, '10.0.0.1');
    assert.equal(res.status, 202);
    assert.equal(res.body.data.status, 'pending_confirmation');
    assert.equal(calls.subscribe.at(-1)!.email, 'khach@example.com');
  });

  it('email sai, thiếu đồng ý, ngôn ngữ lạ, trường thừa → 400 và không gọi service', async () => {
    const before = calls.subscribe.length;
    let i = 0;
    for (const body of [
      { email: 'khong-phai-email', consent: true },
      { email: 'a@b.vn', consent: false },
      { email: 'a@b.vn' },
      { email: 'a@b.vn', consent: true, locale: 'fr' },
      { email: 'a@b.vn', consent: true, admin: true },
    ]) {
      const res = await subscribe(body, `10.1.0.${(i += 1)}`);
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    assert.equal(calls.subscribe.length, before);
  });

  it('vượt giới hạn đăng ký của một IP → 429 kèm Retry-After; route xác nhận dùng bucket riêng', async () => {
    const ip = '10.0.0.99';
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await subscribe({ email: `x${i}@b.vn`, consent: true }, ip)).status);
    assert.deepEqual(statuses, [202, 202, 429]);
    assert.equal((await subscribe({ email: 'z@b.vn', consent: true }, '10.0.0.100')).status, 202, 'IP khác không bị ảnh hưởng');
    const limited = await subscribe({ email: 'y@b.vn', consent: true }, ip);
    assert.ok(limited.headers['retry-after']);
    const confirm = await request(app.getHttpServer()).post('/public/newsletter/confirm').set('X-Forwarded-For', ip).send({ token: 'a'.repeat(43) });
    assert.equal(confirm.status, 200);
  });

  it('token xác nhận/hủy quá ngắn → 400', async () => {
    const res = await request(app.getHttpServer()).post('/public/newsletter/unsubscribe').send({ token: 'abc' });
    assert.equal(res.status, 400);
  });

  it('CMS: cần quyền revision:publish để xem số liệu và gửi bản tin', async () => {
    const forbidden = await request(app.getHttpServer()).post('/newsletter/digest/send').set('x-test-user', 'editor');
    assert.equal(forbidden.status, 403);
    assert.equal(calls.digest, 0);
    assert.equal(audited.length, 0);

    const stats = await request(app.getHttpServer()).get('/newsletter/stats').set('x-test-user', 'publisher');
    assert.equal(stats.status, 200);
    assert.equal(stats.body.data.newExhibits, 2);
    const sent = await request(app.getHttpServer()).post('/newsletter/digest/send').set('x-test-user', 'publisher');
    assert.equal(sent.status, 200);
    assert.deepEqual(sent.body.data, { exhibits: 2, recipients: 1, failed: 0 });
  });

  it('gửi tay thành công → một dòng nhật ký có người gửi và kết quả; đang gửi dở (409) → không ghi', async () => {
    audited.length = 0;
    const send = () => request(app.getHttpServer()).post('/newsletter/digest/send').set('x-test-user', 'publisher').set('X-Request-Id', 'req-digest');
    assert.equal((await send()).status, 200);
    assert.equal(audited.length, 1);
    const { actorId, action, resourceType, resourceId, reason, requestId } = audited[0];
    assert.deepEqual({ actorId, action, resourceType, resourceId, requestId }, {
      actorId: 'u1', action: 'newsletter.digest_send', resourceType: 'newsletter', resourceId: null, requestId: 'req-digest',
    });
    assert.deepEqual(JSON.parse(reason!), { exhibits: 2, recipients: 1, failed: 0 });

    digestBusy = true;
    try {
      assert.equal((await send()).status, 409);
      assert.equal(audited.length, 1);
    } finally {
      digestBusy = false;
    }
  });
});
