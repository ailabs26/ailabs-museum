import { buildSitemapXml, SITEMAP_MAX_URLS, type SitemapEntry } from '../utils/sitemap-xml';
import { PublicRoomText, toPublicRoomText } from '../../rooms/utils/room-translations';
import type { SupportedLocale } from '../../translations/constants/locales';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { DomainValidationException } from '../../../common/exceptions/validation.exception';
import { Paginated } from '../../../common/types/paginated.type';
import { RoomStatus } from '../../rooms/entities/room.entity';
import { RoomsRepository } from '../../rooms/repositories/rooms.repository';
import { CreateExhibitDto } from '../dto/create-exhibit.dto';
import { ListExhibitsQueryDto } from '../dto/list-exhibits-query.dto';
import { PublicSearchQueryDto } from '../dto/public-search-query.dto';
import {
  ExhibitAdminDetailResponse,
  ExhibitAdminResponse,
  toExhibitResponse,
} from '../dto/exhibit-response.dto';
import { UpdateExhibitDto } from '../dto/update-exhibit.dto';
import { withDeletedAt, type Trashed } from '../../../common/dto/deleted-filter.dto';
import { assertNothingBlocked, type BlockedDeletion } from '../../../common/exceptions/deletion-blocked';
import { Exhibit, ExhibitVisibility } from '../entities/exhibit.entity';
import {
  ExhibitRevision,
  ExhibitRevisionContent,
  RevisionState,
} from '../entities/exhibit-revision.entity';
import { Hotspot } from '../entities/hotspot.entity';
import { MediaReferenceValidator } from '../../media/services/media-reference.validator';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { MediaUrlService } from '../../media/services/media-url.service';
import {
  AdminRevisionMedia,
  AdminRevisionResponse,
  toAdminRevision,
  toAdminRevisionMedia,
} from '../mappers/admin-revision.mapper';
import { PublicExhibitDto, toPublicExhibit } from '../mappers/public-exhibit.mapper';
import { REVISION_MEDIA_SLOTS } from '../constants/revision-media-slots';
import { ExhibitsRepository } from '../repositories/exhibits.repository';
import {
  mediaReferencesOf,
  pickRevisionMedia,
  resolveRevisionMediaPatch,
} from '../utils/revision-media-patch';
import { RevisionPublishGate } from './revision-publish.gate';

/** Phòng công khai kèm hiện vật đã xuất bản (FR-68). */
export interface PublicRoomResponse extends PublicRoomText {
  id: string;
  slug: string;
  exhibits: PublicExhibitDto[];
}

@Injectable()
export class ExhibitsService {
  private readonly logger = new Logger(ExhibitsService.name);

  constructor(
    private readonly exhibits: ExhibitsRepository,
    private readonly roomsRepo: RoomsRepository,
    private readonly tx: TransactionManager,
    private readonly mediaReferences: MediaReferenceValidator,
    private readonly publishGate: RevisionPublishGate,
    private readonly mediaUrls: MediaUrlService,
    private readonly notifications: NotificationsService,
  ) {}

  // =========================================================================
  // 1. PUBLIC VISITOR METHODS (Không đổi định dạng để bảo vệ 3D Canvas)
  // =========================================================================

  /**
   * Danh sách phòng trưng bày công khai đang hoạt động (active). Trường thêm (additive) cho thẻ phòng:
   * `exhibitCount` (hiện vật công khai) và `coverImageUrl` (ảnh hiện vật công khai đầu tiên, `null` khi chưa có).
   */
  async roomsList(lang?: SupportedLocale) {
    const [rooms, stats] = await Promise.all([
      this.roomsRepo.findPublicRooms(),
      this.exhibits.findPublicRoomStats(),
    ]);
    return rooms.map((room) => {
      const roomStats = stats.get(room.id);
      const coverKey = roomStats?.coverStorageKey;
      return {
        id: room.id,
        slug: room.slug,
        ...toPublicRoomText(room, lang),
        exhibitCount: roomStats?.exhibitCount ?? 0,
        coverImageUrl: coverKey ? this.mediaUrls.publicUrl(coverKey) : null,
      };
    });
  }

