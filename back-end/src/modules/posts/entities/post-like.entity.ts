import { CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Post } from './post.entity';

/** Một lượt tim = một thiết bị khách (băm mã thiết bị ngẫu nhiên, không lưu mã gốc). */
@Entity('post_likes')
export class PostLike {
  @PrimaryColumn({ name: 'post_id', type: 'uuid' })
  postId!: string;

  @ManyToOne(() => Post, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'post_id', foreignKeyConstraintName: 'FK_post_likes_post' })
  post!: Post;

  @PrimaryColumn({ name: 'visitor_hash', type: 'char', length: 64 })
  visitorHash!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
