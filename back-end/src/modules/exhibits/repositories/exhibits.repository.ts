import { SUPPORTED_LOCALES } from '../../translations/constants/locales';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, In, IsNull, Not, Repository, SelectQueryBuilder } from 'typeorm';
import { BaseRepository } from '../../../common/repository/base.repository';
import { Paginated } from '../../../common/types/paginated.type';
import { ListExhibitsQueryDto } from '../dto/list-exhibits-query.dto';
import { PublicSearchQueryDto } from '../dto/public-search-query.dto';
import { Exhibit, ExhibitVisibility } from '../entities/exhibit.entity';
import { RoomStatus } from '../../rooms/entities/room.entity';
import { REVISION_MEDIA_RELATIONS } from '../constants/revision-media-slots';
import { ExhibitRevision, RevisionState } from '../entities/exhibit-revision.entity';
import { Hotspot } from '../entities/hotspot.entity';
import { ContentReport } from '../../content-reports/entities/content-report.entity';
import { SEARCH_FOLD_FROM, SEARCH_FOLD_TO, foldSearchText } from '../utils/search-fold';
import { MediaKind, MediaProcessingState } from '../../media/entities/media.entity';

/** Thống kê công khai của một phòng cho thẻ phòng: số hiện vật công khai + ảnh bìa (storage key). */
export interface PublicRoomStats {
  exhibitCount: number;
  coverStorageKey: string | null;
}

/** Dùng `\` làm ký tự escape cho ILIKE (khớp với việc escape %/_ ở `q`). */
const LIKE_ESCAPE = "ESCAPE '\\'";

@Injectable()
export class ExhibitsRepository extends BaseRepository<Exhibit> {
  constructor(
    @InjectRepository(Exhibit)
    repo: Repository<Exhibit>,
    @InjectRepository(ExhibitRevision)
    private readonly revisionRepo: Repository<ExhibitRevision>,
    @InjectRepository(Hotspot)
    private readonly hotspotRepo: Repository<Hotspot>,
  ) {
    super(repo);
  }

  /** Lấy Repository của ExhibitRevision gắn với EntityManager (nếu đang trong transaction). */
  protected scopedRevision(manager?: EntityManager): Repository<ExhibitRevision> {
    return manager ? manager.getRepository(this.revisionRepo.target) : this.revisionRepo;
  }

  /** Lấy Repository của Hotspot gắn với EntityManager (nếu đang trong transaction). */
  protected scopedHotspot(manager?: EntityManager): Repository<Hotspot> {
    return manager ? manager.getRepository(this.hotspotRepo.target) : this.hotspotRepo;
  }

  /** Lock the scalar exhibit row, without nullable joins, before lifecycle mutations. */
  findForUpdate(id: string, manager: EntityManager): Promise<Exhibit | null> {
    return this.scoped(manager).findOne({ where: { id, isDeleted: false }, lock: { mode: 'pessimistic_write' } });
  }

  findRevisionsForDeletion(exhibitId: string, manager: EntityManager): Promise<ExhibitRevision[]> {
    return this.scopedRevision(manager).find({
      where: { exhibitId }, order: { id: 'ASC' }, lock: { mode: 'pessimistic_write' },
    });
  }

  async hasReportReferences(exhibitId: string, revisionIds: string[], manager: EntityManager): Promise<boolean> {
    return manager.getRepository(ContentReport).exists({ where: [
      { exhibitId }, ...(revisionIds.length ? [{ reportedRevisionId: In(revisionIds) }] : []),
    ] });
  }

  /** Only report FKs blocking this deletion are translated; other DB failures propagate. */
  isReportReferenceConflict(error: unknown): boolean {
    if (!error || typeof error !== 'object' || !('driverError' in error)) return false;
    const driver = error.driverError as { code?: string; constraint?: string } | undefined;
    if (driver?.code !== '23503') return false;
    const metadata = this.repo.manager.connection.getMetadata(ContentReport);
    return metadata.foreignKeys.some(fk => fk.name === driver.constraint &&
      (fk.referencedEntityMetadata.target === Exhibit || fk.referencedEntityMetadata.target === ExhibitRevision));
  }

