import { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { Media, MediaKind } from '../entities/media.entity';
import { MediaRepository } from '../repositories/media.repository';
import { ByteRange } from '../storage/media-storage-driver';
import { pickImageVariant } from './image-variant.utils';
import { imageVariantKey, MediaStorageService } from './media-storage.service';
import { MediaUrlService } from './media-url.service';

/** Thư mục con hợp lệ trong vùng public — khớp `MediaStorageService.createKey`. */
export const DELIVERABLE_DIRECTORIES = ['models', 'images', 'audio', 'subtitles'] as const;

/** Tên file do server sinh: `<uuid>.<ext>` với đuôi thuộc danh sách định dạng đã hỗ trợ. */
const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:glb|jpg|png|webp|mp3|vtt)$/;

export interface MediaDeliveryRequest {
  directory: string;
  fileName: string;
  /** Tham số `exp` / `sig` của URL đã ký (nếu có). */
  expires?: unknown;
  signature?: unknown;
}

/** Một file cụ thể có thể gửi cho request: file gốc hoặc một ảnh thu nhỏ của nó. */
export interface DeliveryFile {
  storageKey: string;
  sizeBytes: number;
  contentType: string;
  etag: string;
  /** Độ rộng ảnh thu nhỏ; `null` = file gốc. */
  variantWidth: number | null;
}

export interface MediaDelivery {
  media: Media;
  /** `true` khi được phép nhờ URL đã ký (Preview), không phải vì media đang công khai. */
  viaSignature: boolean;
}

/**
 * Quyết định một file media có được phân phối hay không (FR-68, AC-36, AC-51):
 * - media phải tồn tại, chưa xóa mềm, `ready`;
 * - được ít nhất một revision Published hiện hành của hiện vật còn công khai tham chiếu,
 *   HOẶC request mang URL đã ký hợp lệ còn hạn (Preview CMS xem media của Draft).
 * Mọi trường hợp bị từ chối đều trả `null` để caller trả 404 — không phân biệt "không tồn
 * tại" với "không được phép", tránh lộ sự tồn tại của media chưa công khai.
 */
@Injectable()
export class MediaDeliveryService {
  constructor(
    private readonly mediaRepo: MediaRepository,
    private readonly storage: MediaStorageService,
    private readonly urls: MediaUrlService,
  ) {}

  async resolve(request: MediaDeliveryRequest, nowMs: number = Date.now()): Promise<MediaDelivery | null> {
    const { directory, fileName } = request;
    if (!(DELIVERABLE_DIRECTORIES as readonly string[]).includes(directory) || !FILE_NAME.test(fileName)) {
      return null;
    }
    const storageKey = `uploads/${directory}/${fileName}`;

    const media = await this.mediaRepo.findDeliverableByKey(storageKey);
    if (!media) return null;

    const hasSignature = request.expires !== undefined || request.signature !== undefined;
    let viaSignature = false;
    if (hasSignature) {
      // Có gửi chữ ký thì chữ ký phải hợp lệ; chữ ký sai không "rơi" về nhánh công khai
      // để URL ký giả/hết hạn luôn bị từ chối nhất quán.
      if (!this.urls.verify(storageKey, request.expires, request.signature, nowMs)) return null;
      viaSignature = true;
    } else if (!(await this.mediaRepo.isPubliclyReferenced(media.id))) {
      return null;
    }

    return { media, viaSignature };
  }

  /**
   * File gửi cho media đã được `resolve` cho phép, theo thứ tự ưu tiên: ảnh thu nhỏ hợp với `?w=` (nếu có)
   * rồi tới file gốc làm phương án dự phòng khi file thu nhỏ không còn trong kho. Quyền xem luôn xét theo
   * media gốc, nên Ẩn/Gỡ xuất bản có hiệu lực cho mọi bản thu nhỏ của nó.
   */
  files(media: Media, requestedWidth?: unknown): DeliveryFile[] {
    const original: DeliveryFile = {
      storageKey: media.storageKey,
      sizeBytes: Number(media.sizeBytes),
      contentType: media.kind === MediaKind.SUBTITLE ? 'text/vtt; charset=utf-8' : media.mimeType,
      etag: `"${media.checksumSha256}"`,
      variantWidth: null,
    };
    const width = media.kind === MediaKind.IMAGE ? pickImageVariant(media.variants, requestedWidth) : null;
    if (width === null) return [original];
    return [{
      storageKey: imageVariantKey(media.storageKey, width),
      sizeBytes: media.variants[String(width)],
      contentType: 'image/webp',
      // Bản thu nhỏ suy ra tất định từ file gốc + độ rộng.
      etag: `"${media.checksumSha256}-w${width}"`,
      variantWidth: width,
    }, original];
  }

  /** Mở luồng đọc một file của `files()`; `null` nếu file không còn. */
  open(file: DeliveryFile, range?: ByteRange): Promise<Readable | null> {
    return this.storage.openPublic(file.storageKey, range);
  }
}
