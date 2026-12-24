import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
import { scopedJsonParser } from '../middleware/scoped-json-parser.middleware';

@Controller()
class ProbeController {
  @Post('auth/login')
  login(@Body() body: unknown) { return { body }; }

  @Post('posts')
  save(@Body() body: { content?: string }) { return { length: body.content?.length ?? 0 }; }
}

// Issue #376: lỗi của bộ đọc body (quá lớn, JSON hỏng) phải ra 4xx, không phải 500.
describe('Lỗi đọc body qua AllExceptionsFilter (main.ts)', () => {
  let app: INestApplication;

  before(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [ProbeController] }).compile();
    app = moduleRef.createNestApplication();
    app.use('/posts', scopedJsonParser({ limit: '1mb' }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });
  after(async () => { await app?.close(); });

  it('body trên 100 KB gửi tới đăng nhập → 413 kèm thông báo dễ hiểu', async () => {
    const { body } = await request(app.getHttpServer()).post('/auth/login')
      .send({ email: 'a@example.test', password: 'x'.repeat(200_000) }).expect(413);
    assert.deepEqual(body, { success: false, data: null, message: 'Nội dung gửi lên quá lớn' });
  });

  it('bài viết trên 1 MB → 413', async () => {
    const { body } = await request(app.getHttpServer()).post('/posts').send({ content: 'x'.repeat(1_100_000) }).expect(413);
    assert.equal(body.message, 'Nội dung gửi lên quá lớn');
  });

  it('JSON hỏng vẫn → 400 (đã đúng trước #376, giữ nguyên)', async () => {
    await request(app.getHttpServer()).post('/auth/login')
      .set('Content-Type', 'application/json').send('{"email": ').expect(400);
  });

  it('body hợp lệ vẫn qua bình thường', async () => {
    await request(app.getHttpServer()).post('/posts').send({ content: 'x'.repeat(200_000) }).expect(201);
  });
});
