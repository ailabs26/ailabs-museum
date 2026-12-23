import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { reportsConfig } from '../../config/reports.config';
import { ContentReportsModule } from '../../modules/content-reports/content-reports.module';
import { PublicReportsController } from '../../modules/content-reports/controllers/public-reports.controller';
import { ContentReportsService } from '../../modules/content-reports/services/content-reports.service';
import { PublicPostsController } from '../../modules/posts/controllers/public-posts.controller';
import { PostsModule, PUBLIC_POST_WRITE_LIMIT } from '../../modules/posts/posts.module';
import { PublicPostsService } from '../../modules/posts/services/public-posts.service';

/** Lấy đúng cấu hình ThrottlerModule mà module thật đang khai báo (không chép lại số). */
const throttlerOf = (target: object) =>
  (Reflect.getMetadata('imports', target) as { module?: unknown }[]).filter((item) => item.module === ThrottlerModule) as never[];

@Module({
  imports: throttlerOf(ContentReportsModule),
  controllers: [PublicReportsController],
  providers: [{ provide: ContentReportsService, useValue: {} }],
})
class ReportsHttpModule {}

@Module({
  imports: throttlerOf(PostsModule),
  controllers: [PublicPostsController],
  providers: [{ provide: PublicPostsService, useValue: {} }],
})
class PostsHttpModule {}

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [reportsConfig] }), ReportsHttpModule, PostsHttpModule],
})
class BothModules {}

/**
 * Mỗi module tự đăng ký ThrottlerModule (@Global), nên chỉ lộ lỗi khi hai module chạy cùng một ứng dụng như thật.
 * Body sai → 400, nhưng guard giới hạn chạy trước nên header vẫn cho biết giới hạn đang áp dụng.
 */
describe('Giới hạn lượt ghi công khai khi nhiều module cùng chạy', () => {
  let app: INestApplication;
  let url: string;
  const limitOf = async (path: string) => {
    const response = await fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(response.status, 400);
    return Number(response.headers.get('x-ratelimit-limit'));
  };

  before(async () => {
    delete process.env.PUBLIC_REPORT_RATE_LIMIT;
    app = await NestFactory.create(BothModules, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });
  after(() => app.close());

  it('báo cáo 5 lượt/phút, thả tim và bình luận 30 lượt/phút', { todo: 'BUG-04: hai lần ThrottlerModule.forRoot đè cấu hình của nhau' }, async () => {
    assert.deepEqual(
      {
        report: await limitOf('/public/reports'),
        like: await limitOf('/public/posts/bai-viet/like'),
        comment: await limitOf('/public/posts/bai-viet/comments'),
      },
      { report: 5, like: PUBLIC_POST_WRITE_LIMIT, comment: PUBLIC_POST_WRITE_LIMIT },
    );
  });
});
