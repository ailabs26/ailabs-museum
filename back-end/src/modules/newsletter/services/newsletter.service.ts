import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { createHash, randomBytes } from 'node:crypto';
import { pickLocale, resolveBilingual } from '../../exhibits/utils/bilingual';
import { DigestResult, NewsletterStats, SubscribeNewsletterDto } from '../dto/newsletter.dto';
import { NewsletterLocale, NewsletterSubscriber, SubscriberStatus } from '../entities/newsletter-subscriber.entity';
import { NewExhibitRow, NewsletterRepository } from '../repositories/newsletter.repository';
import { MailService } from './mail.service';
import { buildConfirmEmail, buildDigestEmail, DigestRoom } from './newsletter-templates';

/** Link xác nhận còn hiệu lực trong 48 giờ. */
export const CONFIRM_TTL_MS = 48 * 60 * 60 * 1000;
/** Không gửi lại mail xác nhận cho cùng một email trong 10 phút (chống dùng form để spam hộp thư người khác). */
export const CONFIRM_RESEND_COOLDOWN_MS = 10 * 60 * 1000;
/** Đăng ký chưa xác nhận quá 7 ngày bị xóa — không giữ email người chưa đồng ý hẳn. */
export const PENDING_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
/** Tối đa hiện vật trong một bản tin; phần còn lại vào bản tin sau. */
export const DIGEST_MAX_EXHIBITS = 100;
const RECIPIENT_BATCH = 100;

/** Câu trả lời giống nhau cho mọi lượt đăng ký: không ai dò được email nào đã đăng ký. */
export const SUBSCRIBE_ACCEPTED = { status: 'pending_confirmation' } as const;

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Nhóm hiện vật mới theo phòng, tên theo ngôn ngữ người nhận (thiếu thì về tiếng Việt). */
export function groupDigestRooms(rows: NewExhibitRow[], locale: NewsletterLocale): DigestRoom[] {
  const rooms = new Map<string, DigestRoom>();
  for (const row of rows) {
    let room = rooms.get(row.roomSlug);
    if (!room) {
      room = { slug: row.roomSlug, name: (locale === 'en' && row.roomNameEn) || row.roomName, exhibits: [] };
      rooms.set(row.roomSlug, room);
    }
    const name = pickLocale(resolveBilingual(row.exhibitName), locale).text ?? '—';
    room.exhibits.push({ id: row.exhibitId, name });
  }
  return [...rooms.values()];
}

@Injectable()
export class NewsletterService {
  private readonly logger = new Logger(NewsletterService.name);
  private readonly origin: string;
  private digestRunning = false;

  constructor(
    private readonly repo: NewsletterRepository,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.origin = config.getOrThrow<string>('app.frontendOrigin').replace(/\/+$/, '');
  }

  /**
   * Đăng ký: tạo/cập nhật bản ghi `pending` và gửi mail xác nhận. Honeypot, email đã active, hay vừa gửi
   * mail xác nhận đều trả cùng một câu trả lời nhưng không gửi gì. Chưa gửi được mail → 503, không lưu email.
   */
  async subscribe(dto: SubscribeNewsletterDto, now = new Date()): Promise<typeof SUBSCRIBE_ACCEPTED> {
    if (dto.website?.trim()) return SUBSCRIBE_ACCEPTED;
    if (!this.mail.canSend) {
      this.logger.warn('Từ chối đăng ký nhận tin: chưa cấu hình SMTP');
      throw new ServiceUnavailableException('Chức năng nhận tin tạm thời chưa khả dụng');
    }
    const email = dto.email.trim().toLowerCase();
    const locale = dto.locale ?? 'vi';

    let subscriber = await this.repo.findByEmail(email);
    if (subscriber?.status === SubscriberStatus.ACTIVE) return SUBSCRIBE_ACCEPTED;
    if (subscriber?.confirmSentAt && now.getTime() - subscriber.confirmSentAt.getTime() < CONFIRM_RESEND_COOLDOWN_MS) {
      return SUBSCRIBE_ACCEPTED;
    }

    const token = newToken();
    const confirm = {
      locale,
      confirmTokenHash: hashToken(token),
      confirmExpiresAt: new Date(now.getTime() + CONFIRM_TTL_MS),
      consentedAt: now,
    };
    if (subscriber) {
      await this.repo.update(subscriber.id, confirm);
    } else {
      subscriber = this.repo.create({ email, status: SubscriberStatus.PENDING, unsubscribeToken: newToken(), ...confirm });
      if (!(await this.repo.insertIfAbsent(subscriber))) return SUBSCRIBE_ACCEPTED;
    }

    try {
      await this.mail.send(buildConfirmEmail(email, locale, this.origin, token));
    } catch (error) {
      this.logger.error('Gửi mail xác nhận thất bại', error instanceof Error ? error.stack : String(error));
      throw new ServiceUnavailableException('Chưa gửi được email xác nhận, vui lòng thử lại sau');
    }
    // Chỉ tính cooldown khi mail đã đi: gửi lỗi thì khách thử lại ngay được.
    await this.repo.update(subscriber.id, { confirmSentAt: now });
    return SUBSCRIBE_ACCEPTED;
  }

