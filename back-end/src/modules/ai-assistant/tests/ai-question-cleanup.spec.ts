import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { AiRepository } from '../repositories/ai.repository';
import { AiQuestionCleanupService } from '../services/ai-question-cleanup.service';

const config = { getOrThrow: () => 90 } as unknown as ConfigService;

describe('AiQuestionCleanupService', () => {
  it('mốc xóa = hiện tại trừ số ngày cấu hình', async () => {
    const cutoffs: Date[] = [];
    const repo = { deleteQuestionsBefore: async (cutoff: Date) => { cutoffs.push(cutoff); return 4; } } as unknown as AiRepository;
    const deleted = await new AiQuestionCleanupService(repo, config).purgeExpired(new Date('2026-12-24T03:45:00Z'));
    assert.equal(deleted, 4);
    assert.deepEqual(cutoffs, [new Date('2026-09-25T03:45:00Z')]);
  });

  it('DB lỗi → cron chỉ ghi log, không ném ra ngoài', async (t) => {
    const logged = t.mock.method(Logger.prototype, 'error', () => undefined);
    const repo = { deleteQuestionsBefore: () => Promise.reject(new Error('mất kết nối')) } as unknown as AiRepository;
    await new AiQuestionCleanupService(repo, config).handleCron();
    assert.equal(logged.mock.callCount(), 1);
  });
});
