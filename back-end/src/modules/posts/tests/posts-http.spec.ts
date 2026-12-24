import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import { PERMISSIONS_KEY } from '../../../common/decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator';
import { AllExceptionsFilter } from '../../../common/filters/all-exceptions.filter';
import { ResponseInterceptor } from '../../../common/interceptors/response.interceptor';
import { PublicRateLimiter } from '../../../common/rate-limit/public-rate-limiter';
import { PostCommentsController } from '../controllers/post-comments.controller';
import { PostsController } from '../controllers/posts.controller';
import { PublicPostsController } from '../controllers/public-posts.controller';
import { PostCommentsService } from '../services/post-comments.service';
import { PostsService } from '../services/posts.service';
import { PublicPostsService } from '../services/public-posts.service';

const ID = 'a1111111-1111-4111-8111-111111111111';
const VISITOR = 'visitor-0123456789abcdef';

async function makeApp(
  publicMock: Partial<PublicPostsService>, adminMock: Partial<PostsService> = {}, limiter = new PublicRateLimiter(),
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [PostsController, PostCommentsController, PublicPostsController],
    providers: [
      { provide: PublicRateLimiter, useValue: limiter },
      { provide: PostsService, useValue: adminMock },
      { provide: PostCommentsService, useValue: {} },
      { provide: PublicPostsService, useValue: publicMock },
    ],
  })
    .overrideGuard(ThrottlerGuard)
    .useValue({ canActivate: () => true })
    .compile();
  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  return app;
}

describe('Posts HTTP', () => {
  const apps: INestApplication[] = [];
  after(async () => { await Promise.all(apps.map((a) => a.close())); });

  it('mọi route CMS đều đòi quyền post:*/comment:moderate; route khách là public', () => {
    const permissionsOf = (proto: object) => Object.getOwnPropertyNames(proto)
      .filter((name) => name !== 'constructor')
      .map((name) => [name, Reflect.getMetadata(PERMISSIONS_KEY, (proto as Record<string, unknown>)[name] as object)] as const);
    for (const [name, required] of permissionsOf(PostsController.prototype)) {
      assert.ok(Array.isArray(required) && required.length === 1 && String(required[0]).startsWith('post:'), `PostsController.${name}`);
    }
    for (const [name, required] of permissionsOf(PostCommentsController.prototype)) {
      assert.deepEqual(required, [PERMISSIONS.COMMENT_MODERATE], `PostCommentsController.${name}`);
    }
    assert.equal(Reflect.getMetadata(IS_PUBLIC_KEY, PublicPostsController), true);
    assert.deepEqual(Reflect.getMetadata(PERMISSIONS_KEY, PostsController.prototype.publish), [PERMISSIONS.POST_PUBLISH]);
    assert.deepEqual(Reflect.getMetadata(PERMISSIONS_KEY, PostsController.prototype.submit), [PERMISSIONS.POST_SUBMIT]);
  });

  it('khách: đọc bài, tim (200), mã thiết bị sai → 400, slug lạ → 400', async () => {
    const calls: unknown[][] = [];
    const app = await makeApp({
      get: async (slug, visitorId) => { calls.push(['get', slug, visitorId]); return { slug } as never; },
      toggleLike: async (slug, visitorId) => { calls.push(['like', slug, visitorId]); return { liked: true, likeCount: 1 }; },
    });
    apps.push(app);
    const server = app.getHttpServer();

    await request(server).get(`/public/posts/trong-dong?visitorId=${VISITOR}`).expect(200);
    const like = await request(server).post('/public/posts/trong-dong/like').send({ visitorId: VISITOR }).expect(200);
    assert.deepEqual(like.body.data, { liked: true, likeCount: 1 });
    await request(server).post('/public/posts/trong-dong/like').send({ visitorId: 'x' }).expect(400);
    await request(server).get('/public/posts/Bad%20Slug').expect(400);
    await request(server).get('/public/posts/trong-dong?visitorId=<script>').expect(400);
    assert.deepEqual(calls, [['get', 'trong-dong', VISITOR], ['like', 'trong-dong', VISITOR]]);
  });

  it('khách: danh sách, chi tiết và bình luận dùng chung trần đọc theo IP → vượt thì 429 kèm Retry-After', async () => {
    const limiter = new PublicRateLimiter();
    limiter.limits.api = 3;
    let reads = 0;
    const read = async () => { reads += 1; return { items: [], total: 0, page: 1, pageSize: 20 } as never; };
    const app = await makeApp({ list: read, get: read, listComments: read }, {}, limiter);
    apps.push(app);
    const server = app.getHttpServer();
    const paths = ['/public/posts', '/public/posts/trong-dong', '/public/posts/trong-dong/comments'];

    for (const path of paths) await request(server).get(path).expect(200);
    for (const path of paths) {
      const limited = await request(server).get(path).expect(429);
      assert.ok(Number(limited.headers['retry-after']) >= 1, path);
    }
    assert.equal(reads, 3, 'request bị chặn không chạm tới service');
  });

  it('khách: bình luận cần tên + nội dung; trường lạ bị từ chối', async () => {
    const app = await makeApp({ comment: async () => ({ status: 'pending' }) as never });
    apps.push(app);
    const server = app.getHttpServer();
    const ok = { visitorId: VISITOR, authorName: 'An', body: 'Hay' };
    const res = await request(server).post('/public/posts/trong-dong/comments').send(ok).expect(201);
    assert.equal(res.body.data.status, 'pending');
    await request(server).post('/public/posts/trong-dong/comments').send({ ...ok, body: '   ' }).expect(400);
    await request(server).post('/public/posts/trong-dong/comments').send({ ...ok, authorName: '' }).expect(400);
    await request(server).post('/public/posts/trong-dong/comments').send({ ...ok, status: 'approved' }).expect(400);
    await request(server).post('/public/posts/trong-dong/comments').send({ ...ok, body: 'x'.repeat(2001) }).expect(400);
  });

  it('CMS: tạo bài kiểm tra tiêu đề, slug, ảnh bìa', async () => {
    const app = await makeApp({}, { create: async () => ({ id: ID }) as never });
    apps.push(app);
    const server = app.getHttpServer();
    await request(server).post('/posts').send({ title: 'Bài mới', content: { type: 'doc', content: [] } }).expect(201);
    await request(server).post('/posts').send({ title: '  ' }).expect(400);
    await request(server).post('/posts').send({ title: 'A', slug: 'Có Dấu' }).expect(400);
    await request(server).post('/posts').send({ title: 'A', coverMediaId: 'not-a-uuid' }).expect(400);
    await request(server).post('/posts').send({ title: 'A', content: '<p>html</p>' }).expect(400);
  });
});
