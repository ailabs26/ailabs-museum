import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Exhibit } from '../../exhibits/entities/exhibit.entity';

/**
 * Hiện vật đã được đưa vào một bản tin (hoặc đã công khai trước khi có tính năng). Ẩn rồi hiện lại,
 * hay xuất bản bản sửa, không làm hiện vật "mới" lần nữa. Khóa chính giúp claim chống gửi trùng.
 */
@Entity('newsletter_announced_exhibits')
export class NewsletterAnnouncedExhibit {
  @PrimaryColumn({ name: 'exhibit_id', type: 'uuid' })
  exhibitId!: string;

  @ManyToOne(() => Exhibit, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exhibit_id', foreignKeyConstraintName: 'FK_newsletter_announced_exhibits_exhibit' })
  exhibit!: Exhibit;

  @Column({ name: 'announced_at', type: 'timestamptz', default: () => 'now()' })
  announcedAt!: Date;
}
