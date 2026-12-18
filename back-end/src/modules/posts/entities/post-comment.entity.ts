import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Post } from './post.entity';

/** Bình luận của khách chờ kiểm duyệt; chỉ `approved` hiện trên trang công khai. */
export enum PostCommentStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

@Entity('post_comments')
@Index('IDX_post_comments_post_status_created', ['postId', 'status', 'createdAt'])
@Index('IDX_post_comments_status_created', ['status', 'createdAt'])
@Index('IDX_post_comments_visitor_created', ['visitorHash', 'createdAt'])
@Check('CHK_post_comments_status', '"status" IN (\'pending\', \'approved\', \'rejected\')')
export class PostComment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'post_id', type: 'uuid' })
  postId!: string;

  @ManyToOne(() => Post, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'post_id', foreignKeyConstraintName: 'FK_post_comments_post' })
  post!: Post;

  @Column({ name: 'author_name', type: 'varchar', length: 80 })
  authorName!: string;

  @Column({ type: 'text' })
  body!: string;

  @Column({ type: 'varchar', length: 12, default: PostCommentStatus.PENDING })
  status!: PostCommentStatus;

  /** Băm mã thiết bị gửi bình luận — để giới hạn spam theo thiết bị, không định danh người gửi. */
  @Column({ name: 'visitor_hash', type: 'char', length: 64 })
  visitorHash!: string;

  @Column({ name: 'moderated_by', type: 'uuid', nullable: true })
  moderatedById!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'moderated_by', foreignKeyConstraintName: 'FK_post_comments_moderator' })
  moderatedBy!: User | null;

  @Column({ name: 'moderated_at', type: 'timestamptz', nullable: true })
  moderatedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
