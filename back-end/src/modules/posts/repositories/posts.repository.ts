import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, In, Repository } from 'typeorm';
import { BaseRepository } from '../../../common/repository/base.repository';
import { Paginated } from '../../../common/types/paginated.type';
import { Media } from '../../media/entities/media.entity';
import { ListPostsQueryDto } from '../dto/list-posts-query.dto';
import { PostLike } from '../entities/post-like.entity';
import { PostMedia } from '../entities/post-media.entity';
import { Post } from '../entities/post.entity';

/** Ký tự đặc biệt của ILIKE được thoát để từ khóa "50%" tìm đúng chữ "50%". */
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

@Injectable()
export class PostsRepository extends BaseRepository<Post> {
  constructor(
    @InjectRepository(Post) repo: Repository<Post>,
    @InjectRepository(PostLike) private readonly likes: Repository<PostLike>,
    @InjectRepository(PostMedia) private readonly postMedia: Repository<PostMedia>,
    @InjectRepository(Media) private readonly media: Repository<Media>,
  ) {
    super(repo);
  }

  /** Danh sách CMS: bài chưa xóa, mới sửa lên trước, kèm tác giả/người duyệt. */
  async listAdmin(query: ListPostsQueryDto): Promise<Paginated<Post>> {
    const page = Math.max(1, query.page);
    const pageSize = Math.min(100, Math.max(1, query.pageSize));
    const qb = this.repo
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author')
      .leftJoinAndSelect('post.reviewer', 'reviewer')
      .where('post.isDeleted = false');
    if (query.state) qb.andWhere('post.state = :state', { state: query.state });
    if (query.live) qb.andWhere('post.published IS NOT NULL');
    const q = query.q?.trim();
    if (q) {
      qb.andWhere(new Brackets((w) => {
        w.where("post.title ILIKE :q ESCAPE '\\'", { q: likePattern(q) })
          .orWhere("post.slug ILIKE :q ESCAPE '\\'", { q: likePattern(q) });
      }));
    }
    const [items, total] = await qb
      .orderBy('post.updatedAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return { items, total, page, pageSize };
  }

  findActive(id: string, manager?: EntityManager): Promise<Post | null> {
    return this.scoped(manager).findOne({
      where: { id, isDeleted: false },
      relations: { author: true, reviewer: true },
    });
  }

  countLive(): Promise<number> {
    return this.repo.createQueryBuilder('post').where('post.isDeleted = false').andWhere('post.published IS NOT NULL').getCount();
  }

  async slugTaken(slug: string, exceptId?: string): Promise<boolean> {
    const qb = this.repo.createQueryBuilder('post').where('post.slug = :slug', { slug }).andWhere('post.isDeleted = false');
    if (exceptId) qb.andWhere('post.id <> :exceptId', { exceptId });
    return qb.getExists();
  }

  /** Bài đang hiển thị với khách, mới đăng lên trước. */
  async listPublic(page: number, pageSize: number): Promise<Paginated<Post>> {
    const [items, total] = await this.repo
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author')
      .where('post.isDeleted = false')
      .andWhere('post.published IS NOT NULL')
      .orderBy('post.publishedAt', 'DESC')
      .addOrderBy('post.id', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return { items, total, page, pageSize };
  }

  findPublicBySlug(slug: string): Promise<Post | null> {
    return this.repo
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author')
      .where('post.slug = :slug', { slug })
      .andWhere('post.isDeleted = false')
      .andWhere('post.published IS NOT NULL')
      .getOne();
  }

  /** Ghi lại toàn bộ media bài đang dùng: `live` = thuộc bản đã xuất bản. */
  async syncMedia(postId: string, workingIds: string[], liveIds: string[], manager?: EntityManager): Promise<void> {
    const repo = manager ? manager.getRepository(PostMedia) : this.postMedia;
    await repo.delete({ postId });
    const live = new Set(liveIds);
    const all = [...new Set([...workingIds, ...liveIds])];
    if (!all.length) return;
    // Chỉ ghi media còn tồn tại (id lạ/đã xóa hẳn sẽ vi phạm FK).
    const existing = await (manager ? manager.getRepository(Media) : this.media).find({ select: { id: true }, where: { id: In(all) } });
    if (!existing.length) return;
    await repo.insert(existing.map(({ id }) => ({ postId, mediaId: id, live: live.has(id) })));
  }

  /** Ảnh còn dùng được (ảnh, chưa xóa mềm) theo id. */
  findImages(ids: string[]): Promise<Media[]> {
    if (!ids.length) return Promise.resolve([]);
    return this.media.find({ where: { id: In(ids), isDeleted: false } });
  }

  hasLiked(postId: string, visitorHash: string): Promise<boolean> {
    return this.likes.exists({ where: { postId, visitorHash } });
  }

  /** Bật/tắt tim trong một giao dịch; bộ đếm cập nhật cùng lúc nên luôn khớp số dòng. */
  toggleLike(postId: string, visitorHash: string): Promise<{ liked: boolean; likeCount: number }> {
    return this.repo.manager.transaction(async (em) => {
      const inserted: unknown[] = await em.query(
        'INSERT INTO post_likes (post_id, visitor_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING post_id',
        [postId, visitorHash],
      );
      const liked = inserted.length > 0;
      if (!liked) await em.query('DELETE FROM post_likes WHERE post_id = $1 AND visitor_hash = $2', [postId, visitorHash]);
      // UPDATE … RETURNING: TypeORM trả `[rows, affected]`, khác INSERT ở trên (trả thẳng rows).
      const [[row]]: [{ like_count: number }[], number] = await em.query(
        `UPDATE posts SET like_count = GREATEST(0, like_count + $2) WHERE id = $1 RETURNING like_count`,
        [postId, liked ? 1 : -1],
      );
      return { liked, likeCount: Number(row?.like_count ?? 0) };
    });
  }

  async incrementViews(postId: string): Promise<void> {
    await this.repo.increment({ id: postId }, 'viewCount', 1);
  }
}
