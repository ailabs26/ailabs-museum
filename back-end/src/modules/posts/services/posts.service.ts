import { isDeepStrictEqual } from 'node:util';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { AuthUser } from '../../../common/types/auth-user.type';
import { Paginated } from '../../../common/types/paginated.type';
import { MediaKind } from '../../media/entities/media.entity';
import {
  EMPTY_DOC,
  PostDoc,
  autoExcerpt,
  imageMediaIds,
  plainText,
  readingMinutes,
  sanitizePostContent,
  slugify,
} from '../content/post-content';
import { ListPostsQueryDto } from '../dto/list-posts-query.dto';
import { CreatePostDto, UpdatePostDto } from '../dto/post-input.dto';
import { Post, PostState } from '../entities/post.entity';
import { PostCommentsRepository } from '../repositories/post-comments.repository';
import { PostsRepository } from '../repositories/posts.repository';
import { PostMediaUrlsService } from './post-media-urls.service';

interface UserBrief { id: string; displayName: string }

export interface AdminPostSummary {
  id: string;
  slug: string;
  title: string;
  state: PostState;
  /** Đang hiển thị với khách. */
  live: boolean;
  /** Bản đang soạn khác bản khách đang đọc. */
  hasUnpublishedChanges: boolean;
  author: UserBrief | null;
  reviewer: UserBrief | null;
  reviewNote: string | null;
  coverUrl: string | null;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  createdAt: Date;
  updatedAt: Date;
  submittedAt: Date | null;
  publishedAt: Date | null;
}

export interface AdminPostDetail extends AdminPostSummary {
  excerpt: string | null;
  content: PostDoc;
  coverMediaId: string | null;
  readingMinutes: number;
}

export interface PostCounts {
  draft: number;
  in_review: number;
  rejected: number;
  published: number;
  live: number;
  pendingComments: number;
}

const brief = (user: { id: string; displayName: string } | null | undefined): UserBrief | null =>
  user ? { id: user.id, displayName: user.displayName } : null;

/** Các trường biên tập viên sửa được. So sánh bằng isDeepStrictEqual vì jsonb đổi thứ tự khóa của `content` (issue #375). */
const editableFields = (post: Post) => [post.title, post.slug, post.excerpt, post.content, post.coverMediaId];

/** So sánh bản đang soạn với bản đã xuất bản (để báo "có thay đổi chưa đăng"). */
function differsFromPublished(post: Post): boolean {
  if (!post.published) return false;
  const p = post.published;
  return p.title !== post.title
    || p.coverMediaId !== post.coverMediaId
    || p.excerpt !== (post.excerpt ?? autoExcerpt(post.content))
    || !isDeepStrictEqual(p.content, post.content);
}

/**
 * Bài viết phía CMS: soạn → gửi duyệt → duyệt/từ chối, gỡ bài, xóa mềm.
 * Mỗi lần lưu đồng bộ bảng `post_media` để ảnh của bài không bị dọn rác và ảnh bản đã đăng được phân phối.
 */
@Injectable()
export class PostsService {
  constructor(
    private readonly posts: PostsRepository,
    private readonly comments: PostCommentsRepository,
    private readonly images: PostMediaUrlsService,
    private readonly tx: TransactionManager,
  ) {}

  async list(query: ListPostsQueryDto): Promise<Paginated<AdminPostSummary>> {
    const result = await this.posts.listAdmin(query);
    const covers = await this.images.covers(result.items.map((p) => p.coverMediaId), 'signed');
    return {
      ...result,
      items: result.items.map((post) => this.summary(post, post.coverMediaId ? covers.get(post.coverMediaId)?.url ?? null : null)),
    };
  }

  async counts(): Promise<PostCounts> {
    const [draft, inReview, rejected, published, live, pendingComments] = await Promise.all([
      this.posts.count({ state: PostState.DRAFT, isDeleted: false }),
      this.posts.count({ state: PostState.IN_REVIEW, isDeleted: false }),
      this.posts.count({ state: PostState.REJECTED, isDeleted: false }),
      this.posts.count({ state: PostState.PUBLISHED, isDeleted: false }),
      this.posts.countLive(),
      this.comments.countPending(),
    ]);
    return { draft, in_review: inReview, rejected, published, live, pendingComments };
  }

  async get(id: string): Promise<AdminPostDetail> {
    return this.detail(await this.getOrThrow(id));
  }

