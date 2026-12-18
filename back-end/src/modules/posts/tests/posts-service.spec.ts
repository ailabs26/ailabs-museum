import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { MediaKind } from '../../media/entities/media.entity';
import type { PostDoc } from '../content/post-content';
import { PostCommentStatus } from '../entities/post-comment.entity';
import { Post, PostState } from '../entities/post.entity';
import { PostsService } from '../services/posts.service';
import { COMMENT_BURST, PublicPostsService, visitorHash } from '../services/public-posts.service';

const COVER = 'c1111111-1111-4111-8111-111111111111';
const IMG = 'b1111111-1111-4111-8111-111111111111';
const editor: AuthUser = { id: 'u-editor', email: 'e@x.vn', displayName: 'Biên tập', roles: ['editor'], permissions: [] };
const moderator: AuthUser = { id: 'u-mod', email: 'm@x.vn', displayName: 'Kiểm duyệt', roles: ['moderator'], permissions: [] };
const doc = (text: string, image = false) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }, ...(image ? [{ type: 'image', attrs: { mediaId: IMG } }] : [])],
}) as unknown as Record<string, unknown>;

/** Repository giả: đủ cho luồng soạn/duyệt, ghi lại media đồng bộ gần nhất. */
function fakes() {
  const rows = new Map<string, Post>();
  const media = new Map<string, { live: boolean }[]>();
  const syncs = new Map<string, { working: string[]; live: string[] }>();
  let seq = 0;
  const likes = new Set<string>();
  const comments: { visitorHash: string; createdAt: Date; status: string }[] = [];
  const posts = {
    create: (data: Partial<Post>) => ({ ...data }) as Post,
    save: async (post: Post) => {
      if (!post.id) {
        Object.assign(post, {
          id: `p${++seq}`, viewCount: 0, likeCount: 0, commentCount: 0, published: null, publishedAt: null,
          reviewerId: null, reviewNote: null, submittedAt: null, isDeleted: false, createdAt: new Date(),
        });
      }
      post.updatedAt = new Date();
      rows.set(post.id, structuredClone({ ...post, author: undefined, reviewer: undefined }) as unknown as Post);
      return post;
    },
    findActive: async (id: string) => {
      const row = rows.get(id);
      return row && !row.isDeleted ? ({ ...structuredClone(row), author: { id: row.authorId, displayName: 'Tác giả' }, reviewer: null } as Post) : null;
    },
    slugTaken: async (slug: string, exceptId?: string) => [...rows.values()].some((r) => r.slug === slug && !r.isDeleted && r.id !== exceptId),
    syncMedia: async (postId: string, working: string[], live: string[]) => { syncs.set(postId, { working, live }); },
    findImages: async (ids: string[]) => ids.filter((id) => id === COVER || id === IMG).map((id) => ({ id, kind: MediaKind.IMAGE })),
    count: async () => 0,
    countLive: async () => 0,
    findPublicBySlug: async (slug: string) => {
      const row = [...rows.values()].find((r) => r.slug === slug && !r.isDeleted && r.published);
      return row ? ({ ...structuredClone(row), author: { displayName: 'Tác giả' } } as Post) : null;
    },
    hasLiked: async (postId: string, hash: string) => likes.has(`${postId}:${hash}`),
    toggleLike: async (postId: string, hash: string) => {
      const key = `${postId}:${hash}`;
      const liked = !likes.has(key);
      if (liked) likes.add(key); else likes.delete(key);
      return { liked, likeCount: [...likes].filter((k) => k.startsWith(`${postId}:`)).length };
    },
  };
  const commentsRepo = {
    countPending: async () => 0,
    countRecentByVisitor: async (hash: string, since: Date) => comments.filter((c) => c.visitorHash === hash && c.createdAt > since).length,
    create: (data: { visitorHash: string; status: string }) => ({ ...data, createdAt: new Date() }),
    save: async (c: { visitorHash: string; createdAt: Date; status: string }) => { comments.push(c); return c; },
  };
  const images = {
    resolve: async (content: PostDoc, coverMediaId: string | null) => ({ content, cover: coverMediaId ? { url: `https://cdn/${coverMediaId}`, width: 1, height: 1, alt: null } : null }),
    covers: async () => new Map(),
  };
  const tx = { run: <T>(work: (em: undefined) => Promise<T>) => work(undefined) };
  const service = new PostsService(posts as never, commentsRepo as never, images as never, tx as never);
  const publicService = new PublicPostsService(posts as never, commentsRepo as never, images as never);
  return { service, publicService, rows, syncs, comments, media };
}

