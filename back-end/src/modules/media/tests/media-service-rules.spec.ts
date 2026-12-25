import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { ListMediaQueryDto } from '../dto/list-media-query.dto';
import { UploadMediaDto } from '../dto/upload-media.dto';
import { Media, MediaKind, MediaProcessingState } from '../entities/media.entity';
import { MediaRepository } from '../repositories/media.repository';
import { ImageVariantService } from '../services/image-variant.service';
import { MediaService } from '../services/media.service';
import {
  ControllableInspection,
  FailingStorage,
  FakeMediaRepository,
  FakeTransactionManager,
  testMediaUrlService,
} from './media-test-doubles';
import { buildPng } from './media-test-files';

const ACTOR_ID = 'a0000000-0000-4000-8000-000000000001';

describe('MediaService — khôi phục thùng rác, khóa chống deadlock và dọn ảnh thu nhỏ', () => {
  let workDir: string;
  let storage: FailingStorage;
  let inspection: ControllableInspection;
  let repo: FakeMediaRepository;
  let tx: FakeTransactionManager;

  before(async () => {
    workDir = await mkdtemp(join(tmpdir(), 'media-rules-'));
  });

  after(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    const runId = randomUUID();
    storage = new FailingStorage({
      publicRoot: join(workDir, runId, 'public'),
      quarantineRoot: join(workDir, runId, 'quarantine'),
    });
    inspection = new ControllableInspection();
    repo = new FakeMediaRepository();
    tx = new FakeTransactionManager();
  });

  it('restoreMany: khôi phục tất cả media đã xóa trong 1 transaction; chặn 409 tất cả hoặc không nếu có ID không ở thùng rác', async () => {
    const restoredBatches: string[][] = [];
    const deletedA = Object.assign(new Media(), { id: 'm-del-a', isDeleted: true, deletedAt: new Date() });
    const deletedB = Object.assign(new Media(), { id: 'm-del-b', isDeleted: true, deletedAt: new Date() });
    const activeC = Object.assign(new Media(), { id: 'm-live-c', isDeleted: false, deletedAt: null });
    const rows = new Map([deletedA, deletedB, activeC].map((m) => [m.id, m]));

    const mediaRepo = {
      lockDeletedByIds: async (ids: string[]) =>
        ids.map((id) => rows.get(id)).filter((m): m is Media => Boolean(m && m.isDeleted)),
      markRestored: async (ids: string[]) => {
        restoredBatches.push(ids);
        for (const id of ids) Object.assign(rows.get(id)!, { isDeleted: false, deletedAt: null });
      },
    } as unknown as MediaRepository;

    const service = new MediaService(
      mediaRepo,
      storage,
      inspection,
      tx as unknown as TransactionManager,
      testMediaUrlService(),
    );

    await assert.rejects(
      service.restoreMany(['m-del-a', 'm-live-c', 'ghost']),
      (err: unknown) => {
        assert.ok(err instanceof ConflictException);
        const body = err.getResponse() as { errors: Array<{ field: string; message: string }> };
        assert.deepEqual(body.errors.map((e) => e.field), ['m-live-c', 'ghost']);
        assert.match(body.errors[0].message, /Không tìm thấy media trong mục đã xóa/);
        return true;
      },
    );
    assert.deepEqual(restoredBatches, []);
    assert.equal(rows.get('m-del-a')!.isDeleted, true);

    assert.deepEqual(await service.restoreMany(['m-del-a', 'm-del-b']), { ids: ['m-del-a', 'm-del-b'] });
    assert.deepEqual(restoredBatches, [['m-del-a', 'm-del-b']]);
    assert.equal(rows.get('m-del-a')!.isDeleted, false);
    assert.equal(rows.get('m-del-b')!.isDeleted, false);
  });

  it('removeMany khóa media theo thứ tự ID tăng dần để tránh deadlock giữa hai lệnh đồng thời', async () => {
    const lockOrder: string[] = [];
    const mediaRepo = {
      lockActiveById: async (id: string, _m: EntityManager) => {
        lockOrder.push(id);
        return Object.assign(new Media(), { id, isDeleted: false });
      },
      countUsage: async () => ({ publishedExhibits: 0, pendingRevisions: 0 }),
      save: async (m: Media) => m,
    } as unknown as MediaRepository;

    const service = new MediaService(
      mediaRepo,
      storage,
      inspection,
      tx as unknown as TransactionManager,
      testMediaUrlService(),
    );

    await service.removeMany(['m-z', 'm-a', 'm-m']);
    assert.deepEqual(lockOrder, ['m-a', 'm-m', 'm-z']);
  });

  it('list(deleted=true) gắn deletedAt vào kết quả trả về', async () => {
    const deletedAt = new Date('2026-03-01T00:00:00Z');
    const deletedRow = Object.assign(new Media(), {
      id: 'm-1',
      kind: MediaKind.IMAGE,
      storageKey: 'uploads/images/x.png',
      mimeType: 'image/png',
      sizeBytes: '100',
      checksumSha256: 'abc',
      processingState: MediaProcessingState.READY,
      isDeleted: true,
      deletedAt,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    const mediaRepo = {
      listPaginated: async () => ({ items: [deletedRow], total: 1, page: 1, pageSize: 15 }),
    } as unknown as MediaRepository;

    const service = new MediaService(
      mediaRepo,
      storage,
      inspection,
      tx as unknown as TransactionManager,
      testMediaUrlService(),
    );

    const trash = await service.list(Object.assign(new ListMediaQueryDto(), { deleted: true }));
    assert.deepEqual((trash.items[0] as { deletedAt: Date | null }).deletedAt, deletedAt);
  });

  it('upload ảnh: lỗi sinh ảnh thu nhỏ vẫn lưu media gốc thành công; nếu lưu DB thất bại thì dọn cả ảnh thu nhỏ lẫn file gốc', async () => {
    const failingVariants = {
      generate: async () => { throw new Error('sharp crash'); },
      remove: async () => undefined,
    } as unknown as ImageVariantService;

    const okService = new MediaService(
      repo as unknown as MediaRepository,
      storage,
      inspection,
      tx as unknown as TransactionManager,
      testMediaUrlService(),
      failingVariants,
    );
    const saved = await okService.upload({ buffer: buildPng(), originalname: 'a.png' }, new UploadMediaDto(), ACTOR_ID);
    assert.equal(saved.processingState, MediaProcessingState.READY);
    assert.equal(saved.width, null);
    assert.deepEqual(saved.variantWidths, []);

    const removedVariants: Array<{ key: string; variants: unknown }> = [];
    const okVariants = {
      generate: async () => ({ width: 800, height: 600, variants: { 320: 'uploads/images/v-320.webp' } }),
      remove: async (key: string, variants: unknown) => { removedVariants.push({ key, variants }); },
    } as unknown as ImageVariantService;
    repo.saveError = new Error('db write error');

    const cleanupService = new MediaService(
      repo as unknown as MediaRepository,
      storage,
      inspection,
      tx as unknown as TransactionManager,
      testMediaUrlService(),
      okVariants,
    );
    await assert.rejects(
      cleanupService.upload({ buffer: buildPng(), originalname: 'b.png' }, new UploadMediaDto(), ACTOR_ID),
      /db write error/,
    );
    assert.equal(removedVariants.length, 1);
    assert.equal(storage.removed.length, 1);
  });

  it('openContent: file của media READY bị mất trên kho lưu trữ → 404; lỗi identify không phải MediaFormatError được ném nguyên', async () => {
    const service = new MediaService(
      repo as unknown as MediaRepository,
      storage,
      inspection,
      tx as unknown as TransactionManager,
      testMediaUrlService(),
    );
    const uploaded = await service.upload({ buffer: buildPng(), originalname: 'a.png' }, new UploadMediaDto(), ACTOR_ID);
    await storage.remove(repo.rows.get(uploaded.id)!.storageKey);
    await assert.rejects(service.openContent(uploaded.id), NotFoundException);

    const failingInspect = Object.assign(new ControllableInspection(), {
      identify: () => { throw new Error('unexpected parser failure'); },
    });
    const failingInspectService = new MediaService(
      repo as unknown as MediaRepository,
      storage,
      failingInspect,
      tx as unknown as TransactionManager,
      testMediaUrlService(),
    );
    await assert.rejects(
      failingInspectService.upload({ buffer: buildPng(), originalname: 'b.png' }, new UploadMediaDto(), ACTOR_ID),
      /unexpected parser failure/,
    );
  });
});