  /**
   * Chi tiết phòng kèm danh sách hiện vật đã xuất bản (cho khách tham quan).
   * Chỉ revision Published hiện hành và media của chính revision đó (FR-68, AC-36).
   */
  async roomWithExhibits(slug: string, lang?: SupportedLocale): Promise<PublicRoomResponse> {
    const room = await this.roomsRepo.findBySlug(slug);

    if (!room || room.status !== RoomStatus.ACTIVE || room.isDeleted) {
      throw new NotFoundException('Không tìm thấy phòng trưng bày');
    }

    const exhibits = (await this.exhibits.findByRoom(room.id)).flatMap(
      (exhibit) =>
        toPublicExhibit(
          exhibit,
          (storageKey) => this.mediaUrls.publicUrl(storageKey),
          (exhibitId, mediaId, reason) =>
            this.logger.warn(`Bỏ qua media ${mediaId} của hiện vật ${exhibitId}: ${reason}`),
          room.slug,
          lang,
        ) ?? [],
    );

    return {
      id: room.id,
      slug: room.slug,
      ...toPublicRoomText(room, lang),
      exhibits,
    };
  }

  /**
   * Tìm kiếm hiện vật công khai có lọc + phân trang + thứ tự ổn định (VT-077).
   * Giữ nguyên thứ tự repository trả về (đã sắp ổn định ở tầng SQL) và ánh xạ sang DTO công khai,
   * loại các bản ghi không đủ điều kiện xuất bản (mapper trả null). Trả `Paginated` để
   * `ResponseInterceptor` bọc thành envelope `{ success, data, meta }` — không đổi contract cũ.
   */
  async publicSearch(
    query: PublicSearchQueryDto,
  ): Promise<Paginated<PublicExhibitDto>> {
    const result = await this.exhibits.searchPublicExhibits(query);
    const items = result.items.flatMap(
      (exhibit) =>
        toPublicExhibit(
          exhibit,
          (storageKey) => this.mediaUrls.publicUrl(storageKey),
          (exhibitId, mediaId, reason) =>
            this.logger.warn(`Bỏ qua media ${mediaId} của hiện vật ${exhibitId}: ${reason}`),
          exhibit.room?.slug ?? '',
          query.lang,
        ) ?? [],
    );
    return { items, total: result.total, page: result.page, pageSize: result.pageSize };
  }

  /** Phòng chứa hiện vật công khai, để liên kết cố định của mã QR chuyển tới đúng trang chi tiết. */
  async publicLocation(id: string): Promise<{ exhibitId: string; roomSlug: string }> {
    const location = await this.exhibits.findPublicLocation(id);
    if (!location) throw new NotFoundException('Không tìm thấy hiện vật');
    return location;
  }

  /** Sitemap các trang khách: trang chính, từng phòng active và từng hiện vật đã xuất bản. */
  async sitemapXml(siteUrl: string): Promise<string> {
    const rooms = await this.roomsRepo.findPublicRooms();
    const staticPages: SitemapEntry[] = [{ path: '/' }, { path: '/collection' }, { path: '/tour' }];
    const roomPages = rooms.map((room) => ({ path: `/collection?room=${encodeURIComponent(room.slug)}`, lastmod: room.updatedAt }));
    const exhibits = await this.exhibits.findPublicSitemapEntries(SITEMAP_MAX_URLS - staticPages.length - roomPages.length);
    const exhibitPages = exhibits.map(({ roomSlug, exhibitId, publishedAt }) => ({
      path: `/collection/${encodeURIComponent(roomSlug)}/exhibits/${encodeURIComponent(exhibitId)}`,
      lastmod: publishedAt,
    }));
    return buildSitemapXml(siteUrl, [...staticPages, ...roomPages, ...exhibitPages]);
  }

  // =========================================================================
  // 2. ADMIN CMS QUERY METHODS (Tìm kiếm & Chi tiết hiện vật)
  // =========================================================================

  /**
   * Tìm kiếm, phân trang và lọc danh sách hiện vật cho quản trị viên.
   */
  async searchAdminExhibits(
    query: ListExhibitsQueryDto,
  ): Promise<Paginated<ExhibitAdminResponse | Trashed<ExhibitAdminResponse>>> {
    const result = await this.exhibits.searchAdminExhibits(query);
    // Hiển thị theo revision mới nhất (giống getAdminDetail) để hiện vật nháp không mất tên.
    const latest = await this.exhibits.findLatestRevisionsByExhibitIds(
      result.items.map((item) => item.id),
    );
    return {
      ...result,
      items: result.items.map((item) => withDeletedAt(toExhibitResponse(item, latest.get(item.id)), item, query.deleted)),
    };
  }