  /**
   * Truy vấn danh sách hiện vật công khai theo phòng trưng bày (FR-68).
   * Chỉ lấy hiện vật visible, chưa xóa mềm, chưa lưu trữ, có revision published đã APPROVED;
   * nạp đủ các slot media của revision đó. Điều kiện phải khớp với
   * `MediaRepository.isPubliclyReferenced` (phân phối file media).
   */
  async findByRoom(roomId: string): Promise<Exhibit[]> {
    // Media (many-to-one) join chung không nhân dòng; hotspots (one-to-many) nạp bằng MỘT truy vấn riêng.
    // Join luôn hotspots sẽ lặp cả content JSONB + 6 bản ghi media cho từng hotspot (300 hiện vật × 6 hotspot
    // ≈ 1 800 dòng ~10 MB), làm phần truyền + dựng entity chậm hơn chính truy vấn nhiều lần.
    // `relationLoadStrategy: 'query'` của TypeORM còn chậm hơn (ghép kết quả các truy vấn ở JS rất tốn).
    const exhibits = await this.repo.find({
      where: {
        roomId,
        visibility: ExhibitVisibility.VISIBLE,
        isDeleted: false,
        archivedAt: IsNull(),
        publishedRevisionId: Not(IsNull()),
        publishedRevision: { state: RevisionState.APPROVED },
      },
      relations: { publishedRevision: REVISION_MEDIA_RELATIONS },
      order: { displayOrder: 'ASC', id: 'ASC' },
    });
    await this.attachHotspots(exhibits.flatMap((exhibit) => exhibit.publishedRevision ?? []));
    return exhibits;
  }

  /** Gắn `hotspots` cho các revision bằng một truy vấn `IN`; revision không có hotspot nhận mảng rỗng. */
  private async attachHotspots(revisions: ExhibitRevision[]): Promise<void> {
    if (!revisions.length) return;
    const hotspots = await this.hotspotRepo.find({ where: { revisionId: In(revisions.map((revision) => revision.id)) } });
    const byRevision = new Map<string, Hotspot[]>();
    for (const hotspot of hotspots) {
      const list = byRevision.get(hotspot.revisionId);
      if (list) list.push(hotspot);
      else byRevision.set(hotspot.revisionId, [hotspot]);
    }
    for (const revision of revisions) revision.hotspots = byRevision.get(revision.id) ?? [];
  }

  /**
   * Lấy chi tiết một hiện vật cho Admin CMS theo ID.
   * Nạp đầy đủ thông tin phòng, bản xuất bản hiện tại và toàn bộ danh sách phiên bản.
   */
  async findAdminDetailById(id: string): Promise<Exhibit | null> {
    return this.repo.findOne({
      where: { id, isDeleted: false },
      relations: {
        room: true,
        publishedRevision: {
          ...REVISION_MEDIA_RELATIONS,
          hotspots: true,
        },
        revisions: {
          ...REVISION_MEDIA_RELATIONS,
          hotspots: true,
          createdBy: true,
          reviewedBy: true,
        },
      },
    });
  }

  /**
   * Lấy toàn bộ lịch sử các phiên bản (revisions) của một hiện vật.
   * Sắp xếp theo revision_no giảm dần (phiên bản mới nhất lên đầu).
   */
  async findRevisionsByExhibitId(exhibitId: string): Promise<ExhibitRevision[]> {
    return this.revisionRepo.find({
      where: { exhibitId },
      relations: {
        ...REVISION_MEDIA_RELATIONS,
        hotspots: true,
        createdBy: true,
        reviewedBy: true,
      },
      order: { revisionNo: 'DESC' },
    });
  }

  /**
   * Lấy chi tiết một bản revision theo ID.
   */
  async findRevisionById(
    revisionId: string,
    manager?: EntityManager,
  ): Promise<ExhibitRevision | null> {
    return this.scopedRevision(manager).findOne({
      where: { id: revisionId },
      relations: {
        exhibit: true,
        ...REVISION_MEDIA_RELATIONS,
        hotspots: true,
        createdBy: true,
        reviewedBy: true,
      },
    });
  }

