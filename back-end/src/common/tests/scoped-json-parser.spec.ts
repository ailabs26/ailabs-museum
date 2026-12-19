import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { scopedJsonParser } from '../middleware/scoped-json-parser.middleware';

@Controller()
class ProbeController {
  @Post('auth/login')
  login(@Body() body: unknown) { return { body }; }

  @Post('posts')
  save(@Body() body: { content?: string }) { return { length: body.content?.length ?? 0 }; }
}

describe('Parser JSON riêng cho /posts (main.ts)', () => {
  let app: INestApplication;

  before(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [ProbeController] }).compile();
    app = moduleRef.createNestApplication();
    // Như main.ts: gắn trước init(), đúng lúc Nest quyết định có tự gắn parser JSON toàn cục hay không.
    app.use('/posts', scopedJsonParser({ limit: '1mb' }));
    await app.init();
  });
  after(async () => { await app?.close(); });

  it('API khác vẫn đọc được body JSON (đăng nhập không nhận body rỗng)', async () => {
    const { body } = await request(app.getHttpServer()).post('/auth/login')
      .send({ email: 'smoke@example.test', password: 'mat-khau-thu' }).expect(201);
    assert.deepEqual(body, { body: { email: 'smoke@example.test', password: 'mat-khau-thu' } });
  });

  it('chỉ /posts nhận body tới 1 MB; API khác giữ giới hạn mặc định 100 KB', async () => {
    const large = { content: 'x'.repeat(200_000) };
    const { body } = await request(app.getHttpServer()).post('/posts').send(large).expect(201);
    assert.equal(body.length, 200_000);
    await request(app.getHttpServer()).post('/auth/login').send(large).expect(413);
  });
});
