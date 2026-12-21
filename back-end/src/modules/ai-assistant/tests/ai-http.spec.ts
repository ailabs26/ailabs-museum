import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { CanActivate, ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { AllExceptionsFilter } from '../../../common/filters/all-exceptions.filter';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { ResponseInterceptor } from '../../../common/interceptors/response.interceptor';
import { PublicRateLimiter } from '../../../common/rate-limit/public-rate-limiter';
import { AiAdminController } from '../controllers/ai-admin.controller';
import { PublicAiController } from '../controllers/public-ai.controller';
import { AskAiDto, CreateAiProviderDto, UpdateAiSettingsDto } from '../dto/ai.dto';
import { AiAdminService } from '../services/ai-admin.service';
import { AiAssistantService } from '../services/ai-assistant.service';

/** `x-test-user: manager` → xem + sửa; `viewer` → chỉ xem; `editor` → không quyền AI; không gửi → khách. */
class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const mode = req.headers['x-test-user'];
    if (mode === 'manager') req.user = { id: 'u1', permissions: [PERMISSIONS.APIKEY_READ, PERMISSIONS.APIKEY_MANAGE] };
    if (mode === 'viewer') req.user = { id: 'u2', permissions: [PERMISSIONS.APIKEY_READ] };
    if (mode === 'editor') req.user = { id: 'u3', permissions: [PERMISSIONS.EXHIBIT_UPDATE] };
    return true;
  }
}

/** Bỏ khóa `undefined` (DTO class khai báo sẵn mọi thuộc tính). */
const defined = (value: unknown) => Object.fromEntries(Object.entries(value as object).filter(([, v]) => v !== undefined));

