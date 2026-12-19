import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { withDeletedAt, type Trashed } from '../../../common/dto/deleted-filter.dto';
import { assertNothingBlocked, type BlockedDeletion } from '../../../common/exceptions/deletion-blocked';
import { DomainValidationException } from '../../../common/exceptions/validation.exception';
import { Paginated } from '../../../common/types/paginated.type';
import { ListMediaQueryDto } from '../dto/list-media-query.dto';
import { MediaResponse, toMediaResponse } from '../dto/media-response.dto';
import { UpdateMediaDto } from '../dto/update-media.dto';
import { UploadMediaDto } from '../dto/upload-media.dto';
import { Media, MediaKind, MediaProcessingState } from '../entities/media.entity';
import { MediaErrorCode, MediaFormatError } from '../inspection/media-format.error';
import { MEGABYTE, MediaFormatSpec } from '../inspection/media-formats';
import { MediaRepository, type MediaUsage } from '../repositories/media.repository';
import { ImageVariantInfo, ImageVariantService } from './image-variant.service';
import { MediaInspectionService } from './media-inspection.service';
import { MediaStorageService } from './media-storage.service';
import { MediaUrlService } from './media-url.service';

/** Phần file multer cung cấp mà service cần (memory storage). */
export interface UploadedMediaFile {
  buffer: Buffer;
  originalname?: string;
}

/** Chạy trong cùng transaction với việc tạo media `ready`; ném lỗi thì media không được lưu. */
export type MediaSavedHook = (mediaId: string, manager: EntityManager) => Promise<void>;

const METADATA_FIELDS = ['altText', 'source', 'author', 'license'] as const;
const MAX_ORIGINAL_NAME_LENGTH = 255;