  /**
   * Tìm số thứ tự phiên bản lớn nhất hiện tại của hiện vật (để tạo revision_no tiếp theo).
   */
  async findLatestRevisionNo(exhibitId: string, manager?: EntityManager): Promise<number> {
    const qb = this.scopedRevision(manager)
      .createQueryBuilder('rev')
      .select('MAX(rev.revisionNo)', 'maxNo')
      .where('rev.exhibitId = :exhibitId', { exhibitId });

    const raw = await qb.getRawOne<{ maxNo: string | number | null }>();
    if (!raw || raw.maxNo === null || raw.maxNo === undefined) {
      return 0;
    }
    return Number(raw.maxNo);
  }

  /**
   * Lấy revision mới nhất (theo revision_no giảm dần) của một hiện vật.
   */
  async findActiveRevision(
    exhibitId: string,
    manager?: EntityManager,
  ): Promise<ExhibitRevision | null> {
    return this.scopedRevision(manager).findOne({
      where: { exhibitId },
      relations: {
        ...REVISION_MEDIA_RELATIONS,
        hotspots: true,
      },
      order: { revisionNo: 'DESC' },
    });
  }

  /**
   * Chọn revision mới nhất (DISTINCT ON) rồi nạp hotspot theo lô cho danh sách CMS.
   */
  async findLatestRevisionsByExhibitIds(
    exhibitIds: string[],
  ): Promise<Map<string, ExhibitRevision>> {
    if (exhibitIds.length === 0) {
      return new Map();
    }
    const revisions = await this.revisionRepo
      .createQueryBuilder('rev')
      .distinctOn(['rev.exhibitId'])
      .where('rev.exhibitId IN (:...exhibitIds)', { exhibitIds })
      .orderBy('rev.exhibitId')
      .addOrderBy('rev.revisionNo', 'DESC')
      .getMany();
    await this.attachHotspots(revisions);
    return new Map(revisions.map((rev) => [rev.exhibitId, rev]));
  }