  /**
   * Lấy chi tiết quản trị một hiện vật kèm thông tin phòng, phiên bản và hotspots.
   */
  async getAdminDetail(id: string): Promise<ExhibitAdminDetailResponse> {
    const exhibit = await this.exhibits.findAdminDetailById(id);
    if (!exhibit || exhibit.isDeleted) {
      throw new NotFoundException('Không tìm thấy hiện vật');
    }

    const activeRevision =
      exhibit.revisions && exhibit.revisions.length > 0
        ? [...exhibit.revisions].sort((a, b) => b.revisionNo - a.revisionNo)[0]
        : exhibit.publishedRevision;

    const baseResponse = toExhibitResponse(exhibit, activeRevision);

    return {
      ...baseResponse,
      media: this.revisionMedia(activeRevision),
      room: exhibit.room
        ? {
            id: exhibit.room.id,
            name: exhibit.room.name,
            slug: exhibit.room.slug,
          }
        : null,
      hotspots: (activeRevision?.hotspots ?? []).map((h) => ({
        id: h.id,
        label: h.label,
        body: h.body,
        position: {
          x: Number(h.positionX),
          y: Number(h.positionY),
          z: Number(h.positionZ),
        },
        displayOrder: h.displayOrder,
      })),
      revisions: (exhibit.revisions ?? []).map((rev) => ({
        id: rev.id,
        revisionNo: rev.revisionNo,
        state: rev.state,
        createdById: rev.createdById,
        createdBy: rev.createdBy
          ? {
              id: rev.createdBy.id,
              name: rev.createdBy.displayName,
              email: rev.createdBy.email,
            }
          : null,
        reviewedById: rev.reviewedById,
        reviewedBy: rev.reviewedBy
          ? {
              id: rev.reviewedBy.id,
              name: rev.reviewedBy.displayName,
              email: rev.reviewedBy.email,
            }
          : null,
        reason: rev.reason,
        createdAt: rev.createdAt,
        reviewedAt: rev.reviewedAt,
      })),
    };
  }

  // =========================================================================
  // 3. ADMIN CRUD DRAFT (Tạo & Cập nhật bản nháp hiện vật)
  // =========================================================================

  /**
   * Tạo bản ghi hiện vật mới ở trạng thái Draft kèm revision đầu tiên (#1) trong 1 transaction.
   */
  async createExhibitDraft(
    dto: CreateExhibitDto,
    user: { id: string },
  ): Promise<ExhibitAdminResponse> {
    const room = await this.roomsRepo.findById(dto.roomId);
    if (!room || room.isDeleted) {
      throw new NotFoundException('Không tìm thấy phòng trưng bày');
    }

    let displayOrder = dto.displayOrder;
    if (displayOrder === undefined || displayOrder === null) {
      const count = await this.exhibits.countByRoom(dto.roomId);
      displayOrder = count + 1;
    }

    const mediaPatch = resolveRevisionMediaPatch(dto);

    return this.tx.run(async (manager) => {
      // 0. Media gắn vào Draft phải tồn tại, ready, đúng loại (khóa FOR SHARE tới hết tx).
      await this.mediaReferences.assertAttachable(mediaReferencesOf(mediaPatch), manager);

      // 1. Tạo bản ghi Exhibit
      const exhibitEntity = this.exhibits.create({
        roomId: dto.roomId,
        displayOrder,
        visibility: ExhibitVisibility.HIDDEN,
        publishedRevisionId: null,
        version: 1,
        isDeleted: false,
      });
      const exhibit = (await this.exhibits.save(exhibitEntity, manager)) as Exhibit;

      // 2. Chuẩn bị nội dung content JSONB
      const content = this.buildContentFromCreateDto(dto);

      // 3. Lưu ExhibitRevision (#1, state: DRAFT)
      const revision = await this.exhibits.saveRevision(
        {
          exhibitId: exhibit.id,
          revisionNo: 1,
          state: RevisionState.DRAFT,
          content,
          ...pickRevisionMedia(mediaPatch),
          createdById: user.id,
          reviewedById: null,
          reason: null,
        } as ExhibitRevision,
        manager,
      );

      // 4. Lưu Hotspots nếu có
      if (dto.hotspots && dto.hotspots.length > 0) {
        const hotspots = dto.hotspots.map((h, i) => ({
          revisionId: revision.id,
          label: h.label,
          body: h.body,
          positionX: String(h.positionX ?? 0),
          positionY: String(h.positionY ?? 0),
          positionZ: String(h.positionZ ?? 0),
          displayOrder: h.displayOrder ?? i + 1,
        }));
        revision.hotspots = await this.exhibits.saveHotspots(
          hotspots as Hotspot[],
          manager,
        );
      } else {
        revision.hotspots = [];
      }

      return toExhibitResponse(exhibit, revision);
    });
  }