function fileError(code: MediaErrorCode, message: string) {
  return [{ field: 'file', code, message }];
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / MEGABYTE).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} MB`;
}

/**
 * Làm sạch tên file gốc để lưu hiển thị: sửa tên UTF-8 bị multer đọc thành latin1,
 * bỏ phần đường dẫn và ký tự điều khiển, giới hạn độ dài.
 */
export function sanitizeOriginalName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  // Busboy giải mã tên file theo latin1: mỗi byte UTF-8 thành một ký tự U+0080–U+00FF.
  const isLatin1Mojibake = /[\u0080-ÿ]/.test(name) && !/[Ā-￿]/.test(name);
  const decoded = isLatin1Mojibake ? Buffer.from(name, 'latin1').toString('utf8') : name;
  const readable = decoded.includes('�') ? name : decoded;
  const baseName = readable.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = baseName.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned ? Array.from(cleaned).slice(0, MAX_ORIGINAL_NAME_LENGTH).join('') : null;
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly mediaRepo: MediaRepository,
    private readonly storage: MediaStorageService,
    private readonly inspection: MediaInspectionService,
    private readonly tx: TransactionManager,
    private readonly urls: MediaUrlService,
    // Optional: module test tự dựng provider vẫn chạy được; không inject thì dùng service trên cùng kho lưu trữ.
    @Optional() private readonly imageVariants: ImageVariantService = new ImageVariantService(storage),
  ) {}

  /** Thư viện media cho Admin CMS (phân trang, lọc kind/trạng thái); `deleted=true` → thùng rác. */
  async list(query: ListMediaQueryDto): Promise<Paginated<MediaResponse | Trashed<MediaResponse>>> {
    const result = await this.mediaRepo.listPaginated(query);
    return { ...result, items: result.items.map((media) => withDeletedAt(this.toResponse(media), media, query.deleted)) };
  }

  async getById(id: string): Promise<MediaResponse> {
    return this.toResponse(await this.findOrFail(id));
  }

  /**
   * Mở nội dung media `ready` cho công cụ CMS cần đọc file (vd chọn tọa độ hotspot trên GLB) —
   * dùng được cả với file seed nằm ngoài `uploads/` (không có URL ký). File cách ly/lỗi: 404.
   */
  async openContent(id: string): Promise<{ media: Media; stream: Readable }> {
    const media = await this.findOrFail(id);
    const stream =
      media.processingState === MediaProcessingState.READY ? await this.storage.openPublic(media.storageKey) : null;
    if (!stream) throw new NotFoundException('Không tìm thấy nội dung media');
    return { media, stream };
  }

  /**
   * Pipeline upload (FR-55–57, NFR-19): nhận diện định dạng thực tế → kiểm tra dung lượng
   * theo định dạng → parse/decode → lưu file → tạo bản ghi. File bị từ chối không được lưu.
   * File gây lỗi không rõ nguyên nhân khi phân tích được đưa vào quarantine.
   * `onSaved` chỉ chạy cho media `ready`; không truyền thì không mở transaction (upload đồng bộ).
   */
  async upload(
    file: UploadedMediaFile | undefined,
    dto: UploadMediaDto,
    actorId: string | null,
    onSaved?: MediaSavedHook,
  ): Promise<MediaResponse> {
    if (!file || !Buffer.isBuffer(file.buffer)) {
      const message = 'Thiếu file upload (field "file" trong multipart/form-data)';
      throw new BadRequestException({ message, errors: fileError(MediaErrorCode.FILE_REQUIRED, message) });
    }
    const buffer = file.buffer;
    const spec = this.identifyOrReject(buffer);

    if (dto.kind && dto.kind !== spec.kind) {
      throw this.reject(
        MediaErrorCode.KIND_MISMATCH,
        `Nội dung file là ${spec.label} (kind "${spec.kind}"), không khớp kind "${dto.kind}" đã chọn`,
      );
    }
    if (buffer.length > spec.maxBytes) {
      const message = `${spec.label} vượt giới hạn ${formatMegabytes(spec.maxBytes)} (file: ${formatMegabytes(buffer.length)})`;
      throw new PayloadTooLargeException({ message, errors: fileError(MediaErrorCode.TOO_LARGE, message) });
    }

    try {
      this.inspection.validateStructure(spec, buffer);
    } catch (error) {
      if (error instanceof MediaFormatError) throw this.reject(error.code, error.message);
      const quarantined = await this.persist(buffer, spec, file, dto, actorId, MediaProcessingState.QUARANTINED);
      this.logger.warn(`Media ${quarantined.id} bị cách ly: ${(error as Error)?.message ?? String(error)}`);
      throw this.reject(
        MediaErrorCode.QUARANTINED,
        `File có cấu trúc bất thường và đã được cách ly để quản trị viên kiểm tra (mã media: ${quarantined.id})`,
      );
    }

    const media = await this.persist(buffer, spec, file, dto, actorId, MediaProcessingState.READY, onSaved);
    return this.toResponse(media);
  }

  /** Cập nhật metadata mô tả & quyền sử dụng. File không bao giờ bị thay thế (BR-21). */
  async update(id: string, dto: UpdateMediaDto): Promise<MediaResponse> {
    const media = await this.findOrFail(id);
    for (const field of METADATA_FIELDS) {
      if (dto[field] !== undefined) media[field] = dto[field] ?? null;
    }
    return this.toResponse((await this.mediaRepo.save(media)) as Media);
  }

  /**
   * Xóa mềm media. BR-21: từ chối nếu exhibit đã xuất bản đang dùng; cũng từ chối khi
   * nội dung chờ duyệt đang dùng. Kiểm tra và xóa chạy trong transaction có khóa dòng.
   * File trên storage được GIỮ LẠI để khôi phục được (xóa mềm đúng nghĩa); dọn file là việc riêng.
   */
  remove(id: string): Promise<void> {
    return this.softDelete([id], true);
  }

  /** Xóa mềm nhiều media: tất cả hoặc không (BR-21 cho từng media). Trả lại danh sách ID để audit ghi từng media. */
  async removeMany(ids: string[]): Promise<{ ids: string[] }> {
    await this.softDelete(ids, false);
    return { ids };
  }

  private async softDelete(ids: string[], single: boolean): Promise<void> {
    await this.tx.run(async (manager) => {
      const deletable: Media[] = [];
      const blocked: BlockedDeletion[] = [];
      // Khóa theo thứ tự ID cố định để hai lệnh xóa hàng loạt chồng nhau không deadlock.
      for (const id of [...ids].sort()) {
        const media = await this.mediaRepo.lockActiveById(id, manager);
        if (!media) {
          blocked.push({ id, reason: 'Không tìm thấy media', notFound: true });
          continue;
        }
        const reason = this.deletionBlock(await this.mediaRepo.countUsage(id, manager));
        if (reason) blocked.push({ id, reason });
        else deletable.push(media);
      }
      assertNothingBlocked(blocked, single);

      for (const media of deletable) {
        media.isDeleted = true;
        media.deletedAt = new Date();
        await this.mediaRepo.save(media, manager);
      }
    });
  }

  /**
   * Khôi phục media trong thùng rác: tất cả hoặc không. File vẫn được giữ khi xóa mềm nên dùng lại
   * được ngay. Trả lại danh sách ID để audit ghi từng media.
   */
  async restoreMany(ids: string[]): Promise<{ ids: string[] }> {
    await this.tx.run(async (manager) => {
      const found = new Set((await this.mediaRepo.lockDeletedByIds(ids, manager)).map((media) => media.id));
      const blocked = ids
        .filter((id) => !found.has(id))
        .map((id): BlockedDeletion => ({ id, reason: 'Không tìm thấy media trong mục đã xóa', notFound: true }));
      assertNothingBlocked(blocked, false, 'restore');
      await this.mediaRepo.markRestored(ids, manager);
    });
    return { ids };
  }

  private deletionBlock(usage: MediaUsage): string | null {
    if (usage.publishedExhibits > 0) {
      return `Media đang được ${usage.publishedExhibits} hiện vật đã xuất bản sử dụng nên không thể xóa (BR-21)`;
    }
    if (usage.pendingRevisions > 0) {
      return `Media đang nằm trong ${usage.pendingRevisions} bản nội dung chờ duyệt nên không thể xóa`;
    }
    return null;
  }

  private identifyOrReject(buffer: Buffer): MediaFormatSpec {
    try {
      return this.inspection.identify(buffer);
    } catch (error) {
      if (error instanceof MediaFormatError) throw this.reject(error.code, error.message);
      throw error;
    }
  }

  /** Lưu file rồi tạo bản ghi; nếu ghi DB thất bại thì dọn file vừa lưu. */
  private async persist(
    buffer: Buffer,
    spec: MediaFormatSpec,
    file: UploadedMediaFile,
    dto: UploadMediaDto,
    actorId: string | null,
    state: MediaProcessingState,
    onSaved?: MediaSavedHook,
  ): Promise<Media> {
    const storageKey = this.storage.createKey(spec, state === MediaProcessingState.QUARANTINED);
    await this.storage.save(storageKey, buffer);
    let image: ImageVariantInfo | null = null;
    try {
      if (spec.kind === MediaKind.IMAGE && state === MediaProcessingState.READY) {
        image = await this.createImageVariants(storageKey, buffer);
      }
      const media = this.mediaRepo.create({
        kind: spec.kind,
        storageKey,
        mimeType: spec.mimeType,
        sizeBytes: String(buffer.length),
        checksumSha256: createHash('sha256').update(buffer).digest('hex'),
        processingState: state,
        originalName: sanitizeOriginalName(file.originalname),
        altText: dto.altText ?? null,
        source: dto.source ?? null,
        author: dto.author ?? null,
        license: dto.license ?? null,
        createdById: actorId,
        width: image?.width ?? null,
        height: image?.height ?? null,
        variants: image?.variants ?? {},
      });
      if (!onSaved) return (await this.mediaRepo.save(media)) as Media;
      return await this.tx.run(async (manager) => {
        const saved = (await this.mediaRepo.save(media, manager)) as Media;
        await onSaved(saved.id, manager);
        return saved;
      });
    } catch (error) {
      await this.imageVariants.remove(storageKey, image?.variants).catch((cleanupError: Error) =>
        this.logger.warn(`Không dọn được ảnh thu nhỏ của ${storageKey}: ${cleanupError.message}`),
      );
      await this.storage.remove(storageKey).catch((cleanupError: Error) =>
        this.logger.warn(`Không dọn được file ${storageKey}: ${cleanupError.message}`),
      );
      throw error;
    }
  }

  /**
   * Ảnh thu nhỏ là tối ưu hiển thị, không phải điều kiện nhận file: sinh lỗi thì vẫn lưu media (client dùng ảnh gốc)
   * và có thể sinh lại sau bằng `npm run media:variants`.
   */
  private async createImageVariants(storageKey: string, buffer: Buffer): Promise<ImageVariantInfo | null> {
    try {
      return await this.imageVariants.generate(storageKey, buffer);
    } catch (error) {
      this.logger.warn(`Không sinh được ảnh thu nhỏ cho ${storageKey}: ${(error as Error)?.message ?? String(error)}`);
      return null;
    }
  }

  private async findOrFail(id: string): Promise<Media> {
    const media = await this.mediaRepo.findActiveById(id);
    if (!media) throw new NotFoundException('Không tìm thấy media');
    return media;
  }

  private reject(code: MediaErrorCode, message: string): DomainValidationException {
    return new DomainValidationException(fileError(code, message), message);
  }

  private toResponse(media: Media): MediaResponse {
    // Thư viện CMS dùng URL đã ký: xem được cả media chưa gắn vào revision public.
    return toMediaResponse(media, this.urls.signedUrl(media.storageKey));
  }
}
