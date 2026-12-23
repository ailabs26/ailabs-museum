import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import { INestApplication, RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { MEDIA_DELIVERY_ROUTE, MediaDeliveryController } from '../controllers/media-delivery.controller';
import { Media, MediaKind, MediaProcessingState } from '../entities/media.entity';
import { MediaRepository } from '../repositories/media.repository';
import { ImageVariantService } from '../services/image-variant.service';
import { pickImageVariant, variantWidths } from '../services/image-variant.utils';
import { MediaDeliveryService } from '../services/media-delivery.service';
import { imageVariantKey, MediaStorageService } from '../services/media-storage.service';
import { MEDIA_URL_OPTIONS, MediaUrlService } from '../services/media-url.service';
import { LocalStorageDriver } from '../storage/local-storage.driver';
import { ByteRange, MEDIA_STORAGE_DRIVER, MediaStorageDriver, StoredObject } from '../storage/media-storage-driver';
import { TEST_MEDIA_URL_OPTIONS } from './media-test-doubles';

/** Kho trong RAM, đúng hợp đồng driver: put trùng key → EEXIST. */
class MemoryDriver implements MediaStorageDriver {
  files = new Map<string, Buffer>();
  failPutAfter = Infinity;
  async put(key: string, data: Buffer): Promise<void> {
    if (this.failPutAfter-- <= 0) throw new Error('storage down');
    if (this.files.has(key)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
    this.files.set(key, data);
  }
  async delete(key: string): Promise<void> { this.files.delete(key); }
  async read(key: string, range?: ByteRange): Promise<Readable | null> {
    const file = this.files.get(key);
    if (!file) return null;
    return Readable.from(range ? file.subarray(range.start, range.end + 1) : file);
  }
  async *list(): AsyncIterable<StoredObject> { /* không dùng */ }
}

/** Ảnh JPEG có nhiễu (gần ảnh chụp thật, không nén được quá mức). */
function noisyJpeg(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 40 } } })
    .jpeg({ quality: 90 }).toBuffer();
}

const imageKey = () => `uploads/images/${randomUUID()}.jpg`;

describe('ImageVariantService.generate', () => {
  it('sinh WebP 320/640/960/1280 cho ảnh lớn, lưu cạnh file gốc, nhẹ hơn file gốc, không giữ EXIF', async () => {
    const driver = new MemoryDriver();
    const service = new ImageVariantService(new MediaStorageService(driver));
    const original = await sharp(await noisyJpeg(1600, 1000)).withMetadata({ exif: { IFD0: { Copyright: 'secret' } } }).toBuffer();
    const key = imageKey();

    const info = await service.generate(key, original);

    assert.deepEqual([info.width, info.height], [1600, 1000]);
    assert.deepEqual(variantWidths(info.variants), [320, 640, 960, 1280]);
    for (const width of [320, 640, 960, 1280]) {
      const data = driver.files.get(imageVariantKey(key, width))!;
      const meta = await sharp(data).metadata();
      assert.equal(meta.format, 'webp');
      assert.deepEqual([meta.width, meta.height], [width, Math.round((width * 1000) / 1600)]);
      assert.equal(meta.exif, undefined, 'không chép EXIF sang bản thu nhỏ');
      assert.equal(info.variants[String(width)], data.length);
      assert.ok(data.length < original.length);
    }
  });

  it('không phóng to: ảnh hẹp hơn 320 px không có bản thu nhỏ; ảnh 700 px chỉ có 320 và 640', async () => {
    const service = new ImageVariantService(new MediaStorageService(new MemoryDriver()));
    assert.deepEqual((await service.generate(imageKey(), await noisyJpeg(300, 200))).variants, {});
    assert.deepEqual(variantWidths((await service.generate(imageKey(), await noisyJpeg(700, 500))).variants), [320, 640]);
  });

  it('xoay theo EXIF orientation: kích thước trả về và bản thu nhỏ theo chiều hiển thị', async () => {
    const driver = new MemoryDriver();
    const service = new ImageVariantService(new MediaStorageService(driver));
    const key = imageKey();
    // Ảnh lưu 800×400, orientation 6 (xoay 90°) → hiển thị 400×800.
    const info = await service.generate(key, await sharp(await noisyJpeg(800, 400)).withMetadata({ orientation: 6 }).toBuffer());
    assert.deepEqual([info.width, info.height], [400, 800]);
    const meta = await sharp(driver.files.get(imageVariantKey(key, 320))!).metadata();
    assert.deepEqual([meta.width, meta.height], [320, 640]);
  });

  it('lỗi kho giữa chừng: dọn các bản đã lưu rồi ném lỗi; ảnh hỏng → ném lỗi', async () => {
    const driver = new MemoryDriver();
    driver.failPutAfter = 1;
    const service = new ImageVariantService(new MediaStorageService(driver));
    await assert.rejects(service.generate(imageKey(), await noisyJpeg(1600, 1000)), /storage down/);
    assert.equal(driver.files.size, 0);
    await assert.rejects(service.generate(imageKey(), Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01])));
  });

  it('chạy lại (script sinh bổ sung) thay bản thu nhỏ cũ thay vì báo trùng key', async () => {
    const driver = new MemoryDriver();
    const service = new ImageVariantService(new MediaStorageService(driver));
    const key = imageKey();
    const image = await noisyJpeg(700, 500);
    await service.generate(key, image);
    const again = await service.generate(key, image);
    assert.deepEqual(variantWidths(again.variants), [320, 640]);
  });
});