  /** Bấm link xác nhận → `active`. Token dùng một lần; sai hoặc hết hạn → 400. */
  async confirm(token: string, now = new Date()): Promise<{ status: 'confirmed' }> {
    const subscriber = await this.repo.findByConfirmTokenHash(hashToken(token));
    if (!subscriber || !subscriber.confirmExpiresAt || subscriber.confirmExpiresAt <= now) {
      throw new BadRequestException('Link xác nhận không hợp lệ hoặc đã hết hạn');
    }
    await this.repo.update(subscriber.id, {
      status: SubscriberStatus.ACTIVE,
      confirmedAt: now,
      confirmTokenHash: null,
      confirmExpiresAt: null,
    });
    return { status: 'confirmed' };
  }

  /** Hủy đăng ký = xóa hẳn email. Luôn trả thành công (bấm lại link cũ không báo lỗi, không lộ gì). */
  async unsubscribe(token: string): Promise<{ status: 'unsubscribed' }> {
    const subscriber = await this.repo.findByUnsubscribeToken(token);
    if (subscriber) await this.repo.deleteById(subscriber.id);
    return { status: 'unsubscribed' };
  }

  async stats(): Promise<NewsletterStats> {
    const [activeSubscribers, pendingSubscribers, newExhibits] = await Promise.all([
      this.repo.countByStatus(SubscriberStatus.ACTIVE),
      this.repo.countByStatus(SubscriberStatus.PENDING),
      this.repo.countNewPublicExhibits(),
    ]);
    return { activeSubscribers, pendingSubscribers, newExhibits, mailLive: this.mail.isLive };
  }

  /**
   * Gửi bản tin hiện vật mới cho mọi người đăng ký active. Hiện vật được "giành" trước khi gửi nên
   * không ai nhận trùng; không có người đăng ký thì hiện vật vẫn được đánh dấu (khỏi gửi dồn về sau).
   * Lỗi gửi tới một người không chặn những người khác. Chưa gửi được mail → 503 và không giành hiện vật,
   * để chúng còn trong hàng đợi khi SMTP được cấu hình.
   */
  async sendDigest(): Promise<DigestResult> {
    if (!this.mail.canSend) throw new ServiceUnavailableException('Chưa cấu hình SMTP nên không gửi được bản tin');
    if (this.digestRunning) throw new ConflictException('Bản tin đang được gửi, vui lòng đợi');
    this.digestRunning = true;
    try {
      const candidates = await this.repo.findNewPublicExhibits(DIGEST_MAX_EXHIBITS);
      const claimed = new Set(await this.repo.claimExhibits(candidates.map((row) => row.exhibitId)));
      const rows = candidates.filter((row) => claimed.has(row.exhibitId));
      if (rows.length === 0) return { exhibits: 0, recipients: 0, failed: 0 };

      const roomsByLocale: Record<NewsletterLocale, DigestRoom[]> = {
        vi: groupDigestRooms(rows, 'vi'),
        en: groupDigestRooms(rows, 'en'),
      };
      let recipients = 0;
      let failed = 0;
      let afterId: string | null = null;
      for (;;) {
        const batch: NewsletterSubscriber[] = await this.repo.activeBatch(afterId, RECIPIENT_BATCH);
        if (batch.length === 0) break;
        for (const subscriber of batch) {
          try {
            await this.mail.send(
              buildDigestEmail(subscriber.email, subscriber.locale, this.origin, subscriber.unsubscribeToken, roomsByLocale[subscriber.locale]),
            );
            recipients += 1;
          } catch (error) {
            failed += 1;
            this.logger.warn(`Gửi bản tin tới người đăng ký ${subscriber.id} thất bại: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        afterId = batch[batch.length - 1].id;
      }
      this.logger.log(`Bản tin: ${rows.length} hiện vật mới, gửi ${recipients} người, lỗi ${failed}`);
      return { exhibits: rows.length, recipients, failed };
    } finally {
      this.digestRunning = false;
    }
  }

  /** Bản tin tự động mỗi sáng 8:00 giờ Việt Nam; không có hiện vật mới hoặc chưa có SMTP thì không gửi gì. */
  @Cron('0 8 * * *', { name: 'newsletter-digest', timeZone: 'Asia/Ho_Chi_Minh' })
  async handleDigestCron(): Promise<void> {
    // Chế độ xem trước của dev cũng bỏ qua: cron không được đánh dấu hiện vật khi chưa ai nhận mail.
    if (!this.mail.isLive) {
      this.logger.warn('Bỏ qua bản tin tự động: chưa cấu hình SMTP');
      return;
    }
    try {
      await this.sendDigest();
    } catch (error) {
      this.logger.error('Gửi bản tin tự động thất bại', error instanceof Error ? error.stack : String(error));
    }
  }

  /** Dọn đăng ký chưa xác nhận quá hạn lưu. */
  @Cron('15 3 * * *', { name: 'newsletter-pending-cleanup' })
  async handleCleanupCron(now = new Date()): Promise<number> {
    try {
      const deleted = await this.repo.deleteStalePending(new Date(now.getTime() - PENDING_RETENTION_MS));
      if (deleted) this.logger.log(`Đã xóa ${deleted} đăng ký nhận tin chưa xác nhận`);
      return deleted;
    } catch (error) {
      this.logger.error('Dọn đăng ký nhận tin thất bại', error instanceof Error ? error.stack : String(error));
      return 0;
    }
  }
}