  /**
   * Cập nhật bản nháp hiện vật (SRS 5.1 & BR-21):
   * - Nếu revision hiện tại đang IN_REVIEW: chặn sửa trực tiếp (BR-26).
   * - Nếu revision hiện tại đang APPROVED (published): fork ra revision mới (BR-21 immutability).
   * - Nếu revision hiện tại đang DRAFT/REJECTED: cập nhật tại chỗ (nếu REJECTED thì chuyển về DRAFT).
   */
  async updateExhibitDraft(
    id: string,
    dto: UpdateExhibitDto,
    user: { id: string },
  ): Promise<ExhibitAdminResponse> {
    const exhibit = await this.exhibits.findAdminDetailById(id);
    if (!exhibit || exhibit.isDeleted) {
      throw new NotFoundException('Không tìm thấy hiện vật');
    }

    if (dto.roomId && dto.roomId !== exhibit.roomId) {
      const room = await this.roomsRepo.findById(dto.roomId);
      if (!room || room.isDeleted) {
        throw new NotFoundException('Không tìm thấy phòng trưng bày');
      }
    }

    const activeRev = await this.exhibits.findActiveRevision(id);
    if (!activeRev) {
      throw new NotFoundException('Không tìm thấy phiên bản hiện vật');
    }

    // BR-26: In Review không được sửa trực tiếp
    if (activeRev.state === RevisionState.IN_REVIEW) {
      throw new ConflictException(
        'Hiện vật đang trong quá trình kiểm duyệt, không thể chỉnh sửa trực tiếp',
      );
    }

    const mediaPatch = resolveRevisionMediaPatch(dto);

    return this.tx.run(async (manager) => {
      // 0. Chỉ kiểm tra media được gắn/thay trong request này (khóa FOR SHARE tới hết tx);
      //    media giữ nguyên sẽ được kiểm lại ở cổng Submit Review/Publish.
      await this.mediaReferences.assertAttachable(mediaReferencesOf(mediaPatch), manager);

      const currentExhibit = await this.exhibits.findForUpdate(id, manager);
      if (!currentExhibit) throw new NotFoundException('Không tìm thấy hiện vật');
      // VT-079: compare-and-swap theo version client gửi lên, kiểm tra khi đang giữ khóa dòng.
      // Bản lưu cũ (autosave đến muộn, retry, tab khác) không được ghi đè bản mới hơn.
      if (currentExhibit.version !== dto.expectedVersion) {
        throw new ConflictException('Hiện vật đã có bản lưu mới hơn. Vui lòng tải lại trước khi lưu tiếp.');
      }
      const currentRevision = await this.exhibits.findActiveRevision(id, manager);
      if (!currentRevision || currentExhibit.version !== exhibit.version || currentRevision.id !== activeRev.id || currentRevision.state !== activeRev.state) {
        throw new ConflictException('Trạng thái hiện vật vừa thay đổi. Vui lòng tải lại và thử lại.');
      }

      // Chuyển phòng có hiệu lực ngay với hiện vật đang công khai (không qua duyệt): bục của bản đang
      // xuất bản không được trùng hiện vật công khai khác ở phòng mới.
      if (
        dto.roomId &&
        dto.roomId !== currentExhibit.roomId &&
        currentExhibit.visibility === ExhibitVisibility.VISIBLE &&
        exhibit.publishedRevision
      ) {
        await this.publishGate.assertSlotFree(
          { exhibitId: id, roomId: dto.roomId, position: exhibit.publishedRevision.content?.position },
          manager,
        );
      }

      // 1. Cập nhật thông tin Exhibit nếu có thay đổi
      currentExhibit.version = (currentExhibit.version ?? 0) + 1;
      if (dto.roomId) currentExhibit.roomId = dto.roomId;
      if (dto.displayOrder !== undefined && dto.displayOrder !== null) {
        currentExhibit.displayOrder = dto.displayOrder;
      }
      await this.exhibits.save(currentExhibit, manager);

      const mergedContent = this.mergeContentWithUpdateDto(
        currentRevision.content as unknown as Record<string, unknown>,
        dto,
      );

      // BR-21: Nếu revision hiện tại đã APPROVED, fork ra bản revision mới
      if (currentRevision.state === RevisionState.APPROVED) {
        const nextRevisionNo =
          (await this.exhibits.findLatestRevisionNo(id, manager)) + 1;

        const newRevision = await this.exhibits.saveRevision(
          {
            exhibitId: exhibit.id,
            revisionNo: nextRevisionNo,
            state: RevisionState.DRAFT,
            content: mergedContent,
            // Fork giữ đủ các slot media của bản published, rồi áp thay đổi của request.
            ...pickRevisionMedia({ ...pickRevisionMedia(currentRevision), ...mediaPatch }),
            createdById: user.id,
            reviewedById: null,
            reason: null,
          } as ExhibitRevision,
          manager,
        );

        // Lưu hotspots cho revision mới (sử dụng dto hoặc sao chép từ revision cũ)
        const hotspotsToUse =
          dto.hotspots !== undefined
            ? dto.hotspots
            : (currentRevision.hotspots ?? []).map((h) => ({
                label: h.label,
                body: h.body,
                positionX: Number(h.positionX),
                positionY: Number(h.positionY),
                positionZ: Number(h.positionZ),
                displayOrder: h.displayOrder,
              }));

        if (hotspotsToUse.length > 0) {
          newRevision.hotspots = await this.exhibits.saveHotspots(
            hotspotsToUse.map((h, i) => ({
              revisionId: newRevision.id,
              label: (h as Record<string, unknown>).label,
              body: (h as Record<string, unknown>).body,
              positionX: String(h.positionX ?? 0),
              positionY: String(h.positionY ?? 0),
              positionZ: String(h.positionZ ?? 0),
              displayOrder: h.displayOrder ?? i + 1,
            })) as Hotspot[],
            manager,
          );
        } else {
          newRevision.hotspots = [];
        }

        return toExhibitResponse(currentExhibit, newRevision);
      }

      // Ngược lại (DRAFT hoặc REJECTED): Chỉnh sửa bản nháp hiện tại
      currentRevision.state = RevisionState.DRAFT;
      currentRevision.content = mergedContent;
      Object.assign(currentRevision, mediaPatch);
      // Relation đã nạp có thể là media cũ: bỏ để TypeORM ghi theo cột id vừa đổi.
      for (const slot of REVISION_MEDIA_SLOTS) {
        if (mediaPatch[slot.column] !== undefined) delete (currentRevision as Partial<ExhibitRevision>)[slot.relation];
      }

      if (dto.hotspots !== undefined) {
        await this.exhibits.deleteHotspotsByRevisionIds([currentRevision.id], manager);
        if (dto.hotspots.length > 0) {
          currentRevision.hotspots = await this.exhibits.saveHotspots(
            dto.hotspots.map((h, i) => ({
              revisionId: currentRevision.id,
              label: h.label,
              body: h.body,
              positionX: String(h.positionX ?? 0),
              positionY: String(h.positionY ?? 0),
              positionZ: String(h.positionZ ?? 0),
              displayOrder: h.displayOrder ?? i + 1,
            })) as Hotspot[],
            manager,
          );
        } else {
          currentRevision.hotspots = [];
        }
      }

      const savedRev = await this.exhibits.saveRevision(currentRevision, manager);
      return toExhibitResponse(currentExhibit, savedRev);
    });
  }

