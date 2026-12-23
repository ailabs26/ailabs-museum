import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { countRows } from '../../../common/repository/count-rows';
import { Paginated } from '../../../common/types/paginated.type';
import {
  ExhibitRevision,
  RevisionState,
} from '../../exhibits/entities/exhibit-revision.entity';
import { Exhibit } from '../../exhibits/entities/exhibit.entity';
import { ListQueueQueryDto } from '../dto/list-queue-query.dto';

/** Cột người dùng mà response kiểm duyệt cần (`UserBriefDto`) — không nạp `passwordHash`/2FA. */
const USER_BRIEF_COLUMNS = ['id', 'email', 'displayName'] as const;

/** Join người dùng (nhiều-một) chỉ lấy các cột của `UserBriefDto`. */
function joinUserBrief(
  qb: SelectQueryBuilder<ExhibitRevision>,
  relation: 'createdBy' | 'reviewedBy',
): SelectQueryBuilder<ExhibitRevision> {
  return qb
    .leftJoin(`rev.${relation}`, relation)
    .addSelect(USER_BRIEF_COLUMNS.map((column) => `${relation}.${column}`));
}

@Injectable()
export class ModerationRepository {
  constructor(
    @InjectRepository(ExhibitRevision)
    private readonly revisions: Repository<ExhibitRevision>,
    @InjectRepository(Exhibit)
    private readonly exhibits: Repository<Exhibit>,
  ) {}

  /** Lấy hiện vật (kể cả đang ẩn) theo id, bỏ bản đã xóa mềm. */
  findExhibit(id: string): Promise<Exhibit | null> {
    return this.exhibits.findOne({ where: { id, isDeleted: false } });
  }

  /** Hàng chờ kiểm duyệt: revision in_review, cũ nhất lên trước (FIFO). */
  async queue(query: ListQueueQueryDto): Promise<Paginated<ExhibitRevision>> {
    const page = Math.max(1, query.page);
    const pageSize = Math.min(100, Math.max(1, query.pageSize));

    const qb = joinUserBrief(this.revisions.createQueryBuilder('rev').innerJoinAndSelect('rev.exhibit', 'exhibit'), 'createdBy')
      .where('rev.state = :state', { state: RevisionState.IN_REVIEW });

    if (query.roomId) {
      qb.andWhere('exhibit.room_id = :roomId', { roomId: query.roomId });
    }

    // `exhibit`, `createdBy` là quan hệ nhiều-một nên join không nhân dòng: offset/limit thẳng thay vì skip/take
    // (skip/take khi có join làm TypeORM bọc thêm SELECT DISTINCT) và đếm COUNT(*) — xem `countRows`.
    qb.orderBy('rev.createdAt', 'ASC').addOrderBy('rev.id', 'ASC');
    const [items, total] = await Promise.all([
      qb.clone().offset((page - 1) * pageSize).limit(pageSize).getMany(),
      countRows(qb),
    ]);
    return { items, total, page, pageSize };
  }

  /** Chi tiết 1 revision kèm hiện vật + người tạo/duyệt (chỉ cột brief) + hotspot. */
  findDetail(id: string): Promise<ExhibitRevision | null> {
    const qb = this.revisions
      .createQueryBuilder('rev')
      .leftJoinAndSelect('rev.exhibit', 'exhibit')
      .leftJoinAndSelect('rev.hotspots', 'hotspots');
    return joinUserBrief(joinUserBrief(qb, 'createdBy'), 'reviewedBy')
      .where('rev.id = :id', { id })
      .getOne();
  }

  /** Lịch sử revision của 1 hiện vật, mới nhất lên trước (người tạo/duyệt chỉ cột brief). */
  findHistory(exhibitId: string): Promise<ExhibitRevision[]> {
    const qb = joinUserBrief(joinUserBrief(this.revisions.createQueryBuilder('rev'), 'createdBy'), 'reviewedBy');
    return qb
      .where('rev.exhibitId = :exhibitId', { exhibitId })
      .orderBy('rev.revisionNo', 'DESC')
      .getMany();
  }

  /** Revision kèm hiện vật (và revision đang xuất bản của hiện vật) phục vụ diff. */
  findForDiff(id: string): Promise<ExhibitRevision | null> {
    return this.revisions.findOne({
      where: { id },
      relations: { exhibit: { publishedRevision: true } },
    });
  }
}