describe('PostsService — quy trình soạn & duyệt', () => {
  let f: ReturnType<typeof fakes>;
  beforeEach(() => { f = fakes(); });

  it('tạo nháp: slug tự sinh từ tiêu đề, không trùng; nội dung được làm sạch', async () => {
    const a = await f.service.create({ title: 'Trống đồng Đông Sơn', content: doc('A') }, editor);
    const b = await f.service.create({ title: 'Trống đồng Đông Sơn' }, editor);
    assert.equal(a.slug, 'trong-dong-dong-son');
    assert.equal(b.slug, 'trong-dong-dong-son-2');
    assert.equal(a.state, PostState.DRAFT);
    assert.equal(a.live, false);
    await assert.rejects(f.service.create({ title: 'X', slug: 'trong-dong-dong-son' }, editor), ConflictException);
    await assert.rejects(f.service.create({ title: 'X', content: { type: 'nope' } }, editor), BadRequestException);
    await assert.rejects(f.service.create({ title: 'X', coverMediaId: 'd1111111-1111-4111-8111-111111111111' }, editor), BadRequestException);
  });

  it('nháp → gửi duyệt → từ chối (kèm lý do) → sửa về nháp → gửi lại → duyệt', async () => {
    const post = await f.service.create({ title: 'Bài', content: doc('Nội dung', true), coverMediaId: COVER }, editor);
    assert.deepEqual(f.syncs.get(post.id), { working: [IMG, COVER], live: [] });

    const submitted = await f.service.submit(post.id);
    assert.equal(submitted.state, PostState.IN_REVIEW);
    await assert.rejects(f.service.submit(post.id), ConflictException);

    const rejected = await f.service.reject(post.id, 'Thiếu nguồn', moderator);
    assert.equal(rejected.state, PostState.REJECTED);
    assert.equal(rejected.reviewNote, 'Thiếu nguồn');
    await assert.rejects(f.service.reject(post.id, 'lần nữa', moderator), ConflictException);

    const edited = await f.service.update(post.id, { content: doc('Đã bổ sung nguồn', true) });
    assert.equal(edited.state, PostState.DRAFT);
    await f.service.submit(post.id);
    assert.equal(f.rows.get(post.id)!.reviewNote, null, 'gửi lại xóa lý do từ chối cũ');

    const published = await f.service.publish(post.id, moderator);
    assert.equal(published.state, PostState.PUBLISHED);
    assert.equal(published.live, true);
    assert.equal(published.hasUnpublishedChanges, false);
    assert.ok(published.publishedAt);
    assert.equal(f.rows.get(post.id)!.published!.excerpt, 'Đã bổ sung nguồn');
    assert.deepEqual(f.syncs.get(post.id), { working: [IMG, COVER], live: [IMG, COVER] });
    await assert.rejects(f.service.publish(post.id, moderator), ConflictException);
  });

  it('sửa bài đã đăng: khách vẫn đọc bản cũ; bản mới về nháp; sửa ngược lại thì hết "chưa đăng"', async () => {
    const post = await f.service.create({ title: 'Bài', content: doc('Bản 1') }, editor);
    const first = await f.service.publish(post.id, moderator);
    const firstPublishedAt = first.publishedAt;

    const changed = await f.service.update(post.id, { title: 'Bài (sửa)' });
    assert.equal(changed.state, PostState.DRAFT);
    assert.equal(changed.live, true);
    assert.equal(changed.hasUnpublishedChanges, true);
    assert.equal(f.rows.get(post.id)!.published!.title, 'Bài', 'khách vẫn đọc bản đã duyệt');
    assert.equal((await f.publicService.get('bai')).title, 'Bài');

    const reverted = await f.service.update(post.id, { title: 'Bài' });
    assert.equal(reverted.state, PostState.PUBLISHED);
    assert.equal(reverted.hasUnpublishedChanges, false);

    await f.service.update(post.id, { title: 'Bài v2' });
    const republished = await f.service.publish(post.id, moderator);
    assert.deepEqual(republished.publishedAt, firstPublishedAt, 'giữ ngày đăng lần đầu');
  });

  it('lưu tự động y nguyên không đẩy bài đang chờ duyệt về nháp', async () => {
    const post = await f.service.create({ title: 'Bài', content: doc('A') }, editor);
    await f.service.submit(post.id);
    const same = await f.service.update(post.id, { title: 'Bài', content: doc('A') });
    assert.equal(same.state, PostState.IN_REVIEW);
  });

  it('không gửi duyệt/xuất bản bài rỗng', async () => {
    const post = await f.service.create({ title: 'Rỗng' }, editor);
    await assert.rejects(f.service.submit(post.id), BadRequestException);
    await assert.rejects(f.service.publish(post.id, moderator), BadRequestException);
  });

  it('gỡ bài: khách không còn thấy, bản nháp giữ lại; xóa: nhả media và slug', async () => {
    const post = await f.service.create({ title: 'Gỡ', content: doc('A', true) }, editor);
    await f.service.publish(post.id, moderator);
    const unpublished = await f.service.unpublish(post.id);
    assert.equal(unpublished.live, false);
    assert.equal(unpublished.state, PostState.DRAFT);
    assert.deepEqual(f.syncs.get(post.id)!.live, []);
    await assert.rejects(f.publicService.get('go'), NotFoundException);
    await assert.rejects(f.service.unpublish(post.id), ConflictException);

    await f.service.remove(post.id);
    assert.deepEqual(f.syncs.get(post.id), { working: [], live: [] });
    await assert.rejects(f.service.get(post.id), NotFoundException);
    const again = await f.service.create({ title: 'Gỡ' }, editor);
    assert.equal(again.slug, 'go', 'slug của bài đã xóa dùng lại được');
  });
});