  // =========================================================================
  // 4. SUBMIT REVIEW & REVISION WORKFLOW
  // =========================================================================

  /**
   * Gửi bản nháp hiện vật đi kiểm duyệt (DRAFT/REJECTED -> IN_REVIEW), rồi báo cho người duyệt
   * (trừ chính người gửi).
   */
  async submitDraftForReview(id: string, actorId: string): Promise<ExhibitAdminResponse> {
    const exhibit = await this.exhibits.findAdminDetailById(id);
    if (!exhibit || exhibit.isDeleted) {
      throw new NotFoundException('Không tìm thấy hiện vật');
    }

    const activeRev = await this.exhibits.findActiveRevision(id);
    if (!activeRev) {
      throw new NotFoundException('Không tìm thấy phiên bản hiện vật');
    }

    if (activeRev.state === RevisionState.IN_REVIEW) {
      throw new ConflictException(
        'Phiên bản hiện vật đã được gửi kiểm duyệt trước đó',
      );
    }

    if (activeRev.state === RevisionState.APPROVED) {
      throw new ConflictException('Không có bản nháp nào để gửi kiểm duyệt');
    }

    const submitted = await this.tx.run(async (manager) => {
      // §5.2: Submit Review phải đủ nội dung bắt buộc + media hợp lệ, trước khi đổi trạng thái.
      await this.publishGate.assertPublishable(activeRev, manager);

      const currentExhibit = await this.exhibits.findForUpdate(id, manager);
      if (!currentExhibit) throw new NotFoundException('Không tìm thấy hiện vật');
      const currentRevision = await this.exhibits.findActiveRevision(id, manager);
      if (!currentRevision || currentExhibit.version !== exhibit.version || currentRevision.id !== activeRev.id || currentRevision.state !== activeRev.state) {
        throw new ConflictException('Trạng thái hiện vật vừa thay đổi. Vui lòng tải lại và thử lại.');
      }

      currentRevision.state = RevisionState.IN_REVIEW;
      await this.exhibits.saveRevision(currentRevision, manager);

      currentExhibit.version = (currentExhibit.version ?? 0) + 1;
      await this.exhibits.save(currentExhibit, manager);

      return toExhibitResponse(currentExhibit, currentRevision);
    });

    await this.notifications.revisionSubmitted({ exhibitName: activeRev.content.name, actorId });
    return submitted;
  }

