import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { DataSource } from 'typeorm';
import { TransactionManager } from '../../../common/database/transaction.manager';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { dataSource as appDataSource } from '../../../config/data-source';
import { Media } from '../../media/entities/media.entity';
import type { MediaUrlService } from '../../media/services/media-url.service';
import { User } from '../../users/entities/user.entity';
import type { PostDoc } from '../content/post-content';
import { PostComment, PostCommentStatus } from '../entities/post-comment.entity';
import { PostLike } from '../entities/post-like.entity';
import { PostMedia } from '../entities/post-media.entity';
import { Post, PostState } from '../entities/post.entity';
import { PostCommentsRepository } from '../repositories/post-comments.repository';
import { PostsRepository } from '../repositories/posts.repository';
import { PostCommentsService } from '../services/post-comments.service';
import { PostMediaUrlsService } from '../services/post-media-urls.service';
import { PostsService } from '../services/posts.service';

/**
 * Bài viết + bình luận trên PostgreSQL THẬT (truy vấn, bộ đếm, tranh chấp, jsonb).
 * Chỉ chạy khi CORE_TEST_DATABASE_URL trỏ localhost; chỉ đụng dữ liệu do chính test tạo.
 */
const TEST_DATABASE_URL = process.env.CORE_TEST_DATABASE_URL;
const isLocalDatabase = !!TEST_DATABASE_URL && /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(TEST_DATABASE_URL);
const skip = isLocalDatabase ? false : 'Cần CORE_TEST_DATABASE_URL trỏ tới PostgreSQL cục bộ';

const DOC: PostDoc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Gốm Chu Đậu' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Dòng gốm cổ của Hải Dương.', marks: [{ type: 'bold' }] }] },
  ],
};

