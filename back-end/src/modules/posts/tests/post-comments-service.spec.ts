import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NotFoundException } from '@nestjs/common';
import type { TransactionManager } from '../../../common/database/transaction.manager';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { PostComment, PostCommentStatus } from '../entities/post-comment.entity';
import type { PostCommentsRepository } from '../repositories/post-comments.repository';
import { PostCommentsService } from '../services/post-comments.service';

const ACTOR = { id: 'mod-1', displayName: 'Kiểm duyệt viên', email: 'mod@example.test' } as unknown as AuthUser;

function comment(overrides: Partial<PostComment> = {}): PostComment {
  return Object.assign(new PostComment(), {
    id: 'c1',
    postId: 'p1',
    post: { id: 'p1', slug: 'gom-chu-dau', title: 'Gốm Chu Đậu', content: { secret: true } },
    authorName: 'Khách',
    body: 'Bài hay',
    status: PostCommentStatus.PENDING,
    visitorHash: 'f'.repeat(64),
    moderatedById: null,
    moderatedBy: null,
    moderatedAt: null,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  });
}

/** `calls` ghi thứ tự thao tác và manager đã dùng, để kiểm tra mọi ghi nằm trong cùng transaction. */
function fixture(stored: PostComment | null, options: { failRefresh?: boolean } = {}) {
  const calls: string[] = [];
  const em = { tag: 'tx' };
  const tagOf = (manager: unknown) => (manager === em ? 'tx' : 'ngoài-tx');
  const repo = {
    findById: (id: string, relations: string[]) => {
      calls.push(`find:${id}:${relations.join()}`);
      return Promise.resolve(stored);
    },
    save: (entity: PostComment, manager: unknown) => {
      calls.push(`save:${entity.status}:${tagOf(manager)}`);
      return Promise.resolve(entity);
    },
    remove: (entity: PostComment, manager: unknown) => {
      calls.push(`remove:${entity.id}:${tagOf(manager)}`);
      return Promise.resolve(entity);
    },
    refreshCount: (postId: string, manager: unknown) => {
      calls.push(`refresh:${postId}:${tagOf(manager)}`);
      return options.failRefresh ? Promise.reject(new Error('refresh failed')) : Promise.resolve();
    },
    listAdmin: () => Promise.resolve({ items: stored ? [stored] : [], total: 7, page: 2, pageSize: 5 }),
  } as unknown as PostCommentsRepository;
  const tx = { run: (work: (manager: unknown) => Promise<unknown>) => work(em) } as unknown as TransactionManager;
  return { service: new PostCommentsService(repo, tx), calls };
}

describe('PostCommentsService', () => {
  for (const [action, status] of [['approve', PostCommentStatus.APPROVED], ['reject', PostCommentStatus.REJECTED]] as const) {
    it(`${action}: đổi trạng thái, ghi người duyệt, đếm lại bình luận trong cùng transaction`, async () => {
      const stored = comment();
      const { service, calls } = fixture(stored);
      const result = await service[action]('c1', ACTOR);

      assert.equal(result.status, status);
      assert.deepEqual(result.moderatedBy, { id: 'mod-1', displayName: 'Kiểm duyệt viên' });
      assert.ok(result.moderatedAt instanceof Date);
      assert.equal(stored.moderatedById, 'mod-1');
      assert.deepEqual(calls, ['find:c1:post', `save:${status}:tx`, 'refresh:p1:tx']);
    });
  }

  it('duyệt lại bình luận đã từ chối: ghi đè người duyệt cũ', async () => {
    const { service } = fixture(comment({
      status: PostCommentStatus.REJECTED,
      moderatedById: 'old',
      moderatedBy: { id: 'old', displayName: 'Người cũ' } as PostComment['moderatedBy'],
    }));
    const result = await service.approve('c1', ACTOR);
    assert.equal(result.status, PostCommentStatus.APPROVED);
    assert.equal(result.moderatedBy?.id, 'mod-1');
  });

  it('remove: xóa rồi đếm lại trong cùng transaction', async () => {
    const { service, calls } = fixture(comment());
    assert.deepEqual(await service.remove('c1'), { id: 'c1' });
    assert.deepEqual(calls, ['find:c1:post', 'remove:c1:tx', 'refresh:p1:tx']);
  });

  it('đếm lại thất bại → lỗi nổi lên để transaction rollback, không báo thành công', async () => {
    const { service } = fixture(comment(), { failRefresh: true });
    await assert.rejects(service.approve('c1', ACTOR), /refresh failed/);
    await assert.rejects(service.remove('c1'), /refresh failed/);
  });

  it('bình luận không tồn tại → 404 cho cả ba thao tác, không ghi gì', async () => {
    const { service, calls } = fixture(null);
    await assert.rejects(service.approve('x', ACTOR), NotFoundException);
    await assert.rejects(service.reject('x', ACTOR), NotFoundException);
    await assert.rejects(service.remove('x'), NotFoundException);
    assert.ok(calls.every((call) => call.startsWith('find:')));
  });

  it('list: giữ phân trang, không lộ visitorHash hay nội dung bài', async () => {
    const { service } = fixture(comment());
    const page = await service.list({ page: 2, pageSize: 5 } as never);
    assert.deepEqual([page.total, page.page, page.pageSize], [7, 2, 5]);
    assert.deepEqual(page.items[0].post, { id: 'p1', slug: 'gom-chu-dau', title: 'Gốm Chu Đậu' });
    const json = JSON.stringify(page);
    assert.ok(!json.includes('visitorHash') && !json.includes('ffff') && !json.includes('secret'));
  });
});
