import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Media } from '../../media/entities/media.entity';
import { Post } from './post.entity';

/**
 * Media (ảnh bìa + ảnh trong bài) mà một bài đang dùng, đồng bộ mỗi lần lưu/xuất bản.
 * `live` = ảnh thuộc bản đã xuất bản → được phân phối công khai (xem `MediaRepository.isPubliclyReferenced`);
 * mọi dòng (kể cả bản nháp) giữ media khỏi bị dọn rác.
 */
@Entity('post_media')
@Index('IDX_post_media_media', ['mediaId'])
export class PostMedia {
  @PrimaryColumn({ name: 'post_id', type: 'uuid' })
  postId!: string;

  @ManyToOne(() => Post, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'post_id', foreignKeyConstraintName: 'FK_post_media_post' })
  post!: Post;

  @PrimaryColumn({ name: 'media_id', type: 'uuid' })
  mediaId!: string;

  @ManyToOne(() => Media, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'media_id', foreignKeyConstraintName: 'FK_post_media_media' })
  media!: Media;

  @Column({ type: 'boolean', default: false })
  live!: boolean;
}