  // =========================================================================
  // 5. DELETE DRAFT & CASCADE DELETION (BR-20)
  // =========================================================================

  /**
   * Xóa mềm hiện vật (BR-20):
   * Chặn nếu hiện vật đã xuất bản/đang hiển thị/có bản đã duyệt, có bản chờ duyệt hoặc có báo cáo liên quan.
   * Chỉ đánh dấu `is_deleted` trong transaction có khóa dòng; revisions/hotspots được giữ để khôi phục.
   */
  async deleteExhibitDraft(
    id: string,
  ): Promise<{ success: boolean; message: string }> {
    await this.softDelete([id], true);
    return {
      success: true,
      message: 'Đã xóa bản nháp hiện vật thành công',
    };
  }

  /** Xóa mềm nhiều hiện vật: tất cả hoặc không (BR-20 cho từng hiện vật). Trả lại danh sách ID để audit ghi từng hiện vật. */
  async removeMany(ids: string[]): Promise<{ ids: string[] }> {
    await this.softDelete(ids, false);
    return { ids };
  }

  private async softDelete(ids: string[], single: boolean): Promise<void> {
    try {
      await this.tx.run(async (manager) => {
        const blocked: BlockedDeletion[] = [];
        // Khóa theo thứ tự ID cố định để hai lệnh xóa hàng loạt chồng nhau không deadlock.
        for (const id of [...ids].sort()) {
          const exhibit = await this.exhibits.findForUpdate(id, manager);
          if (!exhibit || exhibit.isDeleted) {
            blocked.push({ id, reason: 'Không tìm thấy hiện vật', notFound: true });
            continue;
          }
          const revisions = await this.exhibits.findRevisionsForDeletion(id, manager);
          const reason = this.deletionBlock(exhibit, revisions)
            ?? (await this.exhibits.hasReportReferences(id, revisions.map(r => r.id), manager)
              ? 'Hiện vật hoặc phiên bản có báo cáo liên quan nên không thể xóa.'
              : null);
          if (reason) blocked.push({ id, reason });
        }
        assertNothingBlocked(blocked, single);
        await this.exhibits.markDeleted(ids, manager);
      });
    } catch (error) {
      if (this.exhibits.isReportReferenceConflict(error)) {
        throw new ConflictException('Hiện vật hoặc phiên bản có báo cáo liên quan nên không thể xóa.');
      }
      throw error;
    }
  }

  /**
   * Khôi phục hiện vật trong thùng rác: tất cả hoặc không. Chặn khi phòng chứa hiện vật đã bị xóa
   * (khôi phục phòng trước). Hiện vật về cuối thứ tự hiển thị của phòng, revisions/hotspots giữ nguyên
   * (chỉ bản nháp mới xóa được nên hiện vật khôi phục vẫn là nháp). Trả lại ID để audit ghi từng hiện vật.
   */
  async restoreMany(ids: string[]): Promise<{ ids: string[] }> {
    await this.tx.run(async (manager) => {
      const blocked: BlockedDeletion[] = [];
      const restorable: Exhibit[] = [];
      // Khóa theo thứ tự ID cố định để hai lệnh hàng loạt chồng nhau không deadlock.
      for (const id of [...ids].sort()) {
        const exhibit = await this.exhibits.lockDeletedById(id, manager);
        if (!exhibit) {
          blocked.push({ id, reason: 'Không tìm thấy hiện vật trong mục đã xóa', notFound: true });
          continue;
        }
        // FOR SHARE: lệnh xóa phòng song song phải chờ, rồi thấy hiện vật vừa khôi phục (BR-20).
        const room = await this.roomsRepo.lockForShare(exhibit.roomId, manager);
        if (!room || room.isDeleted) {
          blocked.push({ id, reason: `Phòng "${room?.name ?? exhibit.roomId}" đã bị xóa. Hãy khôi phục phòng trước.` });
          continue;
        }
        restorable.push(exhibit);
      }
      assertNothingBlocked(blocked, false, 'restore');

      const nextOrder = new Map<string, number>();
      for (const exhibit of restorable) {
        const order = nextOrder.get(exhibit.roomId) ?? (await this.exhibits.maxDisplayOrder(exhibit.roomId, manager)) + 1;
        await this.exhibits.markRestored(exhibit.id, order, manager);
        nextOrder.set(exhibit.roomId, order + 1);
      }
    });
    return { ids };
  }

