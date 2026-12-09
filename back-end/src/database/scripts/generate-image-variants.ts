import { dataSource } from '../../config/data-source';
import { mediaConfig } from '../../config/media.config';
import { ImageVariantService } from '../../modules/media/services/image-variant.service';
import { MediaStorageService } from '../../modules/media/services/media-storage.service';
import { LocalStorageDriver } from '../../modules/media/storage/local-storage.driver';
import { MediaStorageDriver } from '../../modules/media/storage/media-storage-driver';
import { SupabaseStorageDriver } from '../../modules/media/storage/supabase-storage.driver';

/**
 * Sinh ảnh thu nhỏ WebP cho media ảnh có từ trước khi có tính năng này (`width IS NULL`).
 * Dùng đúng DB (`DATABASE_URL`) và kho file (`MEDIA_STORAGE_DRIVER`) trong `.env`. Chạy lại an toàn: chỉ xử lý ảnh
 * chưa có kích thước, bỏ qua ảnh đã xoá mềm (file có thể đã bị dọn khỏi kho); ảnh lỗi được báo và bỏ qua.
 *
 *   npm run media:variants -- --dry-run   # chỉ đếm số ảnh cần xử lý
 *   npm run media:variants
 */
const BATCH = 50;

function createDriver(): MediaStorageDriver {
  const media = mediaConfig();
  if (media.storageDriver !== 'supabase') return new LocalStorageDriver();
  if (!media.supabase.url || !media.supabase.serviceKey) {
    throw new Error('MEDIA_STORAGE_DRIVER=supabase nhưng thiếu SUPABASE_URL hoặc SUPABASE_SECRET_KEY');
  }
  return new SupabaseStorageDriver(media.supabase);
}

async function readAll(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  await dataSource.initialize();
  try {
    const pending = `kind = 'image' AND processing_state = 'ready' AND is_deleted = false AND width IS NULL`;
    const [{ count }] = await dataSource.query(`SELECT COUNT(*)::int AS count FROM media WHERE ${pending}`);
    console.log(`${count} ảnh chưa có ảnh thu nhỏ (kho: ${mediaConfig().storageDriver}).`);
    if (dryRun || count === 0) return;

    const storage = new MediaStorageService(createDriver());
    const variants = new ImageVariantService(storage);
    const counts = { done: 0, missing: 0, failed: 0 };
    let after = '00000000-0000-0000-0000-000000000000';
    for (;;) {
      const rows: { id: string; storage_key: string }[] = await dataSource.query(
        `SELECT id, storage_key FROM media WHERE ${pending} AND id > $1 ORDER BY id LIMIT $2`, [after, BATCH],
      );
      if (rows.length === 0) break;
      for (const row of rows) {
        after = row.id;
        const stream = await storage.openPublic(row.storage_key);
        if (!stream) {
          counts.missing++;
          console.error(`✗ ${row.storage_key}: không còn file gốc trong kho`);
          continue;
        }
        try {
          const info = await variants.generate(row.storage_key, await readAll(stream));
          await dataSource.query(
            'UPDATE media SET width = $2, height = $3, variants = $4 WHERE id = $1 AND width IS NULL',
            [row.id, info.width, info.height, JSON.stringify(info.variants)],
          );
          counts.done++;
          console.log(`✓ ${row.storage_key} ${info.width}×${info.height} → [${Object.keys(info.variants).join(', ')}]`);
        } catch (error) {
          counts.failed++;
          console.error(`✗ ${row.storage_key}: ${(error as Error).message}`);
        }
      }
    }
    console.log(`Xong: ${counts.done} ảnh đã xử lý, ${counts.missing} thiếu file gốc, ${counts.failed} lỗi.`);
    if (counts.missing || counts.failed) process.exitCode = 1;
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
