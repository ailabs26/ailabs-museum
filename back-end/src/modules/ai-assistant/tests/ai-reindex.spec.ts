import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException, ExecutionContext, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom, of, throwError } from 'rxjs';
import { AiContentChangeInterceptor, isContentChange } from '../services/ai-content-change.interceptor';
import type { AiIndexService } from '../services/ai-index.service';
import { AiReindexScheduler } from '../services/ai-reindex.scheduler';
import type { EmbeddingClient } from '../services/embedding.client';

Logger.overrideLogger(false);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function schedulerWith(rebuild: () => Promise<unknown>, configured = true) {
  const index = { rebuild } as unknown as AiIndexService;
  const scheduler = new AiReindexScheduler(index, { configured } as EmbeddingClient);
  scheduler.delayMs = 10;
  return scheduler;
}

describe('isContentChange', () => {
  const yes = [
    ['POST', '/api/admin/exhibits'],
    ['PATCH', '/api/admin/exhibits/abc?x=1'],
    ['DELETE', '/api/admin/rooms/r1'],
    ['POST', '/api/admin/exhibits/bulk-delete'],
    ['POST', '/api/exhibits/e1/hide'],
    ['POST', '/api/posts'],
    ['POST', '/api/posts/p1/publish'],
    ['POST', '/api/posts/p1/unpublish'],
    ['POST', '/api/revisions/v1/publish'],
    ['PATCH', '/api/translations/t1'],
  ];
  const no = [
    ['GET', '/api/admin/exhibits'],
    ['POST', '/api/post-comments/c1/approve'],
    ['POST', '/api/admin/media/upload'],
    ['POST', '/api/revisions/v1/reject'],
    ['POST', '/api/public/ai/ask'],
    ['POST', '/api/public/posts/slug/like'],
    ['POST', '/apix/posts'],
  ];
  it('nhận các thao tác ghi vào hiện vật/phòng/bài viết/bản sửa đổi/bản dịch', () => {
    for (const [method, url] of yes) assert.equal(isContentChange(method, url, 'api'), true, `${method} ${url}`);
  });
  it('bỏ qua GET, bình luận, media, từ chối bản sửa đổi, route công khai', () => {
    for (const [method, url] of no) assert.equal(isContentChange(method, url, 'api'), false, `${method} ${url}`);
  });
  it('tôn trọng tiền tố API cấu hình', () => {
    assert.equal(isContentChange('POST', '/v2/api/posts', '/v2/api/'), true);
    assert.equal(isContentChange('POST', '/api/posts', 'v2/api'), false);
  });
});

describe('AiReindexScheduler', () => {
  it('gộp nhiều lần lưu liên tiếp thành một lượt lập chỉ mục', async () => {
    let calls = 0;
    const scheduler = schedulerWith(() => { calls += 1; return Promise.resolve({ embedded: 1, removed: 0 }); });
    scheduler.schedule();
    scheduler.schedule();
    scheduler.schedule();
    assert.equal(scheduler.pending, true);
    await wait(40);
    assert.equal(calls, 1);
    assert.equal(scheduler.pending, false);
  });

  it('chưa cấu hình khóa embedding → không hẹn', () => {
    const scheduler = schedulerWith(() => Promise.resolve({}), false);
    scheduler.schedule();
    assert.equal(scheduler.pending, false);
  });

  it('đang có lượt khác chạy (409) → hẹn lại; lỗi khác chỉ ghi log', async () => {
    const conflicted = schedulerWith(() => Promise.reject(new ConflictException('busy')));
    await conflicted.run();
    assert.equal(conflicted.pending, true);
    conflicted.onModuleDestroy();
    assert.equal(conflicted.pending, false);

    const failing = schedulerWith(() => Promise.reject(new Error('429 quota')));
    await failing.run();
    assert.equal(failing.pending, false);
  });
});

describe('AiContentChangeInterceptor', () => {
  const contextFor = (method: string, url: string) =>
    ({ getType: () => 'http', switchToHttp: () => ({ getRequest: () => ({ method, originalUrl: url, url }) }) }) as unknown as ExecutionContext;

  function interceptor() {
    let scheduled = 0;
    const scheduler = { schedule: () => { scheduled += 1; } } as unknown as AiReindexScheduler;
    const config = new ConfigService({ app: { apiPrefix: 'api' } });
    return { interceptor: new AiContentChangeInterceptor(scheduler, config), count: () => scheduled };
  }

  it('lưu nội dung thành công → hẹn lập chỉ mục', async () => {
    const { interceptor: it2, count } = interceptor();
    await lastValueFrom(it2.intercept(contextFor('PATCH', '/api/posts/p1'), { handle: () => of({ ok: true }) }));
    assert.equal(count(), 1);
  });

  it('handler lỗi hoặc route không liên quan → không hẹn', async () => {
    const { interceptor: it2, count } = interceptor();
    await assert.rejects(lastValueFrom(it2.intercept(contextFor('PATCH', '/api/posts/p1'), { handle: () => throwError(() => new Error('403')) })));
    await lastValueFrom(it2.intercept(contextFor('GET', '/api/posts'), { handle: () => of([]) }));
    await lastValueFrom(it2.intercept(contextFor('POST', '/api/post-comments/c1/approve'), { handle: () => of({}) }));
    assert.equal(count(), 0);
  });
});
