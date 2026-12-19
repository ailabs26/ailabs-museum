import { Injectable, NotFoundException } from '@nestjs/common';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { AuthUser } from '../../../common/types/auth-user.type';
import { Paginated } from '../../../common/types/paginated.type';
import { ListCommentsQueryDto } from '../dto/list-posts-query.dto';
import { PostComment, PostCommentStatus } from '../entities/post-comment.entity';
import { PostCommentsRepository } from '../repositories/post-comments.repository';

export interface AdminComment {
  id: string;
  authorName: string;
  body: string;
  status: PostCommentStatus;
  createdAt: Date;
  moderatedAt: Date | null;
  moderatedBy: { id: string; displayName: string } | null;
  post: { id: string; slug: string; title: string } | null;
}

/** Kiểm duyệt bình luận của khách; số bình luận hiển thị của bài luôn được đếm lại sau mỗi thay đổi. */
@Injectable()
export class PostCommentsService {
  constructor(
    private readonly comments: PostCommentsRepository,
    private readonly tx: TransactionManager,
  ) {}

  async list(query: ListCommentsQueryDto): Promise<Paginated<AdminComment>> {
    const result = await this.comments.listAdmin(query);
    return { ...result, items: result.items.map((c) => this.toResponse(c)) };
  }

  approve(id: string, actor: AuthUser) {
    return this.setStatus(id, PostCommentStatus.APPROVED, actor);
  }

  reject(id: string, actor: AuthUser) {
    return this.setStatus(id, PostCommentStatus.REJECTED, actor);
  }

  async remove(id: string): Promise<{ id: string }> {
    const comment = await this.getOrThrow(id);
    await this.tx.run(async (em) => {
      await this.comments.remove(comment, em);
      await this.comments.refreshCount(comment.postId, em);
    });
    return { id };
  }

  private async setStatus(id: string, status: PostCommentStatus, actor: AuthUser): Promise<AdminComment> {
    const comment = await this.getOrThrow(id);
    comment.status = status;
    comment.moderatedById = actor.id;
    comment.moderatedBy = null;
    comment.moderatedAt = new Date();
    await this.tx.run(async (em) => {
      await this.comments.save(comment, em);
      await this.comments.refreshCount(comment.postId, em);
    });
    return this.toResponse({ ...comment, moderatedBy: { id: actor.id, displayName: actor.displayName } } as PostComment);
  }

  private async getOrThrow(id: string): Promise<PostComment> {
    const comment = await this.comments.findById(id, ['post']);
    if (!comment) throw new NotFoundException('Không tìm thấy bình luận');
    return comment;
  }

  private toResponse(c: PostComment): AdminComment {
    return {
      id: c.id,
      authorName: c.authorName,
      body: c.body,
      status: c.status,
      createdAt: c.createdAt,
      moderatedAt: c.moderatedAt,
      moderatedBy: c.moderatedBy ? { id: c.moderatedBy.id, displayName: c.moderatedBy.displayName } : null,
      post: c.post ? { id: c.post.id, slug: c.post.slug, title: c.post.title } : null,
    };
  }
}
