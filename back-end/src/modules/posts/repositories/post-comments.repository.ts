import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, MoreThan, Repository } from 'typeorm';
import { BaseRepository } from '../../../common/repository/base.repository';
import { Paginated } from '../../../common/types/paginated.type';
import { ListCommentsQueryDto } from '../dto/list-posts-query.dto';
import { PostComment, PostCommentStatus } from '../entities/post-comment.entity';

@Injectable()
export class PostCommentsRepository extends BaseRepository<PostComment> {
  constructor(@InjectRepository(PostComment) repo: Repository<PostComment>) {
    super(repo);
  }

  /** Hàng đợi kiểm duyệt: cũ nhất lên trước với bình luận chờ duyệt, còn lại mới nhất lên trước. */
  async listAdmin(query: ListCommentsQueryDto): Promise<Paginated<PostComment>> {
    const page = Math.max(1, query.page);
    const pageSize = Math.min(100, Math.max(1, query.pageSize));
    const qb = this.repo
      .createQueryBuilder('comment')
      .leftJoinAndSelect('comment.post', 'post')
      .leftJoinAndSelect('comment.moderatedBy', 'moderator')
      .where('post.isDeleted = false');
    if (query.status) qb.andWhere('comment.status = :status', { status: query.status });
    if (query.postId) qb.andWhere('comment.postId = :postId', { postId: query.postId });
    const [items, total] = await qb
      .orderBy('comment.createdAt', query.status === PostCommentStatus.PENDING ? 'ASC' : 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return { items, total, page, pageSize };
  }

  /** Bình luận đã duyệt của một bài, cũ trước mới sau (đọc như một cuộc trò chuyện). */
  async listApproved(postId: string, page: number, pageSize: number): Promise<Paginated<PostComment>> {
    const [items, total] = await this.repo.findAndCount({
      where: { postId, status: PostCommentStatus.APPROVED },
      order: { createdAt: 'ASC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { items, total, page, pageSize };
  }

  countRecentByVisitor(visitorHash: string, since: Date): Promise<number> {
    return this.repo.count({ where: { visitorHash, createdAt: MoreThan(since) } });
  }

  countPending(): Promise<number> {
    return this.repo.count({ where: { status: PostCommentStatus.PENDING } });
  }

  /** Đếm lại số bình luận đã duyệt của bài (sau mỗi lần duyệt/ẩn/xóa). */
  async refreshCount(postId: string, manager?: EntityManager): Promise<void> {
    await (manager ?? this.repo.manager).query(
      `UPDATE posts SET comment_count = (SELECT count(*) FROM post_comments WHERE post_id = $1 AND status = 'approved') WHERE id = $1`,
      [postId],
    );
  }
}
