import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { AuditRepository } from '../../audit/repositories/audit.repository';
import { AuditService } from '../../audit/services/audit.service';
import { UploadJobStatus } from '../entities/media-upload-job.entity';
import { MediaUploadJobRepository } from '../repositories/media-upload-job.repository';
import { MediaRepository } from '../repositories/media.repository';
import { MediaInspectionService } from '../services/media-inspection.service';
import { MediaUploadJobService } from '../services/media-upload-job.service';
import { MediaService } from '../services/media.service';
import {
  FailingStorage,
  FakeAuditRepository,
  FakeMediaRepository,
  FakeTransactionManager,
  FakeUploadJobRepository,
  testMediaUrlService,
  testUploadJobConfig,
} from './media-test-doubles';
import { buildGlb } from './media-test-files';

const ACTOR_A = 'b0000000-0000-4000-8000-000000000001';
const ACTOR_B = 'b0000000-0000-4000-8000-000000000002';

describe('MediaUploadJobService — kiểm tra Idempotency-Key, phân quyền sở hữu và chịu lỗi bootstrap', () => {
  let workDir: string;
  let storage: FailingStorage;
  let mediaRepo: FakeMediaRepository;
  let jobRepo: FakeUploadJobRepository;
  let service: MediaUploadJobService;

  before(async () => {
    workDir = await mkdtemp(join(tmpdir(), 'upload-jobs-rules-'));
  });

  after(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    storage = new FailingStorage({ publicRoot: join(workDir, 'public'), quarantineRoot: join(workDir, 'quarantine') });
    mediaRepo = new FakeMediaRepository();
    jobRepo = new FakeUploadJobRepository();
    const mediaService = new MediaService(
      mediaRepo as unknown as MediaRepository,
      storage,
      new MediaInspectionService(),
      new FakeTransactionManager() as unknown as TransactionManager,
      testMediaUrlService(),
    );
    service = new MediaUploadJobService(
      jobRepo as unknown as MediaUploadJobRepository,
      mediaService,
      new AuditService(new FakeAuditRepository() as unknown as AuditRepository),
      testUploadJobConfig(),
    );
  });

  const glb = () => ({ buffer: buildGlb(), originalname: 'artifact.glb' });

  it('enqueue: thiếu hoặc sai định dạng Idempotency-Key, hoặc thiếu file buffer → 400 đúng mã lỗi, không tạo job', async () => {
    for (const badKey of [undefined, '']) {
      await assert.rejects(service.enqueue(glb(), {}, ACTOR_A, badKey), (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        const body = err.getResponse() as { errors: Array<{ code: string; field: string }> };
        assert.equal(body.errors[0].code, 'idempotency_key_required');
        assert.equal(body.errors[0].field, 'Idempotency-Key');
        return true;
      });
    }

    for (const invalidKey of ['has space', 'bad/slash', 'a'.repeat(129)]) {
      await assert.rejects(service.enqueue(glb(), {}, ACTOR_A, invalidKey), (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        const body = err.getResponse() as { errors: Array<{ code: string }> };
        assert.equal(body.errors[0].code, 'idempotency_key_invalid');
        return true;
      });
    }

    await assert.rejects(service.enqueue(undefined, {}, ACTOR_A, 'valid_key-1'), (err: unknown) => {
      assert.ok(err instanceof BadRequestException);
      const body = err.getResponse() as { errors: Array<{ code: string }> };
      assert.equal(body.errors[0].code, 'media_file_required');
      return true;
    });
    assert.equal(jobRepo.rows.size, 0);
  });

  it('getForActor: chỉ chủ sở hữu job mới xem được; người khác hoặc ID không tồn tại → 404', async () => {
    const seeded = jobRepo.seed({ createdById: ACTOR_A, status: UploadJobStatus.QUEUED });

    const own = await service.getForActor(seeded.id, ACTOR_A);
    assert.equal(own.id, seeded.id);
    assert.equal(own.status, UploadJobStatus.QUEUED);

    await assert.rejects(service.getForActor(seeded.id, ACTOR_B), NotFoundException);
    await assert.rejects(service.getForActor(randomUUID(), ACTOR_A), NotFoundException);
  });

  it('enqueue: cùng Idempotency-Key nhưng đổi license/source → 409 idempotency_key_reused', async () => {
    const key = 'same-key-metadata';
    await service.enqueue(glb(), { license: 'CC BY 4.0', source: 'A' }, ACTOR_A, key);
    await assert.rejects(
      service.enqueue(glb(), { license: 'CC0', source: 'A' }, ACTOR_A, key),
      (err: unknown) => {
        assert.ok(err instanceof ConflictException);
        const body = err.getResponse() as { errors: Array<{ code: string }> };
        assert.equal(body.errors[0].code, 'idempotency_key_reused');
        return true;
      },
    );
    await service.whenIdle();
  });

  it('onApplicationBootstrap: lỗi failInterrupted không làm sập khởi động và vẫn chạy dọn job cũ; lỗi dọn job cũng không làm sập', async () => {
    let purgeCalled = false;
    const resilientRepo = {
      completeLinked: async () => 0,
      failInterrupted: async () => { throw new Error('db lock timeout'); },
      deleteFinishedBefore: async () => {
        purgeCalled = true;
        throw new Error('purge failed');
      },
    } as unknown as MediaUploadJobRepository;

    const svc = new MediaUploadJobService(
      resilientRepo,
      {} as MediaService,
      new AuditService(new FakeAuditRepository() as unknown as AuditRepository),
      testUploadJobConfig(),
    );
    await assert.doesNotReject(svc.onApplicationBootstrap());
    assert.equal(purgeCalled, true);
  });

  it('worker: HttpException không có mã errors[0].code rơi về internal_error và không lộ thông điệp nội bộ', async () => {
    const fakeMedia = {
      upload: async () => {
        throw new HttpException('secret internal detail', 503);
      },
    } as unknown as MediaService;
    const svc = new MediaUploadJobService(
      jobRepo as unknown as MediaUploadJobRepository,
      fakeMedia,
      new AuditService(new FakeAuditRepository() as unknown as AuditRepository),
      testUploadJobConfig(),
    );
    const { job } = await svc.enqueue(glb(), {}, ACTOR_A, randomUUID());
    await svc.whenIdle();

    const row = jobRepo.rows.get(job.id)!;
    assert.equal(row.status, UploadJobStatus.FAILED);
    assert.equal(row.errorCode, 'internal_error');
    assert.doesNotMatch(row.errorMessage ?? '', /secret internal detail/);
  });
});
