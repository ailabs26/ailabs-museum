import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, MoreThan, QueryFailedError, Repository } from 'typeorm';
import { BaseRepository } from '../../../common/repository/base.repository';
import { ExhibitsRepository } from '../../exhibits/repositories/exhibits.repository';
import { NewsletterAnnouncedExhibit } from '../entities/newsletter-announced-exhibit.entity';
import { NewsletterSubscriber, SubscriberStatus } from '../entities/newsletter-subscriber.entity';

/** Hiện vật công khai chưa từng vào bản tin, kèm dữ liệu thô để dựng email theo ngôn ngữ. */
export interface NewExhibitRow {
  exhibitId: string;
  roomSlug: string;
  roomName: string;
  roomNameEn: string | null;
  /** `content.name` thô của bản đang xuất bản (chuỗi hoặc object song ngữ). */
  exhibitName: unknown;
}

@Injectable()
export class NewsletterRepository extends BaseRepository<NewsletterSubscriber> {
  constructor(
    @InjectRepository(NewsletterSubscriber) repo: Repository<NewsletterSubscriber>,
    @InjectRepository(NewsletterAnnouncedExhibit) private readonly announced: Repository<NewsletterAnnouncedExhibit>,
    private readonly exhibits: ExhibitsRepository,
  ) {
    super(repo);
  }

  findByEmail(email: string): Promise<NewsletterSubscriber | null> {
    return this.repo.findOne({ where: { email } });
  }

  findByConfirmTokenHash(hash: string): Promise<NewsletterSubscriber | null> {
    return this.repo.findOne({ where: { confirmTokenHash: hash } });
  }

  findByUnsubscribeToken(token: string): Promise<NewsletterSubscriber | null> {
    return this.repo.findOne({ where: { unsubscribeToken: token } });
  }

  /** Thêm người đăng ký mới; `false` nếu email vừa được request khác đăng ký trước (đua nhau cùng lúc). */
  async insertIfAbsent(subscriber: NewsletterSubscriber): Promise<boolean> {
    try {
      await this.repo.insert(subscriber);
      return true;
    } catch (error) {
      if (!(error instanceof QueryFailedError)) throw error;
      const driver = error.driverError as { code?: string; constraint?: string };
      if (driver.code === '23505' && driver.constraint === 'UQ_newsletter_subscribers_email') return false;
      throw error;
    }
  }

  async deleteById(id: string): Promise<void> {
    await this.repo.delete({ id });
  }

  countByStatus(status: SubscriberStatus): Promise<number> {
    return this.repo.count({ where: { status } });
  }

  /** Người đăng ký đang nhận tin, theo lô tăng dần `id` (duyệt hết danh sách mà không giữ cả bảng trong RAM). */
  activeBatch(afterId: string | null, size: number): Promise<NewsletterSubscriber[]> {
    return this.repo.find({
      where: { status: SubscriberStatus.ACTIVE, ...(afterId ? { id: MoreThan(afterId) } : {}) },
      order: { id: 'ASC' },
      take: size,
    });
  }

  /** Xóa đăng ký chưa xác nhận tạo trước `cutoff`; trả số dòng đã xóa. */
  async deleteStalePending(cutoff: Date): Promise<number> {
    const result = await this.repo.delete({ status: SubscriberStatus.PENDING, createdAt: LessThan(cutoff) });
    return result.affected ?? 0;
  }

  /** Hiện vật công khai chưa vào bản tin nào (cùng định nghĩa "công khai" với API khách). */
  async findNewPublicExhibits(limit: number): Promise<NewExhibitRow[]> {
    const rows = await this.exhibits
      .buildPublicSearchIdQuery()
      .leftJoin(NewsletterAnnouncedExhibit, 'announced', 'announced.exhibitId = exhibit.id')
      .andWhere('announced.exhibitId IS NULL')
      .addSelect(['room.slug', 'room.name', 'room.translations', 'publishedRevision.content'])
      .orderBy('room.name', 'ASC')
      .addOrderBy('exhibit.displayOrder', 'ASC')
      .addOrderBy('exhibit.id', 'ASC')
      .take(limit)
      .getMany();
    return rows.map((exhibit) => ({
      exhibitId: exhibit.id,
      roomSlug: exhibit.room.slug,
      roomName: exhibit.room.name,
      roomNameEn: exhibit.room.translations?.name?.en?.trim() || null,
      exhibitName: exhibit.publishedRevision?.content.name ?? null,
    }));
  }

  /** Số hiện vật công khai đang chờ vào bản tin kế tiếp. */
  countNewPublicExhibits(): Promise<number> {
    return this.exhibits
      .buildPublicSearchIdQuery()
      .leftJoin(NewsletterAnnouncedExhibit, 'announced', 'announced.exhibitId = exhibit.id')
      .andWhere('announced.exhibitId IS NULL')
      .getCount();
  }

  /**
   * Đánh dấu "đã thông báo" và trả về các id mà LẦN GỌI NÀY giành được. Hai lần gửi chạy song song
   * (cron + nút "Gửi ngay") không gửi trùng: khóa chính khiến bên đến sau không giành được id nào.
   */
  async claimExhibits(exhibitIds: string[]): Promise<string[]> {
    if (exhibitIds.length === 0) return [];
    const result = await this.announced
      .createQueryBuilder()
      .insert()
      .into(NewsletterAnnouncedExhibit)
      .values(exhibitIds.map((exhibitId) => ({ exhibitId })))
      .orIgnore()
      .returning(['exhibitId'])
      .execute();
    return (result.raw as { exhibit_id: string }[]).map((row) => row.exhibit_id);
  }
}