  async create(dto: CreatePostDto, actor: AuthUser): Promise<AdminPostDetail> {
    const content = dto.content ? sanitizePostContent(dto.content) : EMPTY_DOC;
    await this.assertCover(dto.coverMediaId ?? null);
    const slug = dto.slug ? await this.assertSlugFree(dto.slug) : await this.uniqueSlug(slugify(dto.title));
    const saved = await this.tx.run(async (em) => {
      const post = (await this.posts.save(this.posts.create({
        title: dto.title,
        slug,
        excerpt: dto.excerpt || null,
        content,
        coverMediaId: dto.coverMediaId ?? null,
        state: PostState.DRAFT,
        authorId: actor.id,
      }), em)) as Post;
      await this.posts.syncMedia(post.id, this.workingMediaIds(post), [], em);
      return post;
    });
    return this.get(saved.id);
  }

  /**
   * Sửa bản đang soạn. Bài đã đăng/bị từ chối/đang chờ duyệt quay về nháp (cần gửi duyệt lại);
   * bản khách đang đọc giữ nguyên cho tới lần duyệt kế tiếp.
   */
  async update(id: string, dto: UpdatePostDto): Promise<AdminPostDetail> {
    const post = await this.getOrThrow(id);
    const before = editableFields(post);
    if (dto.title !== undefined) post.title = dto.title;
    if (dto.slug !== undefined && dto.slug !== post.slug) post.slug = await this.assertSlugFree(dto.slug, post.id);
    if (dto.excerpt !== undefined) post.excerpt = dto.excerpt || null;
    if (dto.content !== undefined) post.content = sanitizePostContent(dto.content);
    if (dto.coverMediaId !== undefined) {
      await this.assertCover(dto.coverMediaId);
      post.coverMediaId = dto.coverMediaId;
      post.cover = null;
    }
    // Lưu tự động gửi lại y nguyên thì không đổi gì (không đẩy bài đang chờ duyệt về nháp).
    if (isDeepStrictEqual(editableFields(post), before)) return this.detail(post);
    // Có thay đổi → về nháp (cần duyệt lại); sửa ngược về đúng bản đang đăng → lại là "đã xuất bản".
    post.state = post.published && !differsFromPublished(post) ? PostState.PUBLISHED : PostState.DRAFT;
    await this.tx.run(async (em) => {
      await this.posts.save(post, em);
      await this.posts.syncMedia(post.id, this.workingMediaIds(post), this.liveMediaIds(post), em);
    });
    return this.get(post.id);
  }

  /** Gửi duyệt: nháp / bị từ chối → chờ duyệt. */
  async submit(id: string): Promise<AdminPostDetail> {
    const post = await this.getOrThrow(id);
    if (![PostState.DRAFT, PostState.REJECTED].includes(post.state)) {
      throw new ConflictException(post.state === PostState.IN_REVIEW ? 'Bài đang chờ duyệt' : 'Bài không có thay đổi để gửi duyệt');
    }
    this.assertPublishable(post);
    post.state = PostState.IN_REVIEW;
    post.submittedAt = new Date();
    post.reviewNote = null;
    await this.posts.save(post);
    return this.get(post.id);
  }

  /** Duyệt & xuất bản bản đang soạn (người có quyền duyệt cũng đăng thẳng được bản nháp của mình). */
  async publish(id: string, actor: AuthUser): Promise<AdminPostDetail> {
    const post = await this.getOrThrow(id);
    if (post.state === PostState.PUBLISHED && !differsFromPublished(post)) {
      throw new ConflictException('Bài đã được xuất bản, không có thay đổi mới');
    }
    this.assertPublishable(post);
    post.published = {
      title: post.title,
      excerpt: post.excerpt ?? autoExcerpt(post.content),
      content: post.content,
      coverMediaId: post.coverMediaId,
      readingMinutes: readingMinutes(post.content),
    };
    post.state = PostState.PUBLISHED;
    post.publishedAt ??= new Date();
    post.reviewerId = actor.id;
    post.reviewer = null;
    post.reviewNote = null;
    await this.tx.run(async (em) => {
      await this.posts.save(post, em);
      await this.posts.syncMedia(post.id, this.workingMediaIds(post), this.liveMediaIds(post), em);
    });
    return this.get(post.id);
  }

