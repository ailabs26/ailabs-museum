import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AllExceptionsFilter } from '../../../common/filters/all-exceptions.filter';
import { ResponseInterceptor } from '../../../common/interceptors/response.interceptor';
import { PublicRateLimitGuard } from '../../../common/rate-limit/public-rate-limit.guard';
import { PublicExhibitsController } from '../controllers/public-exhibits.controller';
import { PublicSitemapController } from '../controllers/public-sitemap.controller';
import { ExhibitsService } from '../services/exhibits.service';

const ID = 'a1111111-1111-4111-8111-111111111111';
const HIDDEN = 'b1111111-1111-4111-8111-111111111111';

describe('Public exhibits & sitemap HTTP', () => {
  let app: INestApplication;
  const lookups: string[] = [];

  before(async () => {
    const service = {
      publicLocation: (id: string) => {
        lookups.push(id);
        return id === ID ? Promise.resolve({ exhibitId: ID, roomSlug: 'phong-dong' }) : Promise.reject(new NotFoundException('Không tìm thấy'));
      },
      sitemapXml: (origin: string) => Promise.resolve(`<?xml version="1.0"?><urlset><loc>${origin}/bộ-sưu-tập</loc></urlset>`),
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [PublicExhibitsController, PublicSitemapController],
      providers: [
        { provide: ExhibitsService, useValue: service },
        { provide: ConfigService, useValue: new ConfigService({ app: { frontendOrigin: 'https://aura.test' } }) },
      ],
    }).overrideGuard(PublicRateLimitGuard).useValue({ canActivate: () => true }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });
  after(() => app?.close());

  it('GET /public/exhibits/:id/location: bọc envelope, không cache', async () => {
    const response = await request(app.getHttpServer()).get(`/public/exhibits/${ID}/location`).expect(200);
    assert.deepEqual(response.body.data, { exhibitId: ID, roomSlug: 'phong-dong' });
    assert.equal(response.headers['cache-control'], 'no-cache');
  });

  it('hiện vật không công khai → 404; id không phải UUID → 400 và không chạm service', async () => {
    const missing = await request(app.getHttpServer()).get(`/public/exhibits/${HIDDEN}/location`).expect(404);
    assert.equal(missing.body.success, false);
    const before = lookups.length;
    await request(app.getHttpServer()).get('/public/exhibits/not-a-uuid/location').expect(400);
    assert.equal(lookups.length, before);
  });

  it('GET /public/sitemap.xml: XML thô UTF-8 (không bọc JSON), dùng FRONTEND_ORIGIN, cache 1 giờ', async () => {
    const response = await request(app.getHttpServer()).get('/public/sitemap.xml').buffer(true)
      .parse((res, done) => { const chunks: Buffer[] = []; res.on('data', (c: Buffer) => chunks.push(c)); res.on('end', () => done(null, Buffer.concat(chunks).toString('utf8'))); })
      .expect(200);
    assert.match(response.headers['content-type'], /^application\/xml; charset=utf-8/);
    assert.equal(response.headers['cache-control'], 'public, max-age=3600');
    assert.ok(String(response.body).startsWith('<?xml'));
    assert.ok(String(response.body).includes('<loc>https://aura.test/bộ-sưu-tập</loc>'));
  });
});
