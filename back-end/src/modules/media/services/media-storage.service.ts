import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { Inject, Injectable } from '@nestjs/common';
import { MediaFormatSpec } from '../inspection/media-formats';
import { ByteRange, MEDIA_STORAGE_DRIVER, MediaStorageDriver, StoredObject } from '../storage/media-storage-driver';

/** Tiền tố URL phân phối file media (ngoài prefix /api). */
export const PUBLIC_MEDIA_URL_PREFIX = '/media';

const QUARANTINE_PREFIX = 'quarantine/';
/** Chỉ chữ thường, số và các phân cách an toàn; không có "..", "\" hay đường dẫn tuyệt đối. */
const SAFE_KEY = /^[a-z0-9]+(?:[/_.-][a-z0-9]+)*$/;

/** Thư mục con theo kind trong vùng public. */
const KIND_DIRECTORIES: Record<string, string> = {
  model: 'models',
  image: 'images',
  audio: 'audio',
  subtitle: 'subtitles',
};

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/** Hậu tố key ảnh thu nhỏ: `<key ảnh gốc>.w<độ rộng>.webp`. */
const VARIANT_SUFFIX = /\.w([0-9]{2,4})\.webp$/;
const MANAGED_KEY = new RegExp(
  `^(?:uploads/(?:${Object.values(KIND_DIRECTORIES).join('|')})/${UUID}\\.[a-z0-9]{1,8}`
  + `|uploads/images/${UUID}\\.(?:jpg|png|webp)${VARIANT_SUFFIX.source.slice(0, -1)}`
  + `|quarantine/${UUID}\\.bin)$`,
);

/** Key file ảnh thu nhỏ (WebP) của ảnh gốc `storageKey` ở độ rộng `width`. */
export function imageVariantKey(storageKey: string, width: number): string {
  return `${storageKey}.w${width}.webp`;
}

/**
 * Lưu file media qua driver (đĩa cục bộ hoặc Supabase Storage). Storage key do server sinh
 * (UUID), mỗi file một key duy nhất và không bao giờ bị ghi đè — media đang dùng không thể
 * bị thay thế (BR-21).
 */
@Injectable()
export class MediaStorageService {
  constructor(@Inject(MEDIA_STORAGE_DRIVER) private readonly driver: MediaStorageDriver) {}

  /** Sinh storage key mới: `uploads/<kind>/<uuid>.<ext>` hoặc `quarantine/<uuid>.bin`. */
  createKey(spec: MediaFormatSpec, isQuarantined = false): string {
    const id = randomUUID();
    if (isQuarantined) return `${QUARANTINE_PREFIX}${id}.bin`;
    return `uploads/${KIND_DIRECTORIES[spec.kind]}/${id}.${spec.extension}`;
  }

  /**
   * Key do chính `createKey` sinh ra (uuid + đúng thư mục/đuôi). Job dọn file mồ côi CHỈ được xóa các key này — model
   * phòng, seed hay file khác chung bucket/thư mục không bao giờ bị đụng.
   */
  isManagedKey(key: string): boolean {
    return MANAGED_KEY.test(key);
  }

  /** Key của bản ghi media sở hữu file: ảnh thu nhỏ → key ảnh gốc, file khác → chính nó. */
  ownerKey(key: string): string {
    return key.replace(VARIANT_SUFFIX, '');
  }

  /** Mọi object do media quản lý đang có trong storage (`uploads/` và `quarantine/`). */
  async *listManaged(): AsyncIterable<StoredObject> {
    for (const prefix of ['uploads/', 'quarantine/'] as const) {
      for await (const object of this.driver.list(prefix)) {
        if (this.isManagedKey(object.key)) yield object;
      }
    }
  }

  isQuarantineKey(key: string): boolean {
    return key.startsWith(QUARANTINE_PREFIX);
  }

  /** Ghi file; báo lỗi nếu key đã tồn tại thay vì ghi đè. */
  async save(key: string, data: Buffer): Promise<void> {
    assertSafeKey(key);
    await this.driver.put(key, data);
  }

  /**
   * Ghi file dẫn xuất (ảnh thu nhỏ), thay bản cũ nếu đã có. Chỉ dùng cho file sinh lại được từ file gốc —
   * file gốc luôn đi qua `save` và không bao giờ bị ghi đè (BR-21).
   */
  async saveDerived(key: string, data: Buffer): Promise<void> {
    assertSafeKey(key);
    if (!VARIANT_SUFFIX.test(key)) throw new Error(`Không phải key file dẫn xuất: ${key}`);
    try {
      await this.driver.put(key, data);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      await this.driver.delete(key);
      await this.driver.put(key, data);
    }
  }

  /** Xóa file; bỏ qua nếu file không còn tồn tại. */
  async remove(key: string): Promise<void> {
    assertSafeKey(key);
    await this.driver.delete(key);
  }

  /**
   * Mở luồng đọc file trong vùng public để phân phối; `null` nếu key thuộc vùng cách ly,
   * không hợp lệ hoặc file không còn (không bao giờ đọc file quarantine ra ngoài).
   */
  async openPublic(key: string, range?: ByteRange): Promise<Readable | null> {
    if (this.isQuarantineKey(key) || !SAFE_KEY.test(key)) return null;
    return this.driver.read(key, range);
  }
}

function assertSafeKey(key: string): void {
  if (!SAFE_KEY.test(key)) throw new Error(`Storage key không hợp lệ: ${key}`);
}
