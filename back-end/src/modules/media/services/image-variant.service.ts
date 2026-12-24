import { Injectable } from '@nestjs/common';
import sharp, { type Sharp } from 'sharp';
import { MAX_IMAGE_DIMENSION } from '../inspection/media-formats';
import { IMAGE_VARIANT_WIDTHS } from './image-variant.utils';
import { imageVariantKey, MediaStorageService } from './media-storage.service';

/** Chất lượng WebP: ảnh hiện vật không cần nét như ảnh gốc ở cỡ thu nhỏ, giảm đáng kể dung lượng. */
const WEBP_QUALITY = 78;

export interface ImageVariantInfo {
  /** Kích thước ảnh gốc sau khi xoay theo EXIF (đúng chiều hiển thị). */
  width: number;
  height: number;
  /** Độ rộng (chuỗi) → số byte của bản thu nhỏ đã lưu. */
  variants: Record<string, number>;
}

/** Mở ảnh với cùng giới hạn chống decompression bomb như lúc kiểm tra upload. */
function open(buffer: Buffer): Sharp {
  return sharp(buffer, { limitInputPixels: MAX_IMAGE_DIMENSION * MAX_IMAGE_DIMENSION, failOn: 'error' });
}

/**
 * Sinh ảnh thu nhỏ WebP cho media ảnh (JPEG/PNG/WebP đã qua kiểm tra định dạng) và lưu cạnh file gốc.
 * Chỉ sinh độ rộng nhỏ hơn ảnh gốc và nhẹ hơn file gốc — không phóng to, không tạo bản thừa.
 * Metadata (EXIF, GPS…) không được chép sang bản thu nhỏ.
 */
@Injectable()
export class ImageVariantService {
  constructor(private readonly storage: MediaStorageService) {}

  /** Sinh và lưu ảnh thu nhỏ của file `storageKey`. Lỗi giữa chừng thì dọn các file đã lưu rồi ném lỗi. */
  async generate(storageKey: string, buffer: Buffer): Promise<ImageVariantInfo> {
    const metadata = await open(buffer).metadata();
    if (!metadata.width || !metadata.height) throw new Error('Không đọc được kích thước ảnh');
    // Orientation 5–8: ảnh lưu xoay 90°, chiều hiển thị đổi rộng ↔ cao.
    const rotated = (metadata.orientation ?? 1) >= 5;
    const width = rotated ? metadata.height : metadata.width;
    const height = rotated ? metadata.width : metadata.height;

    const variants: Record<string, number> = {};
    const saved: string[] = [];
    try {
      for (const target of IMAGE_VARIANT_WIDTHS) {
        if (target >= width) break;
        const data = await open(buffer).rotate().resize({ width: target }).webp({ quality: WEBP_QUALITY }).toBuffer();
        if (data.length >= buffer.length) continue;
        const key = imageVariantKey(storageKey, target);
        await this.storage.saveDerived(key, data);
        saved.push(key);
        variants[String(target)] = data.length;
      }
    } catch (error) {
      // Dọn tốt nhất có thể; lỗi dọn không được che lỗi gốc (file sót lại do job dọn file mồ côi xử lý).
      await Promise.all(saved.map((key) => this.storage.remove(key).catch(() => undefined)));
      throw error;
    }
    return { width, height, variants };
  }

  /** Xóa các ảnh thu nhỏ đã ghi nhận của file `storageKey` (bỏ qua file không còn). */
  async remove(storageKey: string, variants: Record<string, number> | null | undefined): Promise<void> {
    await this.removeKeys(Object.keys(variants ?? {}).map((width) => imageVariantKey(storageKey, Number(width))));
  }

  private async removeKeys(keys: string[]): Promise<void> {
    for (const key of keys) await this.storage.remove(key);
  }
}
