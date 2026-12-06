import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Paginated } from '../../../common/types/paginated.type';
import { AuditLog } from '../entities/audit-log.entity';
import { BaseRepository } from '../../../common/repository/base.repository';
import { countRows } from '../../../common/repository/count-rows';

/** Bộ lọc nhật ký dùng chung cho danh sách và xuất CSV. */
export interface AuditFilter {
  actorId?: string;
  action?: string;
  resourceType?: string;
  from?: Date;
  to?: Date;
}

export interface ListAuditOptions extends AuditFilter {
  page: number;
  pageSize: number;
}

@Injectable()
export class AuditRepository extends BaseRepository<AuditLog> {
  constructor(@InjectRepository(AuditLog) repo: Repository<AuditLog>) {
    super(repo);
  }

  async listPaginated(options: ListAuditOptions): Promise<Paginated<AuditLog>> {
    const page = Math.max(1, options.page);
    const pageSize = Math.max(1, options.pageSize);

    // `actor` là quan hệ nhiều-một nên join không nhân dòng: dùng offset/limit thẳng thay vì skip/take
    // (skip/take khi có join làm TypeORM bọc thêm SELECT DISTINCT trên toàn bộ kết quả).
    // Đếm bằng truy vấn riêng không join `users`, dạng COUNT(*) thay vì COUNT(DISTINCT id) của getCount()
    // (xem `countRows`); index `(occurred_at, id)` / `(actor_id, …)` / `(action, …)` phục vụ cả trang và phép đếm.
    const [items, total] = await Promise.all([
      this.filtered(options).offset((page - 1) * pageSize).limit(pageSize).getMany(),
      countRows(this.applyFilters(this.repo.createQueryBuilder('audit'), options)),
    ]);

    return { items, total, page, pageSize };
  }

  /** Tối đa `limit` bản ghi khớp bộ lọc, mới nhất trước (xuất CSV). */
  listForExport(filter: AuditFilter, limit: number): Promise<AuditLog[]> {
    return this.filtered(filter).limit(limit).getMany();
  }

  /** Danh sách đã lọc, mới nhất trước, kèm actor (chỉ các cột trả về cho CMS, không nạp passwordHash). */
  private filtered(options: AuditFilter): SelectQueryBuilder<AuditLog> {
    const query = this.repo
      .createQueryBuilder('audit')
      .leftJoin('audit.actor', 'actor')
      .addSelect(['actor.id', 'actor.email', 'actor.displayName']);
    return this.applyFilters(query, options)
      .orderBy('audit.occurredAt', 'DESC')
      .addOrderBy('audit.id', 'DESC');
  }

  private applyFilters(query: SelectQueryBuilder<AuditLog>, options: AuditFilter): SelectQueryBuilder<AuditLog> {
    if (options.actorId) query.andWhere('audit.actorId = :actorId', { actorId: options.actorId });
    if (options.action) query.andWhere('audit.action = :action', { action: options.action });
    if (options.resourceType) {
      query.andWhere('audit.resourceType = :resourceType', { resourceType: options.resourceType });
    }
    if (options.from) query.andWhere('audit.occurredAt >= :from', { from: options.from });
    if (options.to) query.andWhere('audit.occurredAt <= :to', { to: options.to });
    return query;
  }
}