  /**
   * Tìm kiếm, lọc và phân trang hiện vật cho phân hệ Admin CMS.
   */
  async searchAdminExhibits(
    query: Partial<ListExhibitsQueryDto> = {},
  ): Promise<Paginated<Exhibit>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));

    const qb: SelectQueryBuilder<Exhibit> = this.repo
      .createQueryBuilder('exhibit')
      .leftJoinAndSelect('exhibit.room', 'room')
      .leftJoinAndSelect('exhibit.publishedRevision', 'publishedRevision')
      .where('exhibit.isDeleted = :isDeleted', { isDeleted: query.deleted ?? false });

    if (query.roomId) {
      qb.andWhere('exhibit.roomId = :roomId', { roomId: query.roomId });
    }

    if (query.visibility) {
      qb.andWhere('exhibit.visibility = :visibility', { visibility: query.visibility });
    }

    if (query.status === 'published') {
      qb.andWhere('exhibit.publishedRevisionId IS NOT NULL')
        .andWhere('exhibit.visibility = :pubVis', { pubVis: ExhibitVisibility.VISIBLE });
    } else if (query.status === 'draft') {
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('exhibit.publishedRevisionId IS NULL')
            .orWhere('exhibit.visibility = :draftVis', { draftVis: ExhibitVisibility.HIDDEN });
        }),
      );
    }

    if (query.q && query.q.trim()) {
      const search = `%${query.q.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('room.name ILIKE :search')
            .orWhere('CAST(publishedRevision.content AS text) ILIKE :search')
            // Revision mới nhất (bản CMS đang hiển thị) — để tìm được cả hiện vật nháp chưa publish.
            .orWhere(
              `(SELECT CAST(latest.content AS text) FROM exhibit_revisions latest
                WHERE latest.exhibit_id = exhibit.id
                ORDER BY latest.revision_no DESC LIMIT 1) ILIKE :search`,
            );
        }),
        { search },
      );
    }

    // Thùng rác: mới xóa trước; danh sách thường theo thứ tự hiển thị.
    if (query.deleted) qb.orderBy('exhibit.deletedAt', 'DESC').addOrderBy('exhibit.id', 'DESC');
    else qb.orderBy('exhibit.displayOrder', 'ASC').addOrderBy('exhibit.createdAt', 'DESC');
    qb.skip((page - 1) * pageSize)
      .take(pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, pageSize };
  }

  /**
   * Dựng QueryBuilder BƯỚC 1 của tìm kiếm công khai: chọn đúng TRANG `id` theo thứ tự ổn định
   * (chỉ join đủ để lọc/tìm/sắp, KHÔNG select media). Tách riêng để unit test khẳng định SQL sinh ra
   * hợp lệ (regression: thiếu cột trong `select` làm hỏng subquery distinctAlias của phân trang).
   *
   * Ranh giới công khai được bảo vệ ở tầng SQL:
   * - Hiện vật: visible, chưa xóa mềm, chưa lưu trữ, có revision published đã APPROVED.
   * - Phòng (`innerJoin` — bắt buộc tồn tại): đang ACTIVE và chưa xóa — không lộ hiện vật của phòng
   *   nháp/đã ẩn/đã xóa (đồng bộ với chặn trong `ExhibitsService.roomWithExhibits`).
   *
   * `select` phải gồm MỌI cột dùng trong `ORDER BY` (`roomId, displayOrder, id`): TypeORM bọc truy
   * vấn có join + take trong subquery `distinctAlias`, nếu cột order-by không được select ở truy vấn
   * trong thì Postgres báo `column "..." does not exist` (mọi request → 500).
   */
  buildPublicSearchIdQuery(query: Partial<PublicSearchQueryDto> = {}): SelectQueryBuilder<Exhibit> {
    const qb: SelectQueryBuilder<Exhibit> = this.repo
      .createQueryBuilder('exhibit')
      .innerJoin('exhibit.room', 'room')
      .leftJoin('exhibit.publishedRevision', 'publishedRevision')
      .select(['exhibit.id', 'exhibit.displayOrder', 'exhibit.roomId'])
      .where('exhibit.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('exhibit.visibility = :visibility', { visibility: ExhibitVisibility.VISIBLE })
      .andWhere('exhibit.archivedAt IS NULL')
      .andWhere('exhibit.publishedRevisionId IS NOT NULL')
      .andWhere('publishedRevision.state = :state', { state: RevisionState.APPROVED })
      .andWhere('room.status = :roomStatus', { roomStatus: RoomStatus.ACTIVE })
      .andWhere('room.isDeleted = :roomDeleted', { roomDeleted: false });

    if (query.roomId) {
      qb.andWhere('exhibit.roomId = :roomId', { roomId: query.roomId });
    }

    if (query.q && query.q.trim()) {
      // Bỏ U+001F (dấu ngăn trường trong `public_search_text`) để kết quả không khớp vắt qua hai trường; gộp dấu cách
      // thừa và gập dấu giống cột `public_search_text` để "thap   dong" vẫn ra "Thạp đồng" (issue #391).
      // Escape ký tự wildcard của LIKE để `q` là chuỗi con theo nghĩa đen (q='%' không trả về tất cả).
      const folded = foldSearchText(query.q.replaceAll('\u001f', '').trim().replace(/\s+/gu, ' '));
      const escaped = folded.replace(/[\\%_]/g, (ch) => `\\${ch}`);
      const search = `%${escaped}%`;
      // Chỉ tìm trong các trường HIỂN THỊ công khai (tên phòng + tên/mô tả đa ngôn ngữ của hiện vật), KHÔNG cast cả
      // JSONB `content` sang text (tránh khớp khóa JSON/trường nội bộ). Văn bản hiện vật nằm sẵn ở cột generated
      // `public_search_text` (chữ thường, đã gập dấu, chỉ revision đã duyệt) có GIN trigram: viết thành hai điều kiện
      // `IN (subquery)` trên chính bảng exhibits thay vì OR trải trên các bảng đã join, để subquery revision dùng được
      // index (`state` để literal cho planner khớp vế WHERE của partial index). Bảng phòng nhỏ nên quét thẳng.
      const roomNames = ['"rm"."name"', ...SUPPORTED_LOCALES.map((lang) => `"rm"."translations"->'name'->>'${lang}'`)]
        .map((expr) => `translate(lower(normalize(${expr}, NFC)), :foldFrom, :foldTo) LIKE :search ${LIKE_ESCAPE}`)
        .join(' OR ');
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where(
              `exhibit.publishedRevisionId IN (SELECT "r"."id" FROM "exhibit_revisions" "r" ` +
                `WHERE "r"."state" = '${RevisionState.APPROVED}' AND "r"."public_search_text" LIKE lower(:search) ${LIKE_ESCAPE})`,
            )
            .orWhere(`exhibit.roomId IN (SELECT "rm"."id" FROM "rooms" "rm" WHERE ${roomNames})`);
        }),
        { search, foldFrom: SEARCH_FOLD_FROM, foldTo: SEARCH_FOLD_TO },
      );
    }

    // Thứ tự ỔN ĐỊNH, khớp index `IDX_exhibits_room_order_id (roomId, displayOrder, id)`:
    // gom theo phòng rồi displayOrder, khóa phụ duy nhất `id` → union các trang không trùng/sót (AC-4).
    qb.orderBy('exhibit.roomId', 'ASC')
      .addOrderBy('exhibit.displayOrder', 'ASC')
      .addOrderBy('exhibit.id', 'ASC');

    return qb;
  }

  /**
   * Phòng chứa một hiện vật công khai, cho liên kết cố định của mã QR (`/e/<id>`). Cùng điều kiện với tìm kiếm
   * công khai, nên bản nháp, hiện vật đã ẩn/xóa hoặc thuộc phòng lưu trữ đều trả `null`.
   */
  async findPublicLocation(id: string): Promise<{ exhibitId: string; roomSlug: string } | null> {
    const exhibit = await this.buildPublicSearchIdQuery()
      .addSelect('room.slug')
      .andWhere('exhibit.id = :id', { id })
      .getOne();
    return exhibit?.room ? { exhibitId: exhibit.id, roomSlug: exhibit.room.slug } : null;
  }

  /** Đếm hiện vật CÔNG KHAI theo phòng — cùng điều kiện với tìm kiếm công khai (bản nháp/ẩn/xóa không tính). */
  buildPublicRoomCountQuery(): SelectQueryBuilder<Exhibit> {
    return this.buildPublicSearchIdQuery()
      .select('exhibit.roomId', 'roomId')
      .addSelect('COUNT(exhibit.id)::int', 'count')
      .orderBy()
      .groupBy('exhibit.roomId');
  }

  /**
   * Ảnh bìa của từng phòng: ảnh của hiện vật công khai ĐẦU TIÊN theo thứ tự trưng bày (`DISTINCT ON roomId`,
   * thứ tự ổn định `roomId, displayOrder, id`). Chỉ ảnh còn sống, đã xử lý xong và đúng loại ảnh.
   */
  buildPublicRoomCoverQuery(): SelectQueryBuilder<Exhibit> {
    return this.buildPublicSearchIdQuery()
      .innerJoin('publishedRevision.imageMedia', 'image')
      .andWhere('image.isDeleted = :imageDeleted', { imageDeleted: false })
      .andWhere('image.processingState = :imageReady', { imageReady: MediaProcessingState.READY })
      .andWhere('image.kind = :imageKind', { imageKind: MediaKind.IMAGE })
      .select('exhibit.roomId', 'roomId')
      .addSelect('image.storageKey', 'storageKey')
      .distinctOn(['exhibit.roomId']);
  }

  /** Số hiện vật công khai + storage key ảnh bìa theo phòng (hai truy vấn gộp, không N+1). */
  async findPublicRoomStats(): Promise<Map<string, PublicRoomStats>> {
    const [counts, covers] = await Promise.all([
      this.buildPublicRoomCountQuery().getRawMany<{ roomId: string; count: number | string }>(),
      this.buildPublicRoomCoverQuery().getRawMany<{ roomId: string; storageKey: string }>(),
    ]);
    const stats = new Map<string, PublicRoomStats>();
    for (const row of counts) {
      stats.set(row.roomId, { exhibitCount: Number(row.count), coverStorageKey: null });
    }
    for (const row of covers) {
      const entry = stats.get(row.roomId);
      if (entry) entry.coverStorageKey = row.storageKey;
    }
    return stats;
  }

  /** Hiện vật công khai cho sitemap: phòng chứa và thời điểm bản đang xuất bản được duyệt. */
  async findPublicSitemapEntries(limit: number): Promise<{ exhibitId: string; roomSlug: string; publishedAt: Date }[]> {
    const exhibits = await this.buildPublicSearchIdQuery()
      .addSelect(['room.slug', 'exhibit.updatedAt', 'publishedRevision.reviewedAt'])
      .take(limit)
      .getMany();
    return exhibits.map((exhibit) => ({
      exhibitId: exhibit.id,
      roomSlug: exhibit.room.slug,
      // Bản cũ có thể thiếu `reviewedAt`: dùng lần sửa gần nhất của hiện vật.
      publishedAt: exhibit.publishedRevision?.reviewedAt ?? exhibit.updatedAt,
    }));
  }

  /**
   * Tìm kiếm hiện vật CÔNG KHAI: chỉ bản đã xuất bản (APPROVED) + đang hiển thị, chưa xóa/lưu trữ,
   * thuộc phòng ACTIVE. Lọc theo `roomId` và từ khóa `q` (ILIKE trên tên phòng + tên/mô tả hiện vật).
   * Sắp xếp ỔN ĐỊNH `roomId, displayOrder, id` (tiebreaker duy nhất `id`) — union các trang
   * không trùng/sót.
   */
  async searchPublicExhibits(
    query: Partial<PublicSearchQueryDto> = {},
  ): Promise<Paginated<Exhibit>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));

    // Bước 1: chọn đúng TRANG id theo thứ tự ổn định.
    const [rows, total] = await this.buildPublicSearchIdQuery(query)
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    const ids = rows.map((row) => row.id);
    if (ids.length === 0) return { items: [], total, page, pageSize };

    // Bước 2: nạp đầy đủ media/hotspots cho đúng các id, rồi SẮP LẠI theo thứ tự ổn định của bước 1.
    const loaded = await this.repo.find({
      where: { id: In(ids) },
      relations: { room: true, publishedRevision: { ...REVISION_MEDIA_RELATIONS, hotspots: true } },
    });
    const byId = new Map(loaded.map((exhibit) => [exhibit.id, exhibit]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((exhibit): exhibit is Exhibit => exhibit !== undefined);

    return { items, total, page, pageSize };
  }

  /**
   * Lưu hoặc cập nhật một bản ghi ExhibitRevision.
   */
  async saveRevision(
    revision: ExhibitRevision,
    manager?: EntityManager,
  ): Promise<ExhibitRevision> {
    return this.scopedRevision(manager).save(revision);
  }

  /**
   * Lưu mảng Hotspots.
   */
  async saveHotspots(hotspots: Hotspot[], manager?: EntityManager): Promise<Hotspot[]> {
    if (!hotspots.length) return [];
    return this.scopedHotspot(manager).save(hotspots);
  }

  /**
   * Xóa toàn bộ Hotspots theo danh sách revision IDs.
   */
  async deleteHotspotsByRevisionIds(
    revisionIds: string[],
    manager?: EntityManager,
  ): Promise<void> {
    if (!revisionIds.length) return;
    await this.scopedHotspot(manager).delete({ revisionId: In(revisionIds) });
  }

  /**
   * Xóa toàn bộ Revisions theo exhibitId.
   */
  async deleteRevisionsByExhibitId(
    exhibitId: string,
    manager?: EntityManager,
  ): Promise<void> {
    await this.scopedRevision(manager).delete({ exhibitId });
  }

  /**
   * Xóa một revision cụ thể theo ID.
   */
  async deleteRevisionById(
    revisionId: string,
    manager?: EntityManager,
  ): Promise<void> {
    await this.scopedRevision(manager).delete(revisionId);
  }

  /**
   * ID các hiện vật chưa xóa của phòng, khóa dòng (FOR UPDATE) để hai lần sắp xếp
   * đồng thời hoặc thêm/xóa hiện vật không chen vào giữa lúc kiểm tra và ghi.
   */
  async findIdsByRoomForUpdate(roomId: string, manager?: EntityManager): Promise<string[]> {
    const rows = await this.scoped(manager).find({
      select: { id: true },
      where: { roomId, isDeleted: false },
      // Thứ tự khóa cố định: các transaction cùng khóa một phòng chờ nhau thay vì khóa chéo (deadlock).
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    return rows.map((row) => row.id);
  }

  /**
   * Vị trí (theo bản đang xuất bản) của các hiện vật đang công khai trong phòng, sau khi đã khóa
   * FOR UPDATE mọi hiện vật chưa xóa của phòng: hai lần xuất bản/hiện lại/chuyển phòng đồng thời
   * vào cùng một phòng phải chạy tuần tự, nên không thể cùng lọt qua kiểm tra trùng bục.
   */
  async lockPublicPlacements(
    roomId: string,
    manager: EntityManager,
  ): Promise<{ exhibitId: string; position: unknown }[]> {
    await this.findIdsByRoomForUpdate(roomId, manager);
    const rows = await this.scoped(manager).find({
      where: {
        roomId,
        visibility: ExhibitVisibility.VISIBLE,
        isDeleted: false,
        archivedAt: IsNull(),
        publishedRevisionId: Not(IsNull()),
        publishedRevision: { state: RevisionState.APPROVED },
      },
      relations: { publishedRevision: true },
    });
    return rows.map((row) => ({ exhibitId: row.id, position: row.publishedRevision?.content?.position }));
  }

  /**
   * Cập nhật thứ tự hiển thị display_order của hiện vật — chỉ khi hiện vật thuộc đúng phòng.
   * VT-079: thứ tự thực sự đổi thì tăng `version`, để autosave đang mang thứ tự cũ nhận 409
   * thay vì ghi đè. Hiện vật giữ nguyên vị trí không bị tăng version (tránh xung đột giả).
   */
  async updateDisplayOrder(
    id: string,
    roomId: string,
    displayOrder: number,
    manager?: EntityManager,
  ): Promise<void> {
    await this.scoped(manager).update(
      { id, roomId, displayOrder: Not(displayOrder) },
      { displayOrder, version: () => 'version + 1' },
    );
  }

  /**
   * Xóa mềm hiện vật (BR-20 đã kiểm ở service): giữ nguyên revisions/hotspots để khôi phục và truy vết.
   * Mọi truy vấn hiện vật đều lọc `is_deleted = false`.
   */
  async markDeleted(exhibitIds: string[], manager: EntityManager): Promise<void> {
    await this.scoped(manager).update({ id: In(exhibitIds) }, { isDeleted: true, deletedAt: new Date() });
  }

  /** Khóa dòng hiện vật đang trong thùng rác (đã xóa mềm) để khôi phục. */
  lockDeletedById(id: string, manager: EntityManager): Promise<Exhibit | null> {
    return this.scoped(manager).findOne({ where: { id, isDeleted: true }, lock: { mode: 'pessimistic_write' } });
  }

  /** Thứ tự hiển thị lớn nhất trong các hiện vật chưa xóa của phòng (0 nếu phòng trống). */
  async maxDisplayOrder(roomId: string, manager: EntityManager): Promise<number> {
    const [row]: Array<{ max: number }> = await manager.query(
      'SELECT COALESCE(MAX(display_order), 0)::int AS max FROM exhibits WHERE room_id = $1 AND is_deleted = false',
      [roomId],
    );
    return row?.max ?? 0;
  }

  /** Bỏ xóa mềm hiện vật và đặt lại thứ tự hiển thị; tăng `version` để autosave cũ nhận 409 (VT-079). */
  async markRestored(id: string, displayOrder: number, manager: EntityManager): Promise<void> {
    await this.scoped(manager).update(
      { id },
      { isDeleted: false, deletedAt: null, displayOrder, version: () => 'version + 1' },
    );
  }

  /**
   * Đếm số lượng hiện vật trong một phòng.
   */
  async countByRoom(roomId: string, onlyPublished: boolean = false): Promise<number> {
    const where: Record<string, unknown> = { roomId, isDeleted: false };
    if (onlyPublished) {
      where.visibility = ExhibitVisibility.VISIBLE;
    }
    return this.repo.count({ where });
  }

  /**
   * Kiểm tra phòng có tồn tại bất kỳ hiện vật nào chưa bị xóa hay không.
   */
  async existsInRoom(roomId: string): Promise<boolean> {
    return this.exists({ roomId, isDeleted: false });
  }
}
