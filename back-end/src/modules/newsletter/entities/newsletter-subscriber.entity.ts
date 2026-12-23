import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Trạng thái đăng ký: `pending` chờ bấm link xác nhận, `active` đang nhận bản tin. Hủy đăng ký = xóa hẳn. */
export enum SubscriberStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
}

/** Ngôn ngữ của email gửi đi (giao diện khách có 6 ngôn ngữ, mail chỉ có vi/en). */
export type NewsletterLocale = 'vi' | 'en';

/**
 * Người đăng ký nhận bản tin hiện vật mới (khách, không cần tài khoản). Chỉ lưu tối thiểu theo
 * Nghị định 13/2023: email, ngôn ngữ, thời điểm đồng ý. Token xác nhận chỉ lưu hash SHA-256.
 */
@Entity('newsletter_subscribers')
@Index('UQ_newsletter_subscribers_email', ['email'], { unique: true })
@Index('UQ_newsletter_subscribers_unsubscribe_token', ['unsubscribeToken'], { unique: true })
@Index('UQ_newsletter_subscribers_confirm_token', ['confirmTokenHash'], {
  unique: true,
  where: '"confirm_token_hash" IS NOT NULL',
})
@Check('CHK_newsletter_subscribers_status', '"status" IN (\'pending\', \'active\')')
@Check('CHK_newsletter_subscribers_locale', '"locale" IN (\'vi\', \'en\')')
export class NewsletterSubscriber {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Đã chuẩn hóa: cắt khoảng trắng + chữ thường. */
  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ type: 'varchar', length: 2, default: 'vi' })
  locale!: NewsletterLocale;

  @Column({ type: 'varchar', length: 12, default: SubscriberStatus.PENDING })
  status!: SubscriberStatus;

  /** SHA-256 (hex) của token trong link xác nhận; null sau khi đã xác nhận. */
  @Column({ name: 'confirm_token_hash', type: 'char', length: 64, nullable: true })
  confirmTokenHash!: string | null;

  @Column({ name: 'confirm_expires_at', type: 'timestamptz', nullable: true })
  confirmExpiresAt!: Date | null;

  /** Lần gửi mail xác nhận gần nhất — chặn gửi lại liên tục cho cùng một địa chỉ. */
  @Column({ name: 'confirm_sent_at', type: 'timestamptz', nullable: true })
  confirmSentAt!: Date | null;

  /** Token trong link hủy ở mọi email; chỉ cho phép hủy đăng ký nên lưu nguyên để chèn vào mail. */
  @Column({ name: 'unsubscribe_token', type: 'varchar', length: 64 })
  unsubscribeToken!: string;

  /** Thời điểm khách tích ô đồng ý nhận tin. */
  @Column({ name: 'consented_at', type: 'timestamptz' })
  consentedAt!: Date;

  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