  /** Từ chối bài đang chờ duyệt, kèm lý do cho tác giả. */
  async reject(id: string, note: string, actor: AuthUser): Promise<AdminPostDetail> {
    const post = await this.getOrThrow(id);
    if (post.state !== PostState.IN_REVIEW) throw new ConflictException('Chỉ từ chối được bài đang chờ duyệt');
    post.state = PostState.REJECTED;
    post.reviewNote = note;
    post.reviewerId = actor.id;
    post.reviewer = null;
    await this.posts.save(post);
    return this.get(post.id);
  }

  /** Gỡ bài khỏi trang khách; bản đang soạn giữ lại ở dạng nháp. */
  async unpublish(id: string): Promise<AdminPostDetail> {
    const post = await this.getOrThrow(id);
    if (!post.published) throw new ConflictException('Bài chưa được xuất bản');
    post.published = null;
    if (post.state === PostState.PUBLISHED) post.state = PostState.DRAFT;
    await this.tx.run(async (em) => {
      await this.posts.save(post, em);
      await this.posts.syncMedia(post.id, this.workingMediaIds(post), [], em);
    });
    return this.get(post.id);
  }

  /** Xóa mềm: gỡ khỏi trang khách, nhả đường dẫn và nhả ảnh cho việc dọn rác. */
  async remove(id: string): Promise<{ id: string }> {
    const post = await this.getOrThrow(id);
    post.isDeleted = true;
    post.deletedAt = new Date();
    post.published = null;
    await this.tx.run(async (em) => {
      await this.posts.save(post, em);
      await this.posts.syncMedia(post.id, [], [], em);
    });
    return { id };
  }

  private async getOrThrow(id: string): Promise<Post> {
    const post = await this.posts.findActive(id);
    if (!post) throw new NotFoundException('Không tìm thấy bài viết');
    return post;
  }

  private assertPublishable(post: Post) {
    if (!post.title.trim()) throw new BadRequestException('Bài viết cần có tiêu đề');
    if (!plainText(post.content) && !imageMediaIds(post.content).length) {
      throw new BadRequestException('Bài viết chưa có nội dung');
    }
  }

  private async assertCover(mediaId: string | null) {
    if (!mediaId) return;
    const [media] = await this.posts.findImages([mediaId]);
    if (!media || media.kind !== MediaKind.IMAGE) throw new BadRequestException('Ảnh bìa không tồn tại hoặc không phải ảnh');
  }

  private async assertSlugFree(slug: string, exceptId?: string): Promise<string> {
    if (await this.posts.slugTaken(slug, exceptId)) throw new ConflictException('Đường dẫn này đã được bài khác dùng');
    return slug;
  }

  private async uniqueSlug(base: string): Promise<string> {
    for (let i = 1; i < 50; i += 1) {
      const candidate = i === 1 ? base : `${base.slice(0, 114)}-${i}`;
      if (!(await this.posts.slugTaken(candidate))) return candidate;
    }
    return `${base.slice(0, 100)}-${Date.now().toString(36)}`;
  }

  private workingMediaIds(post: Post): string[] {
    return [...imageMediaIds(post.content), ...(post.coverMediaId ? [post.coverMediaId] : [])];
  }

  private liveMediaIds(post: Post): string[] {
    if (!post.published) return [];
    return [...imageMediaIds(post.published.content), ...(post.published.coverMediaId ? [post.published.coverMediaId] : [])];
  }

  private summary(post: Post, coverUrl: string | null): AdminPostSummary {
    return {
      id: post.id,
      slug: post.slug,
      title: post.title,
      state: post.state,
      live: post.published !== null,
      hasUnpublishedChanges: differsFromPublished(post),
      author: brief(post.author),
      reviewer: brief(post.reviewer),
      reviewNote: post.reviewNote,
      coverUrl,
      viewCount: post.viewCount,
      likeCount: post.likeCount,
      commentCount: post.commentCount,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      submittedAt: post.submittedAt,
      publishedAt: post.published ? post.publishedAt : null,
    };
  }

  private async detail(post: Post): Promise<AdminPostDetail> {
    const resolved = await this.images.resolve(post.content, post.coverMediaId, 'signed');
    return {
      ...this.summary(post, resolved.cover?.url ?? null),
      excerpt: post.excerpt,
      content: resolved.content,
      coverMediaId: post.coverMediaId,
      readingMinutes: readingMinutes(post.content),
    };
  }
}
