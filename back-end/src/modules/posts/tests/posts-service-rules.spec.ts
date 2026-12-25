import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { MediaKind } from '../../media/entities/media.entity';
import type { PostDoc } from '../content/post-content';
import { ListPostsQueryDto } from '../dto/list-posts-query.dto';
import { Post, PostState } from '../entities/post.entity';
import { PostsService } from '../services/posts.service';

const COVER_IMAGE = 'c1111111-1111-4111-8111-111111111111';
const COVER_MODEL = 'c2222222-2222-4222-8222-222222222222';
const IMG = 'b1111111-1111-4111-8111-111111111111';
const EDITOR: AuthUser = { id: 'u-editor', email: 'e@x.vn', displayName: 'Biên tập', roles: ['editor'], permissions: [] };
const MOD: AuthUser = { id: 'u-mod', email: 'm@x.vn', displayName: 'Kiểm duyệt', roles: ['moderator'], permissions: [] };

const textDoc = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
}) as unknown as Record<string, unknown>;

const imageOnlyDoc = () => ({
  type: 'doc',
  content: [{ type: 'image', attrs: { mediaId: IMG } }],
}) as unknown as Record<string, unknown>;

function harness() {
  const rows = new Map<string, Post>();
  const syncs = new Map<string, { working: string[]; live: string[] }>();
  const slugChecks: Array<{ slug: string; exceptId?: string }> = [];
  let seq = 0;
  let syncError: Error | null = null;
  const countTable = new Map<PostState, number>([
    [PostState.DRAFT, 3],
    [PostState.IN_REVIEW, 2],
    [PostState.REJECTED, 1],
    [PostState.PUBLISHED, 5],
  ]);

  const posts = {
    create: (data: Partial<Post>) => ({ ...data }) as Post,
    save: async (post: Post) => {
      if (!post.id) {
        Object.assign(post, {
          id: `p${++seq}`,
          viewCount: 0,
          likeCount: 0,
          commentCount: 0,
          published: null,
          publishedAt: null,
          reviewerId: null,
          reviewNote: null,
          submittedAt: null,
          isDeleted: false,
          createdAt: new Date('2026-01-01T00:00:00Z'),
        });
      }
      post.updatedAt = new Date('2026-01-02T00:00:00Z');
      rows.set(post.id, structuredClone({ ...post, author: undefined, reviewer: undefined, cover: undefined }) as unknown as Post);
      return post;
    },
    findActive: async (id: string) => {
      const row = rows.get(id);
      if (!row || row.isDeleted) return null;
      return {
        ...structuredClone(row),
        author: { id: row.authorId, displayName: 'Tác giả' },
        reviewer: row.reviewerId ? { id: row.reviewerId, displayName: 'Duyệt viên' } : null,
      } as Post;
    },
    listAdmin: async (query: ListPostsQueryDto) => ({
      items: [...rows.values()].filter((r) => !r.isDeleted),
      total: rows.size,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    }),
    slugTaken: async (slug: string, exceptId?: string) => {
      slugChecks.push({ slug, exceptId });
      return [...rows.values()].some((r) => r.slug === slug && !r.isDeleted && r.id !== exceptId);
    },
    syncMedia: async (postId: string, working: string[], live: string[]) => {
      if (syncError) throw syncError;
      syncs.set(postId, { working, live });
    },
    findImages: async (ids: string[]) =>
      ids.flatMap((id) => {
        if (id === COVER_IMAGE || id === IMG) return [{ id, kind: MediaKind.IMAGE }];
        if (id === COVER_MODEL) return [{ id, kind: MediaKind.MODEL }];
        return [];
      }),
    count: async (where: { state: PostState; isDeleted: boolean }) => {
      assert.equal(where.isDeleted, false);
      return countTable.get(where.state) ?? 0;
    },
    countLive: async () => 4,
  };

  const comments = { countPending: async () => 7 };
  const images = {
    resolve: async (content: PostDoc, coverMediaId: string | null) => ({
      content,
      cover: coverMediaId === COVER_IMAGE ? { url: `https://signed/${coverMediaId}`, width: 100, height: 100, alt: null } : null,
    }),
    covers: async (ids: (string | null)[]) =>
      new Map(
        ids
          .filter((id): id is string => id === COVER_IMAGE)
          .map((id) => [id, { url: `https://signed/${id}`, width: 100, height: 100, alt: null }]),
      ),
  };
  const tx = { run: <T>(work: (em: undefined) => Promise<T>) => work(undefined) };

  const service = new PostsService(posts as never, comments as never, images as never, tx as never);
  return {
    service,
    posts,
    rows,
    syncs,
    slugChecks,
    setSyncError: (err: Error | null) => { syncError = err; },
  };
}

