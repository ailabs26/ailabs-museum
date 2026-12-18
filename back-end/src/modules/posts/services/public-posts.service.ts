import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Paginated } from '../../../common/types/paginated.type';
import { PostDoc } from '../content/post-content';
import { CreateCommentDto } from '../dto/public-post.dto';
import { PostCommentStatus } from '../entities/post-comment.entity';
import { Post } from '../entities/post.entity';
import { PostCommentsRepository } from '../repositories/post-comments.repository';
import { PostsRepository } from '../repositories/posts.repository';
import { PostMediaUrlsService } from './post-media-urls.service';

export interface PublicPostCard {
  slug: string;
  title: string;
  excerpt: string;
  cover: { url: string; width: number | null; height: number | null; alt: string | null } | null;
  author: string | null;
  publishedAt: Date | null;
  readingMinutes: number;
  likeCount: number;
  commentCount: number;
}

export interface PublicPostDetail extends PublicPostCard {
  content: PostDoc;
  viewCount: number;
  liked: boolean;
}

export interface PublicComment { id: string; authorName: string; body: string; createdAt: Date }

/** Mỗi thiết bị gửi tối đa ngần này bình luận trong cửa sổ dưới đây. */
export const COMMENT_BURST = 3;
export const COMMENT_WINDOW_MS = 10 * 60_000;

/** Băm mã thiết bị (có tiền tố riêng của phân hệ) — không lưu mã gốc. */
export const visitorHash = (visitorId: string) => createHash('sha256').update(`posts:${visitorId}`).digest('hex');

/** Bài viết phía khách: chỉ đọc bản đã xuất bản (`posts.published`), không bao giờ lộ bản nháp. */
@Injectable()
export class PublicPostsService {
  constructor(
    private readonly posts: PostsRepository,
    private readonly comments: PostCommentsRepository,
    private readonly images: PostMediaUrlsService,
  ) {}

  async list(page: number, pageSize: number): Promise<Paginated<PublicPostCard>> {
    const result = await this.posts.listPublic(page, Math.min(pageSize, 50));
    const covers = await this.images.covers(result.items.map((p) => p.published!.coverMediaId), 'public');
    return {
      ...result,
      items: result.items.map((post) => this.card(post, post.published!.coverMediaId ? covers.get(post.published!.coverMediaId) ?? null : null)),
    };
  }

  async get(slug: string, visitorId?: string): Promise<PublicPostDetail> {
    const post = await this.getOrThrow(slug);
    const published = post.published!;
    const resolved = await this.images.resolve(published.content, published.coverMediaId, 'public');
    return {
      ...this.card(post, resolved.cover),
      content: resolved.content,
      viewCount: post.viewCount,
      liked: visitorId ? await this.posts.hasLiked(post.id, visitorHash(visitorId)) : false,
    };
  }

  async toggleLike(slug: string, visitorId: string): Promise<{ liked: boolean; likeCount: number }> {
    const post = await this.getOrThrow(slug);
    return this.posts.toggleLike(post.id, visitorHash(visitorId));
  }

  async view(slug: string): Promise<{ ok: true }> {
    const post = await this.getOrThrow(slug);
    await this.posts.incrementViews(post.id);
    return { ok: true };
  }

  async listComments(slug: string, page: number, pageSize: number): Promise<Paginated<PublicComment>> {
    const post = await this.getOrThrow(slug);
    const result = await this.comments.listApproved(post.id, page, Math.min(pageSize, 50));
    return {
      ...result,
      items: result.items.map((c) => ({ id: c.id, authorName: c.authorName, body: c.body, createdAt: c.createdAt })),
    };
  }

  /** Gửi bình luận: luôn vào hàng chờ duyệt; bot (ô bẫy có chữ) nhận cùng phản hồi nhưng không được lưu. */
  async comment(slug: string, dto: CreateCommentDto, now = new Date()): Promise<{ status: PostCommentStatus }> {
    const post = await this.getOrThrow(slug);
    if (dto.website) return { status: PostCommentStatus.PENDING };
    const hash = visitorHash(dto.visitorId);
    const recent = await this.comments.countRecentByVisitor(hash, new Date(now.getTime() - COMMENT_WINDOW_MS));
    if (recent >= COMMENT_BURST) {
      throw new HttpException('Bạn gửi bình luận hơi nhanh, hãy thử lại sau ít phút', HttpStatus.TOO_MANY_REQUESTS);
    }
    await this.comments.save(this.comments.create({
      postId: post.id,
      authorName: dto.authorName,
      body: dto.body,
      visitorHash: hash,
      status: PostCommentStatus.PENDING,
    }));
    return { status: PostCommentStatus.PENDING };
  }

  private async getOrThrow(slug: string): Promise<Post> {
    const post = await this.posts.findPublicBySlug(slug);
    if (!post?.published) throw new NotFoundException('Không tìm thấy bài viết');
    return post;
  }

  private card(post: Post, cover: PublicPostCard['cover']): PublicPostCard {
    const published = post.published!;
    return {
      slug: post.slug,
      title: published.title,
      excerpt: published.excerpt,
      cover,
      author: post.author?.displayName ?? null,
      publishedAt: post.publishedAt,
      readingMinutes: published.readingMinutes,
      likeCount: post.likeCount,
      commentCount: post.commentCount,
    };
  }
}
