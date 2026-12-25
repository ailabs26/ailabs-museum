import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Body, Controller, INestApplication, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';

@Controller('echo')
class EchoController {
  @Post()
  echo(@Body() body: { text?: string }) {
    return { length: body.text?.length };
  }
}

@Module({ controllers: [EchoController] })
class EchoModule {}

describe('Giới hạn dung lượng body JSON (100KB mặc định)', () => {
  let app: INestApplication;
  let url: string;
  const post = (body: string) =>
    fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

  before(async () => {
    app = await NestFactory.create(EchoModule, { logger: false });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.listen(0, '127.0.0.1');
    url = `${await app.getUrl()}/echo`;
  });
  after(() => app.close());

  it('body trong giới hạn được nhận; JSON hỏng → 400', async () => {
    assert.equal((await post(JSON.stringify({ text: 'a'.repeat(50_000) }))).status, 201);
    assert.equal((await post('{hỏng')).status, 400);
  });

  // body-parser ném PayloadTooLargeError (http-errors, có `status: 413`), không phải HttpException của Nest.
  it('body quá giới hạn → 413', { todo: 'BUG-03: AllExceptionsFilter trả 500 cho lỗi 413 của body-parser' }, async () => {
    const response = await post(JSON.stringify({ text: 'a'.repeat(150_000) }));
    assert.equal(response.status, 413);
  });
});