describe('AI assistant HTTP', () => {
  let app: INestApplication;
  const calls = { ask: [] as AskAiDto[], create: [] as CreateAiProviderDto[], settings: [] as UpdateAiSettingsDto[], csvQuery: [] as unknown[] };

  before(async () => {
    const limiter = new PublicRateLimiter();
    limiter.limits.ai = 2;
    const moduleRef = await Test.createTestingModule({
      controllers: [PublicAiController, AiAdminController],
      providers: [
        { provide: PublicRateLimiter, useValue: limiter },
        {
          provide: AiAssistantService,
          useValue: {
            publicStatus: () => Promise.resolve({ enabled: true }),
            ask: (dto: AskAiDto) => { calls.ask.push(dto); return Promise.resolve({ status: 'answered', answer: 'A', sources: [] }); },
          },
        },
        {
          provide: AiAdminService,
          useValue: {
            listProviders: () => Promise.resolve([{ id: 'p1', hasApiKey: true, apiKeyLast4: '1234' }]),
            createProvider: (dto: CreateAiProviderDto) => { calls.create.push(dto); return Promise.resolve({ id: 'p2' }); },
            updateSettings: (dto: UpdateAiSettingsDto) => { calls.settings.push(dto); return Promise.resolve({ id: 1, ...dto }); },
            stats: (days: number) => Promise.resolve({ days }),
            exportQuestionsCsv: (query: unknown) => { calls.csvQuery.push(query); return Promise.resolve('\uFEFF"created_at"\r\n'); },
            exportStatsCsv: () => Promise.resolve('\uFEFF"day"\r\n'),
          },
        },
        { provide: APP_GUARD, useClass: TestAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.getHttpAdapter().getInstance().set('trust proxy', true);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  after(async () => {
    await app.close();
  });

  const ask = (body: object, ip: string) => request(app.getHttpServer()).post('/public/ai/ask').set('X-Forwarded-For', ip).send(body);

  it('khách hỏi hợp lệ → 200; câu hỏi được gộp khoảng trắng; có phạm vi trang', async () => {
    const res = await ask({ question: '  Trống   đồng\n là gì? ', locale: 'ja', scope: { type: 'exhibit', id: 'e1' } }, '10.1.0.1');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.answer, 'A');
    assert.equal(calls.ask.at(-1)!.question, 'Trống đồng là gì?');
    assert.deepEqual({ ...calls.ask.at(-1)!.scope }, { type: 'exhibit', id: 'e1' });
  });

  it('câu hỏi rỗng/quá dài, ngôn ngữ lạ, phạm vi sai, trường thừa → 400 và không gọi service', async () => {
    const before = calls.ask.length;
    let i = 0;
    for (const body of [
      { question: ' ' },
      { question: 'x'.repeat(501) },
      { question: 'hợp lệ', locale: 'de' },
      { question: 'hợp lệ', scope: { type: 'room', id: 'r' } },
      { question: 'hợp lệ', extra: 1 },
    ]) {
      const res = await ask(body, `10.2.0.${i++}`);
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    assert.equal(calls.ask.length, before);
  });

  it('vượt giới hạn câu hỏi mỗi phút của một IP → 429 kèm Retry-After', async () => {
    assert.equal((await ask({ question: 'một' }, '10.3.0.1')).status, 200);
    assert.equal((await ask({ question: 'hai' }, '10.3.0.1')).status, 200);
    const blocked = await ask({ question: 'ba' }, '10.3.0.1');
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) >= 1);
  });

  it('trạng thái công khai không cần đăng nhập', async () => {
    const res = await request(app.getHttpServer()).get('/public/ai/status');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { enabled: true });
  });

  it('API quản trị: khách 401/403, thiếu quyền 403; viewer xem được nhưng không sửa được', async () => {
    const server = app.getHttpServer();
    assert.ok([401, 403].includes((await request(server).get('/ai/providers')).status));
    assert.equal((await request(server).get('/ai/providers').set('x-test-user', 'editor')).status, 403);
    assert.equal((await request(server).get('/ai/providers').set('x-test-user', 'viewer')).status, 200);
    const denied = await request(server).post('/ai/providers').set('x-test-user', 'viewer')
      .send({ name: 'x', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'm' });
    assert.equal(denied.status, 403);
    assert.equal(calls.create.length, 0);
  });

  it('thêm nhà cung cấp: base URL không phải http(s), loại lạ, max tokens ngoài khoảng → 400', async () => {
    const server = app.getHttpServer();
    for (const body of [
      { name: 'x', kind: 'openai', baseUrl: 'file:///etc/passwd', model: 'm' },
      { name: 'x', kind: 'anthropic-ish', baseUrl: 'https://a.b', model: 'm' },
      { name: 'x', kind: 'openai', baseUrl: 'https://a.b', model: 'm', maxTokens: 10 },
    ]) {
      assert.equal((await request(server).post('/ai/providers').set('x-test-user', 'manager').send(body)).status, 400, JSON.stringify(body));
    }
    const ok = await request(server).post('/ai/providers').set('x-test-user', 'manager')
      .send({ name: ' Groq ', kind: 'groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama', apiKey: ' gsk_1 ', temperature: 0.5 });
    assert.equal(ok.status, 201);
    assert.equal(calls.create.at(-1)!.name, 'Groq');
    assert.equal(calls.create.at(-1)!.apiKey, 'gsk_1');
  });

  it('cài đặt: ngưỡng ngoài [0,1] → 400; null cho lời dặn thêm hợp lệ', async () => {
    const server = app.getHttpServer();
    assert.equal((await request(server).patch('/ai/settings').set('x-test-user', 'manager').send({ minScore: 1.5 })).status, 400);
    const res = await request(server).patch('/ai/settings').set('x-test-user', 'manager').send({ enabled: true, extraInstructions: null, topK: 4 });
    assert.equal(res.status, 200);
    assert.deepEqual(defined(calls.settings.at(-1)), { enabled: true, extraInstructions: null, topK: 4 });
  });

  it('thống kê: days ép kiểu số, ngoài khoảng → 400', async () => {
    const server = app.getHttpServer();
    assert.deepEqual((await request(server).get('/ai/stats?days=7').set('x-test-user', 'viewer')).body.data, { days: 7 });
    assert.equal((await request(server).get('/ai/stats?days=0').set('x-test-user', 'viewer')).status, 400);
  });

  it('xuất CSV câu hỏi/thống kê: file đính kèm text/csv, không bọc ApiResponse, lọc ngày sai → 400', async () => {
    const server = app.getHttpServer();
    const res = await request(server).get('/ai/questions/export?status=answered&from=2026-12-01').set('x-test-user', 'viewer');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /text\/csv/);
    assert.match(res.headers['content-disposition'], /attachment; filename="ai-questions-\d{8}-\d{4}\.csv"/);
    assert.equal(res.text, '\uFEFF"created_at"\r\n');
    assert.deepEqual(defined(calls.csvQuery.at(-1)), { status: 'answered', from: '2026-12-01' });
    assert.match((await request(server).get('/ai/stats/export').set('x-test-user', 'viewer')).headers['content-disposition'], /ai-stats-/);
    assert.equal((await request(server).get('/ai/questions/export?from=21-12-2026').set('x-test-user', 'viewer')).status, 400);
  });
});