describe('pickImageVariant', () => {
  const variants = { 320: 1, 640: 2, 1280: 3 };
  it('chọn bản nhỏ nhất rộng ≥ yêu cầu; quá lớn / không có bản nào → null (ảnh gốc)', () => {
    assert.equal(pickImageVariant(variants, '1'), 320);
    assert.equal(pickImageVariant(variants, '320'), 320);
    assert.equal(pickImageVariant(variants, '321'), 640);
    assert.equal(pickImageVariant(variants, '1280'), 1280);
    assert.equal(pickImageVariant(variants, '1281'), null);
    assert.equal(pickImageVariant({}, '320'), null);
    assert.equal(pickImageVariant(null, '320'), null);
  });
  it('tham số sai → null', () => {
    for (const value of [undefined, '', '0', '-5', '01', '12345', '3.5', 'abc', ['320'], 320]) {
      assert.equal(pickImageVariant(variants, value), null, String(value));
    }
  });
});

describe('MediaDeliveryController + ?w= (HTTP thật, file thật)', () => {
  let app: INestApplication;
  let workDir: string;
  let driver: LocalStorageDriver;
  const rows = new Map<string, Media>();
  const publicIds = new Set<string>();
  const repo = {
    findDeliverableByKey: async (key: string) => rows.get(key) ?? null,
    isPubliclyReferenced: async (id: string) => publicIds.has(id),
  };
  const urls = new MediaUrlService(TEST_MEDIA_URL_OPTIONS);
  let image: Media;
  let original: Buffer;

  const http = () => request(app.getHttpServer());
  /** Đọc body nhị phân (superagent mặc định không parse ảnh WebP/JPEG thành Buffer). */
  const binary = (res: request.Response, cb: (err: Error | null, body: Buffer) => void) => {
    const r = res as unknown as NodeJS.ReadableStream;
    const chunks: Buffer[] = [];
    r.on('data', (c: Buffer) => chunks.push(c));
    r.on('end', () => cb(null, Buffer.concat(chunks)));
  };

  before(async () => {
    workDir = await mkdtemp(join(tmpdir(), 'media-variants-'));
    driver = new LocalStorageDriver({ publicRoot: join(workDir, 'public'), quarantineRoot: join(workDir, 'q') });
    const storage = new MediaStorageService(driver);
    original = await noisyJpeg(1600, 1000);
    const storageKey = imageKey();
    await storage.save(storageKey, original);
    const info = await new ImageVariantService(storage).generate(storageKey, original);
    image = Object.assign(new Media(), {
      id: randomUUID(), kind: MediaKind.IMAGE, storageKey, mimeType: 'image/jpeg', sizeBytes: String(original.length),
      checksumSha256: createHash('sha256').update(original).digest('hex'), processingState: MediaProcessingState.READY,
      isDeleted: false, ...info,
    });
    rows.set(storageKey, image);

    const moduleRef = await Test.createTestingModule({
      controllers: [MediaDeliveryController],
      providers: [
        MediaDeliveryService,
        MediaStorageService,
        { provide: MediaUrlService, useValue: urls },
        { provide: MEDIA_URL_OPTIONS, useValue: TEST_MEDIA_URL_OPTIONS },
        { provide: MEDIA_STORAGE_DRIVER, useValue: driver },
        { provide: MediaRepository, useValue: repo },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api', { exclude: [{ path: MEDIA_DELIVERY_ROUTE, method: RequestMethod.GET }] });
    await app.init();
  });

  after(async () => {
    await app?.close();
    await rm(workDir, { recursive: true, force: true });
  });

  it('?w=300 → WebP 320 với ETag riêng; ?w=5000 / không có w → ảnh gốc', async () => {
    publicIds.add(image.id);
    const small = await http().get(`/media/${image.storageKey}?w=300`).buffer(true).parse(binary).expect(200);
    assert.equal(small.headers['content-type'], 'image/webp');
    assert.equal(small.headers['etag'], `"${image.checksumSha256}-w320"`);
    assert.equal(small.headers['cache-control'], 'no-cache');
    assert.equal(Number(small.headers['content-length']), image.variants['320']);
    assert.equal((await sharp(small.body as Buffer).metadata()).width, 320);

    for (const query of ['?w=5000', '', '?w=abc']) {
      const res = await http().get(`/media/${image.storageKey}${query}`).buffer(true).parse(binary).expect(200);
      assert.equal(res.headers['content-type'], 'image/jpeg', query);
      assert.ok((res.body as Buffer).equals(original), query);
    }
  });

  it('304 theo ETag của đúng bản thu nhỏ; ETag của ảnh gốc không làm bản thu nhỏ thành 304', async () => {
    publicIds.add(image.id);
    await http().get(`/media/${image.storageKey}?w=640`).set('If-None-Match', `"${image.checksumSha256}-w640"`).expect(304);
    await http().get(`/media/${image.storageKey}?w=640`).set('If-None-Match', `"${image.checksumSha256}"`).expect(200);
  });

  it('quyền xem theo media gốc: media không công khai → 404 cho cả ?w=; URL ký của ảnh gốc mở được bản thu nhỏ', async () => {
    publicIds.clear();
    await http().get(`/media/${image.storageKey}?w=320`).expect(404);
    const signed = urls.signedUrl(image.storageKey)!;
    const res = await http().get(`${new URL(signed).pathname}${new URL(signed).search}&w=320`).expect(200);
    assert.equal(res.headers['content-type'], 'image/webp');
    assert.equal(res.headers['cache-control'], 'private, no-store');
  });

  it('file thu nhỏ mất khỏi kho → gửi ảnh gốc thay vì 404', async () => {
    publicIds.add(image.id);
    await unlink(join(workDir, 'public', imageVariantKey(image.storageKey, 1280)));
    const res = await http().get(`/media/${image.storageKey}?w=1000`).buffer(true).parse(binary).expect(200);
    assert.equal(res.headers['content-type'], 'image/jpeg');
    assert.equal(res.headers['etag'], `"${image.checksumSha256}"`);
    assert.ok((res.body as Buffer).equals(original));
  });
});
