import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { AiProvider, AiProviderKind } from '../entities/ai-provider.entity';
import { AiQuestion, AiQuestionStatus } from '../entities/ai-question.entity';
import type { AiSettings } from '../entities/ai-settings.entity';
import type { AiRepository, QuestionFilter } from '../repositories/ai.repository';
import { AiAdminService, EXPORT_LIMIT, questionsCsv } from '../services/ai-admin.service';
import type { AiIndexService } from '../services/ai-index.service';
import { AiSecretService } from '../services/ai-secret.service';
import { LlmClient } from '../services/llm.client';

const SECRETS = new AiSecretService(new ConfigService({ ai: { secretKey: 'admin-rules-test-key' } }));

function makeProvider(overrides: Partial<AiProvider> = {}): AiProvider {
  return Object.assign(new AiProvider(), {
    id: 'p1',
    name: 'OpenRouter',
    kind: AiProviderKind.OPENROUTER,
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'model-a',
    apiKeySealed: SECRETS.seal('secret-token-9999'),
    apiKeyLast4: '9999',
    temperature: 0.3,
    maxTokens: 800,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  });
}

describe('AiAdminService — quy tắc ẩn khóa, xuất dữ liệu và cập nhật nhà cung cấp', () => {
  it('listProviders và exportReport không bao giờ lộ apiKeySealed; deleteProvider xóa đúng ID và trả { deleted: true }', async () => {
    const deletedIds: string[] = [];
    const provWithKey = makeProvider({ id: 'p1' });
    const provWithoutKey = makeProvider({ id: 'p2', apiKeySealed: null, apiKeyLast4: null, isActive: false });
    const settings = { enabled: true, dailyLimit: 50, topK: 5, minScore: 0.4, extraInstructions: null } as AiSettings;
    const repo = {
      listProviders: async () => [provWithKey, provWithoutKey],
      findProvider: async (id: string) => (id === 'p1' ? provWithKey : null),
      deleteProvider: async (id: string) => { deletedIds.push(id); },
      getSettings: async () => settings,
      indexSummary: async () => ({ sources: 10, chunks: 25, lastIndexedAt: null }),
      statsTotals: async () => ({ total: 0, answered: 0, noContext: 0, failed: 0, tokens: 0 }),
      statsDaily: async () => [],
      statsByModel: async () => [],
      statsByLocale: async () => [],
      statsTopSources: async () => [],
      countLlmCallsToday: async () => 2,
    } as unknown as AiRepository;
    const index = {
      status: { running: false, lastResult: null, lastError: null, embeddingModel: 'm', embeddingConfigured: true },
    } as unknown as AiIndexService;

    const svc = new AiAdminService(repo, index, new LlmClient(), SECRETS);

    const listed = await svc.listProviders();
    assert.deepEqual(listed.map((p) => [p.id, p.hasApiKey, p.apiKeyLast4]), [
      ['p1', true, '9999'],
      ['p2', false, null],
    ]);
    assert.ok(!JSON.stringify(listed).includes('apiKeySealed'));

    const report = await svc.exportReport(7);
    assert.equal(report.providers.length, 2);
    assert.deepEqual(report.index.summary, { sources: 10, chunks: 25, lastIndexedAt: null });
    assert.equal(report.stats.range.days, 7);
    assert.ok(!JSON.stringify(report).includes('apiKeySealed'));
    assert.ok(!JSON.stringify(report).includes('secret-token-9999'));

    assert.deepEqual(await svc.deleteProvider('p1'), { deleted: true });
    assert.deepEqual(deletedIds, ['p1']);
  });

  it('updateProvider cập nhật kind, name, maxTokens, xoay khóa (cập nhật apiKeyLast4) và chuẩn hóa baseUrl cùng origin', async () => {
    const stored = makeProvider({ baseUrl: 'https://openrouter.ai/api/v1' });
    const repo = {
      findProviderWithKey: async () => stored,
      saveProvider: async (p: AiProvider) => p,
    } as unknown as AiRepository;
    const svc = new AiAdminService(repo, {} as AiIndexService, new LlmClient(), SECRETS);

    const updated = await svc.updateProvider('p1', {
      name: 'Google Direct',
      kind: AiProviderKind.GOOGLE,
      baseUrl: 'https://openrouter.ai/api/v2///',
      maxTokens: 1200,
      apiKey: 'rotated-key-4321', // gitleaks:allow
    });

    assert.equal(updated.name, 'Google Direct');
    assert.equal(updated.kind, AiProviderKind.GOOGLE);
    assert.equal(updated.baseUrl, 'https://openrouter.ai/api/v2');
    assert.equal(updated.maxTokens, 1200);
    assert.equal(updated.apiKeyLast4, '4321');
    assert.equal(SECRETS.open(stored.apiKeySealed!), 'rotated-key-4321');
  });

  it('exportQuestionsCsv truyền bộ lọc múi giờ VN + trần EXPORT_LIMIT và questionsCsv xuất ô rỗng cho các trường số null', async () => {
    let capturedFilter: QuestionFilter | undefined;
    let capturedLimit: number | undefined;
    const row = Object.assign(new AiQuestion(), {
      createdAt: new Date('2026-12-01T00:00:00Z'),
      status: AiQuestionStatus.NO_CONTEXT,
      locale: 'vi',
      question: 'Hỏi vu vơ',
      answer: null,
      sources: [],
      providerName: null,
      model: null,
      promptTokens: null,
      completionTokens: null,
      latencyMs: null,
      topScore: null,
      scopeType: null,
      scopeId: null,
      error: null,
    });
    const repo = {
      exportQuestions: async (filter: QuestionFilter, limit: number) => {
        capturedFilter = filter;
        capturedLimit = limit;
        return [row];
      },
    } as unknown as AiRepository;
    const svc = new AiAdminService(repo, {} as AiIndexService, new LlmClient(), SECRETS);

    const csv = await svc.exportQuestionsCsv({
      status: AiQuestionStatus.NO_CONTEXT,
      q: 'vu vơ',
      from: '2026-12-01',
      to: '2026-12-02',
    } as never);

    assert.equal(capturedLimit, EXPORT_LIMIT);
    assert.equal(capturedFilter?.status, AiQuestionStatus.NO_CONTEXT);
    assert.equal(capturedFilter?.q, 'vu vơ');
    assert.equal(capturedFilter?.from?.toISOString(), '2026-11-30T17:00:00.000Z');
    assert.equal(capturedFilter?.to?.toISOString(), '2026-12-02T17:00:00.000Z');
    assert.ok(!csv.includes('"null"') && !csv.includes('NaN'));
    assert.equal(questionsCsv([]).split('\r\n').length, 2);
  });
});