describe('Bài viết & bình luận (PostgreSQL thật)', { skip }, () => {
  const tag = `qa${randomUUID().slice(0, 8)}`;
  let db: DataSource;
  let posts: PostsRepository;
  let comments: PostCommentsRepository;
  let service: PostsService;
  let moderation: PostCommentsService;
  let actor: AuthUser;

  before(async () => {
    db = new DataSource({ ...appDataSource.options, url: TEST_DATABASE_URL, ssl: undefined } as typeof appDataSource.options);
    await db.initialize();
    await db.runMigrations();
    const user = await db.getRepository(User).save({ email: `${tag}@example.test`, passwordHash: 'x', displayName: tag });
    actor = { id: user.id, displayName: user.displayName, email: user.email } as unknown as AuthUser;
    posts = new PostsRepository(db.getRepository(Post), db.getRepository(PostLike), db.getRepository(PostMedia), db.getRepository(Media));
    comments = new PostCommentsRepository(db.getRepository(PostComment));
    const tx = new TransactionManager(db);
    const urls = { signedUrl: (key: string) => key, publicUrl: (key: string) => key } as unknown as MediaUrlService;
    service = new PostsService(posts, comments, new PostMediaUrlsService(posts, urls), tx);
    moderation = new PostCommentsService(comments, tx);
  });

  after(async () => {
    if (!db?.isInitialized) return;
    if (actor) {
      await db.query('DELETE FROM posts WHERE author_id = $1', [actor.id]);
      await db.query('DELETE FROM users WHERE id = $1', [actor.id]);
    }
    await db.destroy();
  });

  const create = (title: string) => service.create({ title: `${tag} ${title}`, content: DOC as never }, actor);
  const addComment = (postId: string, overrides: Partial<PostComment> = {}) => db.getRepository(PostComment).save({
    postId, authorName: 'Khách', body: 'Hay', visitorHash: 'a'.repeat(64), ...overrides,
  });

  it('slug trùng được đánh số; xóa mềm nhả slug cho bài mới', async () => {
    const first = await create('trùng slug');
    const second = await create('trùng slug');
    assert.equal(second.slug, `${first.slug}-2`);
    await service.remove(first.id);
    assert.equal((await create('trùng slug')).slug, first.slug);
  });

  it('tìm kiếm CMS: "%" và "_" là ký tự thường, không phải wildcard', async () => {
    await create('giảm 50% vé');
    await create('giảm 500 vé');
    const found = await posts.listAdmin({ page: 1, pageSize: 20, q: `${tag} giảm 50%` } as never);
    assert.deepEqual(found.items.map((post) => post.title), [`${tag} giảm 50% vé`]);
    assert.equal((await posts.listAdmin({ page: 1, pageSize: 20, q: `${tag}_giảm` } as never)).total, 0);
  });

  it('bài nháp không lộ ra trang khách; đăng rồi mới thấy; gỡ thì mất', async () => {
    const post = await create('vòng đời');
    assert.equal(await posts.findPublicBySlug(post.slug), null);
    await service.publish(post.id, actor);
    assert.equal((await posts.findPublicBySlug(post.slug))?.id, post.id);
    await service.unpublish(post.id);
    assert.equal(await posts.findPublicBySlug(post.slug), null);
  });

  it('10 lượt tim đồng thời từ 10 thiết bị → bộ đếm lưu = 10; bấm lại thì giảm còn 9', async () => {
    const post = await create('tim đồng thời');
    const visitors = Array.from({ length: 10 }, (_, i) => String(i).repeat(64));
    await Promise.all(visitors.map((visitor) => posts.toggleLike(post.id, visitor)));
    assert.equal((await posts.findActive(post.id))?.likeCount, 10);
    assert.equal((await posts.toggleLike(post.id, visitors[0])).liked, false);
    assert.equal((await posts.findActive(post.id))?.likeCount, 9);
    assert.equal(await posts.hasLiked(post.id, visitors[0]), false);
  });

  // TypeORM trả `[rows, affected]` cho UPDATE nên `const [row] = await em.query('UPDATE … RETURNING')` lấy nhầm mảng.
  it('toggleLike trả likeCount đúng với DB', { todo: 'BUG-01: likeCount trả về luôn là 0' }, async () => {
    const post = await create('tim trả về');
    assert.deepEqual(await posts.toggleLike(post.id, 'b'.repeat(64)), { liked: true, likeCount: 1 });
  });

  it('bộ đếm bình luận chỉ tính bình luận đã duyệt, đúng sau duyệt/từ chối/xóa', async () => {
    const post = await create('bình luận');
    const [a, b] = [await addComment(post.id), await addComment(post.id)];
    const count = async () => (await posts.findActive(post.id))?.commentCount;

    await moderation.approve(a.id, actor);
    await moderation.approve(b.id, actor);
    assert.equal(await count(), 2);
    await moderation.reject(a.id, actor);
    assert.equal(await count(), 1);
    await moderation.remove(b.id);
    assert.equal(await count(), 0);
    assert.equal(await db.getRepository(PostComment).countBy({ id: b.id }), 0);
  });

  it('hàng chờ: chờ duyệt xếp cũ trước, "tất cả" xếp mới trước; bỏ bình luận của bài đã xóa', async () => {
    const post = await create('hàng chờ');
    const old = await addComment(post.id, { createdAt: new Date('2026-01-01T00:00:00Z') });
    const recent = await addComment(post.id, { createdAt: new Date('2026-06-01T00:00:00Z') });
    const list = async (status?: PostCommentStatus) =>
      (await comments.listAdmin({ page: 1, pageSize: 20, postId: post.id, status } as never)).items.map((item) => item.id);

    assert.deepEqual(await list(PostCommentStatus.PENDING), [old.id, recent.id]);
    assert.deepEqual(await list(), [recent.id, old.id]);
    await service.remove(post.id);
    assert.deepEqual(await list(), []);
  });

  it('listApproved không trả bình luận chờ duyệt/bị từ chối cho khách', async () => {
    const post = await create('công khai');
    const approved = await addComment(post.id, { status: PostCommentStatus.APPROVED });
    await addComment(post.id);
    await addComment(post.id, { status: PostCommentStatus.REJECTED });
    const page = await comments.listApproved(post.id, 1, 50);
    assert.deepEqual([page.total, page.items.map((item) => item.id)], [1, [approved.id]]);
  });

  // PostsService so sánh nội dung bằng JSON.stringify, nhưng jsonb trả khóa theo thứ tự khác lúc ghi.
  describe('jsonb không giữ thứ tự khóa', () => {
    it('lưu tự động y nguyên không đẩy bài đang chờ duyệt về nháp', { todo: 'BUG-02: so sánh JSON.stringify phụ thuộc thứ tự khóa' }, async () => {
      const post = await create('autosave');
      await service.submit(post.id);
      const same = await service.update(post.id, { content: DOC as never });
      assert.equal(same.state, PostState.IN_REVIEW);
    });

    it('sửa ngược về đúng bản đang đăng → lại là "đã xuất bản"', { todo: 'BUG-02: so sánh JSON.stringify phụ thuộc thứ tự khóa' }, async () => {
      const post = await create('sửa ngược');
      await service.publish(post.id, actor);
      await service.update(post.id, { title: `${tag} đổi tên` });
      const reverted = await service.update(post.id, { title: post.title, content: DOC as never });
      assert.equal(reverted.state, PostState.PUBLISHED);
      assert.equal(reverted.hasUnpublishedChanges, false);
    });
  });
});