describe('PublicPostsService — tim & bình luận', () => {
  it('tim bật/tắt theo thiết bị; chỉ lưu bản băm', async () => {
    const f = fakes();
    const post = await f.service.create({ title: 'Tim', content: doc('A') }, editor);
    await f.service.publish(post.id, moderator);
    const visitor = '0123456789abcdef-visitor';
    assert.deepEqual(await f.publicService.toggleLike('tim', visitor), { liked: true, likeCount: 1 });
    assert.equal((await f.publicService.get('tim', visitor)).liked, true);
    assert.equal((await f.publicService.get('tim', 'another-device-123456')).liked, false);
    assert.deepEqual(await f.publicService.toggleLike('tim', visitor), { liked: false, likeCount: 0 });
    assert.notEqual(visitorHash(visitor), visitor);
    assert.match(visitorHash(visitor), /^[0-9a-f]{64}$/);
  });

  it('bình luận vào hàng chờ; bot bị bỏ qua; vượt ngưỡng theo thiết bị → 429', async () => {
    const f = fakes();
    const post = await f.service.create({ title: 'Bình luận', content: doc('A') }, editor);
    await f.service.publish(post.id, moderator);
    const base = { visitorId: 'visitor-0123456789ab', authorName: 'An', body: 'Hay quá' };

    assert.deepEqual(await f.publicService.comment('binh-luan', { ...base, website: 'http://spam' }), { status: PostCommentStatus.PENDING });
    assert.equal(f.comments.length, 0, 'ô bẫy có chữ → không lưu');

    for (let i = 0; i < COMMENT_BURST; i += 1) await f.publicService.comment('binh-luan', base);
    assert.equal(f.comments.length, COMMENT_BURST);
    assert.ok(f.comments.every((c) => c.status === PostCommentStatus.PENDING));
    await assert.rejects(f.publicService.comment('binh-luan', base), (err: unknown) => err instanceof HttpException && err.getStatus() === 429);
    await assert.rejects(f.publicService.comment('khong-co', base), NotFoundException);
  });
});