  private deletionBlock(exhibit: Exhibit, revisions: ExhibitRevision[]): string | null {
    if (exhibit.publishedRevisionId !== null || exhibit.visibility === ExhibitVisibility.VISIBLE || revisions.some(r => r.state === RevisionState.APPROVED)) {
      return 'Hiện vật có lịch sử xuất bản hoặc phê duyệt nên không thể xóa. Có thể ẩn hiện vật đang công khai khỏi bảo tàng.';
    }
    if (revisions.some(r => r.state === RevisionState.IN_REVIEW)) {
      return 'Hiện vật có phiên bản đang chờ kiểm duyệt, không thể xóa.';
    }
    return null;
  }

  /**
   * Xóa một revision nháp cụ thể (khi exhibit đã có bản xuất bản khác).
   */
  async deleteDraftRevision(
    exhibitId: string,
    revisionId: string,
  ): Promise<{ success: boolean; message: string }> {
    const exhibit = await this.exhibits.findAdminDetailById(exhibitId);
    if (!exhibit || exhibit.isDeleted) {
      throw new NotFoundException('Không tìm thấy hiện vật');
    }

    const revision = await this.exhibits.findRevisionById(revisionId);
    if (!revision || revision.exhibitId !== exhibitId) {
      throw new NotFoundException('Không tìm thấy phiên bản hiện vật');
    }

    // BR-20 & BR-21: Không được xóa revision đang xuất bản hoặc đã approved / in_review
    if (revision.id === exhibit.publishedRevisionId) {
      throw new ConflictException('Không thể xóa phiên bản đang được xuất bản');
    }

    if (revision.state === RevisionState.APPROVED) {
      throw new ConflictException('Không thể xóa phiên bản đã được phê duyệt');
    }

    if (revision.state === RevisionState.IN_REVIEW) {
      throw new ConflictException('Không thể xóa phiên bản đang chờ kiểm duyệt');
    }

    await this.tx.run(async (manager) => {
      await this.exhibits.deleteHotspotsByRevisionIds([revisionId], manager);
      await this.exhibits.deleteRevisionById(revisionId, manager);
    });

    return {
      success: true,
      message: 'Đã xóa phiên bản nháp thành công',
    };
  }

  // =========================================================================
  // 6. REORDER & REVISION HISTORY
  // =========================================================================

  /**
   * Sắp xếp lại thứ tự hiện vật trong một phòng trưng bày.
   * `exhibitIds` phải là đúng toàn bộ hiện vật chưa xóa của phòng (chỉ khác thứ tự): thiếu,
   * thừa, trùng hoặc id của phòng khác → 422 và không ghi gì.
   */
  async reorderExhibits(
    roomId: string,
    exhibitIds: string[],
  ): Promise<{ success: boolean; message: string }> {
    const room = await this.roomsRepo.findById(roomId);
    if (!room || room.isDeleted) {
      throw new NotFoundException('Không tìm thấy phòng trưng bày');
    }

    await this.tx.run(async (manager) => {
      const roomExhibitIds = new Set(await this.exhibits.findIdsByRoomForUpdate(roomId, manager));
      const requested = new Set(exhibitIds);
      const isSamePermutation =
        requested.size === exhibitIds.length &&
        requested.size === roomExhibitIds.size &&
        exhibitIds.every((id) => roomExhibitIds.has(id));
      if (!isSamePermutation) {
        const message = `exhibitIds phải gồm đúng ${roomExhibitIds.size} hiện vật của phòng, mỗi hiện vật một lần`;
        throw new DomainValidationException(
          [{ field: 'exhibitIds', code: 'reorder_ids_mismatch', message }],
          message,
        );
      }

      for (let i = 0; i < exhibitIds.length; i++) {
        await this.exhibits.updateDisplayOrder(exhibitIds[i], roomId, i + 1, manager);
      }
    });

    return {
      success: true,
      message: 'Đã cập nhật thứ tự hiện vật thành công',
    };
  }

  /**
   * Lấy lịch sử các phiên bản của một hiện vật.
   */
  async getRevisionsHistory(exhibitId: string): Promise<AdminRevisionResponse[]> {
    const exhibit = await this.exhibits.findAdminDetailById(exhibitId);
    if (!exhibit || exhibit.isDeleted) {
      throw new NotFoundException('Không tìm thấy hiện vật');
    }
    const revisions = await this.exhibits.findRevisionsByExhibitId(exhibitId);
    return revisions.map((revision) => this.toAdminRevision(revision));
  }

  /**
   * Lấy chi tiết một phiên bản theo ID.
   */
  async getRevisionDetail(
    exhibitId: string,
    revisionId: string,
  ): Promise<AdminRevisionResponse> {
    const revision = await this.exhibits.findRevisionById(revisionId);
    if (!revision || revision.exhibitId !== exhibitId) {
      throw new NotFoundException('Không tìm thấy phiên bản hiện vật');
    }
    return this.toAdminRevision(revision);
  }

