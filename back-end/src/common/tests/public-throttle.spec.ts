import 'reflect-metadata';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { after, describe, it } from 'node:test';
import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { reportsConfig } from '../../config/reports.config';
import { PublicReportsController } from '../../modules/content-reports/controllers/public-reports.controller';
import { ContentReportsService } from '../../modules/content-reports/services/content-reports.service';
import { PUBLIC_POST_WRITE_LIMIT, PublicPostsController } from '../../modules/posts/controllers/public-posts.controller';
import { PublicPostsService } from '../../modules/posts/services/public-posts.service';
import { PUBLIC_WRITE_THROTTLED_MESSAGE, PublicThrottlerModule } from '../rate-limit/public-throttle';

const SRC = join(__dirname, '..', '..');
const VISITOR = 'abcdef01-2345-4678-9abc-def012345678';
const EXHIBIT_ID = 'e1111111-1111-4111-8111-111111111111';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'tests' ? [] : sourceFiles(path);
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

// Hai phân hệ tách riêng như ContentReportsModule và PostsModule, dịch vụ giả để không cần database.
@Module({
  controllers: [PublicReportsController],
  providers: [{ provide: ContentReportsService, useValue: { create: async () => ({ id: 'r', status: 'open' }) } }],
})
class ReportsFeature {}

@Module({
  controllers: [PublicPostsController],
  providers: [{ provide: PublicPostsService, useValue: { toggleLike: async () => ({ liked: true, likeCount: 1 }), view: async () => ({}) } }],
})
class PostsFeature {}

describe('Giới hạn ghi công khai (issue #377)', () => {
  let app: INestApplication;
  after(async () => app?.close());

  it('ThrottlerModule chỉ được đăng ký một lần trong mã nguồn, ở PublicThrottlerModule', () => {
    const registrations = sourceFiles(SRC)
      .filter((file) => /ThrottlerModule\.forRoot(Async)?\(/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file));
    assert.deepEqual(registrations, [join('common', 'rate-limit', 'public-throttle.ts')]);
    assert.match(readFileSync(join(SRC, 'app.module.ts'), 'utf8'), /^\s+PublicThrottlerModule,$/m);
  });

  it('báo cáo bị chặn ở lượt thứ 6, còn tim được 30 lượt mỗi phút', async () => {
    const previous = process.env.PUBLIC_REPORT_RATE_LIMIT;
    delete process.env.PUBLIC_REPORT_RATE_LIMIT;
    try {
      const moduleRef = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [reportsConfig] }),
          PublicThrottlerModule,
          ReportsFeature,
          PostsFeature,
        ],
      }).compile();
      app = moduleRef.createNestApplication();
      app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
      await app.init();
    } finally {
      if (previous === undefined) delete process.env.PUBLIC_REPORT_RATE_LIMIT;
      else process.env.PUBLIC_REPORT_RATE_LIMIT = previous;
    }
    const server = app.getHttpServer();
    const report = () => request(server).post('/public/reports').send({ exhibitId: EXHIBIT_ID, category: 'wrong_info', message: 'Sai niên đại' });
    const like = () => request(server).post('/public/posts/trong-dong/like').send({ visitorId: VISITOR });

    for (let i = 1; i <= 5; i++) {
      const res = await report().expect(201);
      assert.equal(res.headers['x-ratelimit-limit'], '5');
    }
    // Khách thấy thẳng câu này trên form, không được lộ tên lỗi của thư viện (issue #386).
    assert.equal((await report().expect(429)).body.message, PUBLIC_WRITE_THROTTLED_MESSAGE);

    for (let i = 1; i <= PUBLIC_POST_WRITE_LIMIT; i++) {
      const res = await like().expect(200);
      assert.equal(res.headers['x-ratelimit-limit'], String(PUBLIC_POST_WRITE_LIMIT));
    }
    assert.equal((await like().expect(429)).body.message, PUBLIC_WRITE_THROTTLED_MESSAGE);
    // Mỗi route đếm riêng: hết lượt tim không chặn lượt đọc.
    await request(server).post('/public/posts/trong-dong/view').expect(200);
  });
});
