import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Media } from '../../media/entities/media.entity';
import { User } from '../../users/entities/user.entity';
import type { PostDoc } from '../content/post-content';

/**
 * Trạng thái của BẢN ĐANG SOẠN (working copy):
 * draft → (submit) in_review → (publish) published | (reject) rejected → sửa → draft …
 * Bản khách đang đọc nằm riêng ở cột `published` nên sửa một bài đã đăng không làm bài biến mất
 * khỏi trang công khai cho tới khi bản mới được duyệt.
 */
export enum PostState {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
}

/** Bản đã duyệt mà khách đang đọc. */
export interface PublishedPost {
  title: string;
  excerpt: string;
  content: PostDoc;
  coverMediaId: string | null;
  readingMinutes: number;
}

@Entity('posts')
@Index('IDX_posts_slug_live', ['slug'], { unique: true, where: '"is_deleted" = false' })
@Index('IDX_posts_state_updated', ['state', 'updatedAt'])
@Index('IDX_posts_published_at', ['publishedAt'], { where: '"published" IS NOT NULL AND "is_deleted" = false' })
@Check('CHK_posts_state', '"state" IN (\'draft\', \'in_review\', \'rejected\', \'published\')')
export class Post {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 140 })
  slug!: string;

  @Column({ type: 'varchar', length: 200 })
  title!: string;

  /** Đoạn trích tự nhập; null = tự sinh từ nội dung khi xuất bản. */
  @Column({ type: 'varchar', length: 400, nullable: true })
  excerpt!: string | null;

  @Column({ type: 'jsonb' })
  content!: PostDoc;

  @Column({ name: 'cover_media_id', type: 'uuid', nullable: true })
  coverMediaId!: string | null;

  @ManyToOne(() => Media, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cover_media_id', foreignKeyConstraintName: 'FK_posts_cover_media' })
  cover!: Media | null;

  @Column({ type: 'varchar', length: 16, default: PostState.DRAFT })
  state!: PostState;

  @Column({ type: 'jsonb', nullable: true })
  published!: PublishedPost | null;

  /** Lần đầu xuất bản (giữ nguyên khi cập nhật bản mới) — dùng để sắp xếp bài trên trang khách. */
  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt!: Date | null;

  @Column({ name: 'author_id', type: 'uuid' })
  authorId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'author_id', foreignKeyConstraintName: 'FK_posts_author' })
  author!: User;

  @Column({ name: 'reviewer_id', type: 'uuid', nullable: true })
  reviewerId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewer_id', foreignKeyConstraintName: 'FK_posts_reviewer' })
  reviewer!: User | null;

  /** Lý do từ chối gần nhất (xóa khi gửi duyệt lại). */
  @Column({ name: 'review_note', type: 'text', nullable: true })
  reviewNote!: string | null;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt!: Date | null;

  @Column({ name: 'view_count', type: 'integer', default: 0 })
  viewCount!: number;

  @Column({ name: 'like_count', type: 'integer', default: 0 })
  likeCount!: number;

  /** Số bình luận đã duyệt. */
  @Column({ name: 'comment_count', type: 'integer', default: 0 })
  commentCount!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted!: boolean;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;
}