  // =========================================================================
  // 7. PRIVATE HELPER METHODS
  // =========================================================================

  /** Media của revision đang xem, URL đã ký để Preview xem được media của Draft. */
  private revisionMedia(revision: ExhibitRevision | null | undefined): AdminRevisionMedia | null {
    return revision ? toAdminRevisionMedia(revision, (key) => this.mediaUrls.signedUrl(key)) : null;
  }

  /** Revision dạng DTO: không trả entity thô (User kèm passwordHash, media kèm storageKey). */
  private toAdminRevision(revision: ExhibitRevision): AdminRevisionResponse {
    return toAdminRevision(revision, (key) => this.mediaUrls.signedUrl(key));
  }

  private buildContentFromCreateDto(
    dto: CreateExhibitDto,
  ): ExhibitRevisionContent {
    return {
      name: (dto.name ? (typeof dto.name === 'string' ? dto.name : dto.name) : { vi: '', en: '' }) as unknown as string,
      description: (dto.description ? (typeof dto.description === 'string' ? dto.description : dto.description) : { vi: '', en: '' }) as unknown as string,
      position: dto.getResolvedPosition ? dto.getResolvedPosition() : {
        x: dto.position?.x ?? dto.positionX ?? 0,
        y: dto.position?.y ?? dto.positionY ?? 0,
        z: dto.position?.z ?? dto.positionZ ?? 0,
      },
      rotation: dto.getResolvedRotation ? dto.getResolvedRotation() : {
        x: dto.rotation?.x ?? dto.rotationX ?? 0,
        y: dto.rotation?.y ?? dto.rotationY ?? 0,
        z: dto.rotation?.z ?? dto.rotationZ ?? 0,
      },
      scale: dto.getResolvedScale ? dto.getResolvedScale() : {
        x: dto.scale?.x ?? dto.scaleX ?? 1,
        y: dto.scale?.y ?? dto.scaleY ?? 1,
        z: dto.scale?.z ?? dto.scaleZ ?? 1,
      },
      placeholderShape: dto.placeholderShape ?? 'box',
      placeholderColor: dto.placeholderColor ?? '#8b7355',
      transcript: (dto.transcript ?? dto.transcriptPlain ?? null) as unknown as string | null,
      altText: dto.altText ?? dto.altTextPlain ?? null,
    } as unknown as ExhibitRevisionContent;
  }

  private mergeContentWithUpdateDto(
    prev: Record<string, unknown> = {},
    dto: UpdateExhibitDto,
  ): ExhibitRevisionContent {
    const prevPos = (prev.position as { x: number; y: number; z: number }) ?? {
      x: 0,
      y: 0,
      z: 0,
    };
    const prevRot = (prev.rotation as { x: number; y: number; z: number }) ?? {
      x: 0,
      y: 0,
      z: 0,
    };
    const prevScale = (prev.scale as { x: number; y: number; z: number }) ?? {
      x: 1,
      y: 1,
      z: 1,
    };

    return {
      name: (dto.name !== undefined ? dto.name : prev.name) as unknown as string,
      description: (dto.description !== undefined ? dto.description : prev.description) as unknown as string,
      position: {
        x: dto.position?.x ?? dto.positionX ?? prevPos.x ?? 0,
        y: dto.position?.y ?? dto.positionY ?? prevPos.y ?? 0,
        z: dto.position?.z ?? dto.positionZ ?? prevPos.z ?? 0,
      },
      rotation: {
        x: dto.rotation?.x ?? dto.rotationX ?? prevRot.x ?? 0,
        y: dto.rotation?.y ?? dto.rotationY ?? prevRot.y ?? 0,
        z: dto.rotation?.z ?? dto.rotationZ ?? prevRot.z ?? 0,
      },
      scale: {
        x: dto.scale?.x ?? dto.scaleX ?? prevScale.x ?? 1,
        y: dto.scale?.y ?? dto.scaleY ?? prevScale.y ?? 1,
        z: dto.scale?.z ?? dto.scaleZ ?? prevScale.z ?? 1,
      },
      placeholderShape: (dto.placeholderShape ?? prev.placeholderShape ?? 'box') as string,
      placeholderColor: (dto.placeholderColor ?? prev.placeholderColor ?? '#8b7355') as string,
      transcript: (dto.transcript !== undefined
        ? dto.transcript
        : dto.transcriptPlain !== undefined
        ? dto.transcriptPlain
        : prev.transcript ?? null) as unknown as string | null,
      altText: (dto.altText !== undefined
        ? dto.altText
        : dto.altTextPlain !== undefined
        ? dto.altTextPlain
        : prev.altText ?? null) as unknown,
    } as unknown as ExhibitRevisionContent;
  }
}