describe('PostsService — quy tắc nghiệp vụ bổ sung', () => {
  let h: ReturnType<typeof harness>;
  beforeEach(() => { h = harness(); });

  it('counts và list: tổng hợp đúng 6 chỉ số; list ẩn publishedAt khi bài đã gỡ và ánh xạ coverUrl', async () => {
    assert.deepEqual(await h.service.counts(), {
      draft: 3,
      in_review: 2,
      rejected: 1,
      published: 5,
      live: 4,
      pendingComments: 7,
    });

    const p1 = await h.service.create({ title: 'Có ảnh bìa', content: textDoc('A'), coverMediaId: COVER_IMAGE }, EDITOR);
    await h.service.publish(p1.id, MOD);
    await h.service.unpublish(p1.id);
    // Sau khi gỡ bài, cột publishedAt vẫn còn trong DB nhưng summary phải trả null vì published === null.
    assert.notEqual(h.rows.get(p1.id)!.publishedAt, null);

    const p2 = await h.service.create({ title: 'Không ảnh bìa', content: textDoc('B') }, EDITOR);
    const listed = await h.service.list(new ListPostsQueryDto());
    const item1 = listed.items.find((i) => i.id === p1.id)!;
    const item2 = listed.items.find((i) => i.id === p2.id)!;
    assert.equal(item1.coverUrl, `https://signed/${COVER_IMAGE}`);
    assert.equal(item1.live, false);
    assert.equal(item1.publishedAt, null);
    assert.equal(item2.coverUrl, null);
  });

  it('assertCover: từ chối media không phải ảnh (vd MODEL) ở cả create và update', async () => {
    await assert.rejects(
      h.service.create({ title: 'Bài', content: textDoc('A'), coverMediaId: COVER_MODEL }, EDITOR),
      BadRequestException,
    );
    const post = await h.service.create({ title: 'Bài', content: textDoc('A') }, EDITOR);
    await assert.rejects(
      h.service.update(post.id, { coverMediaId: COVER_MODEL }),
      BadRequestException,
    );
  });

  it('assertPublishable: bài chỉ có ảnh (không chữ) vẫn gửi duyệt được; tiêu đề chỉ khoảng trắng bị chặn 400', async () => {
    const imgPost = await h.service.create({ title: 'Ảnh đơn thuần', content: imageOnlyDoc() }, EDITOR);
    const submitted = await h.service.submit(imgPost.id);
    assert.equal(submitted.state, PostState.IN_REVIEW);

    const blankTitle = await h.service.create({ title: '   ', content: textDoc('Có chữ') }, EDITOR);
    await assert.rejects(h.service.submit(blankTitle.id), /Bài viết cần có tiêu đề/);
    await assert.rejects(h.service.publish(blankTitle.id, MOD), /Bài viết cần có tiêu đề/);
  });

  it('submit: chặn bài đã PUBLISHED với thông báo riêng; cho phép gửi lại thẳng từ REJECTED và xóa reviewNote', async () => {
    const post = await h.service.create({ title: 'Bài', content: textDoc('A') }, EDITOR);
    await h.service.submit(post.id);
    await h.service.reject(post.id, 'Cần kiểm chứng', MOD);

    const resubmitted = await h.service.submit(post.id);
    assert.equal(resubmitted.state, PostState.IN_REVIEW);
    assert.equal(resubmitted.reviewNote, null);

    await h.service.publish(post.id, MOD);
    await assert.rejects(
      h.service.submit(post.id),
      (err: unknown) => err instanceof ConflictException && /không có thay đổi để gửi duyệt/.test(err.message),
    );
  });

  it('update: kiểm tra trùng slug khi đổi sang slug bài khác, bỏ qua kiểm tra khi giữ nguyên slug, chuẩn hóa excerpt rỗng thành null', async () => {
    const a = await h.service.create({ title: 'Bài A', slug: 'bai-a', excerpt: 'Tóm tắt', content: textDoc('A') }, EDITOR);
    await h.service.create({ title: 'Bài B', slug: 'bai-b', content: textDoc('B') }, EDITOR);

    h.slugChecks.length = 0;
    await h.service.update(a.id, { slug: 'bai-a', excerpt: '' });
    assert.equal(h.slugChecks.length, 0, 'slug không đổi thì không truy vấn slugTaken');
    assert.equal(h.rows.get(a.id)!.excerpt, null);

    await assert.rejects(h.service.update(a.id, { slug: 'bai-b' }), ConflictException);
    assert.deepEqual(h.slugChecks.at(-1), { slug: 'bai-b', exceptId: a.id });
  });

  it('unpublish khi bài đang có bản sửa IN_REVIEW: gỡ bản khách nhưng giữ nguyên trạng thái IN_REVIEW', async () => {
    const post = await h.service.create({ title: 'Bài gốc', content: textDoc('V1') }, EDITOR);
    await h.service.publish(post.id, MOD);
    await h.service.update(post.id, { title: 'Bài v2' });
    await h.service.submit(post.id);
    assert.equal(h.rows.get(post.id)!.state, PostState.IN_REVIEW);

    const res = await h.service.unpublish(post.id);
    assert.equal(res.live, false);
    assert.equal(res.state, PostState.IN_REVIEW);
    assert.deepEqual(h.syncs.get(post.id)!.live, []);
  });

  it('uniqueSlug: khi cả 49 ứng viên đều đã tồn tại thì chuyển sang hậu tố thời gian; mọi thao tác với ID không tồn tại đều 404', async () => {
    h.posts.slugTaken = async (candidate: string) => candidate === 'trung' || /^trung-\d+$/.test(candidate);
    const created = await h.service.create({ title: 'Trùng', content: textDoc('A') }, EDITOR);
    assert.match(created.slug, /^trung-[a-z0-9]+$/);
    assert.ok(!/^trung-\d+$/.test(created.slug));

    await assert.rejects(h.service.update('ghost', { title: 'x' }), NotFoundException);
    await assert.rejects(h.service.submit('ghost'), NotFoundException);
    await assert.rejects(h.service.publish('ghost', MOD), NotFoundException);
    await assert.rejects(h.service.reject('ghost', 'x', MOD), NotFoundException);
    await assert.rejects(h.service.unpublish('ghost'), NotFoundException);
    await assert.rejects(h.service.remove('ghost'), NotFoundException);
  });

  it('giao dịch bị hủy giữa chừng (syncMedia lỗi): ném lỗi ra ngoài cho create/publish/remove', async () => {
    h.setSyncError(new Error('post_media constraint'));
    await assert.rejects(h.service.create({ title: 'Lỗi', content: textDoc('A') }, EDITOR), /post_media constraint/);

    h.setSyncError(null);
    const post = await h.service.create({ title: 'OK', content: textDoc('A') }, EDITOR);
    h.setSyncError(new Error('sync failed'));
    await assert.rejects(h.service.publish(post.id, MOD), /sync failed/);
    await assert.rejects(h.service.remove(post.id), /sync failed/);
  });
});
