import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AiContentChunk } from '../entities/ai-content-chunk.entity';
import { AiProvider, AiProviderKind } from '../entities/ai-provider.entity';
import { AiQuestion, AiQuestionStatus } from '../entities/ai-question.entity';
import { AiSettings } from '../entities/ai-settings.entity';
import type { AiRepository } from '../repositories/ai.repository';
import { AiAssistantService } from '../services/ai-assistant.service';
import type { AiIndexService } from '../services/ai-index.service';
import type { AiSecretService } from '../services/ai-secret.service';
import type { EmbeddingClient } from '../services/embedding.client';
import { LlmClient } from '../services/llm.client';

const SECRETS = {
  seal: (p: string) => `sealed:${p}`,
  open: (s: string) => s.replace(/^sealed:/, ''),
} as AiSecretService;

function makeSettings(overrides: Partial<AiSettings> = {}): AiSettings {
  return Object.assign(new AiSettings(), {
    id: 1,
    enabled: true,
    dailyLimit: 100,
    topK: 5,
    minScore: 0.5,
    extraInstructions: null,
    ...overrides,
  });
}

function makeProvider(overrides: Partial<AiProvider> = {}): AiProvider {
  return Object.assign(new AiProvider(), {
    id: 'p1',
    name: 'LocalOllama',
    kind: AiProviderKind.OPENROUTER,
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3',
    apiKeySealed: null,
    apiKeyLast4: null,
    temperature: 0.2,
    maxTokens: 500,
    isActive: true,
    ...overrides,
  });
}

function makeChunk(id: string, sourceType: 'exhibit' | 'post', sourceId: string, embedding: number[], chunkIndex = 0): AiContentChunk {
  return Object.assign(new AiContentChunk(), {
    id,
    sourceType,
    sourceId,
    chunkIndex,
    embedding,
    title: `T-${sourceId}`,
    url: sourceType === 'exhibit' ? `/collection/r/exhibits/${sourceId}` : `/posts/${sourceId}`,
    content: `đoạn ${sourceId}#${chunkIndex}`,
    contentHash: 'h',
  });
}

describe('AiAssistantService — publicStatus, lọc tương đối, phạm vi hiện vật và lỗi hạ tầng', () => {
  it('publicStatus chỉ trả enabled=true khi đồng thời bật cài đặt, có embedding và có nhà cung cấp active', async () => {
    let enabled = false;
    let embeddingConfigured = true;
    let activeProvider: AiProvider | null = makeProvider();
    let providerLookups = 0;

    const repo = {
      getSettings: async () => makeSettings({ enabled }),
      findActiveProviderWithKey: async () => {
        providerLookups += 1;
        return activeProvider;
      },
    } as unknown as AiRepository;
    const embeddings = { get configured() { return embeddingConfigured; } } as unknown as EmbeddingClient;
    const svc = new AiAssistantService(repo, {} as AiIndexService, embeddings, new LlmClient(), SECRETS);

    assert.deepEqual(await svc.publicStatus(), { enabled: false });
    assert.equal(providerLookups, 0, 'tắt cài đặt thì không cần truy vấn nhà cung cấp');

    enabled = true;
    embeddingConfigured = false;
    assert.deepEqual(await svc.publicStatus(), { enabled: false });
    assert.equal(providerLookups, 0, 'thiếu khóa embedding thì không cần truy vấn nhà cung cấp');

    embeddingConfigured = true;
    activeProvider = null;
    assert.deepEqual(await svc.publicStatus(), { enabled: false });
    assert.equal(providerLookups, 1);

    activeProvider = makeProvider();
    assert.deepEqual(await svc.publicStatus(), { enabled: true });
  });

  it('ask: ưu tiên hiện vật đang xem (scope exhibit), cắt đoạn yếu quá RELATIVE_CUTOFF, sắp thứ tự chunkIndex tăng dần và chạy không cần API key', async () => {
    const llmRequests: Array<{ apiKey: string | null; prompt: string }> = [];
    const logs: Partial<AiQuestion>[] = [];
    let openCalled = false;
    const chunks = [
      // e1#2 điểm cao hơn e1#0 nhưng phải ghép đúng thứ tự #0 rồi #2 trong prompt.
      makeChunk('c1', 'exhibit', 'e1', [0.95, 0.31, 0], 2),
      makeChunk('c2', 'exhibit', 'e1', [0.92, 0.39, 0], 0),
      // e2 điểm cao hơn e1 một chút khi chưa cộng SCOPE_BOOST (+0.08), nhưng có scope=e1 nên e1 đứng đầu.
      makeChunk('c3', 'exhibit', 'e2', [0.99, 0.14, 0], 0),
      // e3 yếu hơn best - 0.12 nên bị loại bởi RELATIVE_CUTOFF dù đạt minScore=0.5.
      makeChunk('c4', 'exhibit', 'e3', [0.6, 0.8, 0], 0),
    ];
    const repo = {
      getSettings: async () => makeSettings({ topK: 4, minScore: 0.5 }),
      findActiveProviderWithKey: async () => makeProvider({ apiKeySealed: null }),
      publicSourceKeys: async () => new Set(['exhibit:e1', 'exhibit:e2', 'exhibit:e3']),
      reserveLlmCall: async (_limit: number, data: Partial<AiQuestion>) => {
        logs.push(data);
        return data as AiQuestion;
      },
      finishQuestion: async (row: AiQuestion, patch: Partial<AiQuestion>) => Object.assign(row, patch),
    } as unknown as AiRepository;
    const llm = new LlmClient();
    llm.chat = async (target, messages) => {
      llmRequests.push({ apiKey: target.apiKey, prompt: messages[1].content });
      return { text: 'Theo [1] và [2]', promptTokens: 10, completionTokens: 5, latencyMs: 20 };
    };
    const svc = new AiAssistantService(
      repo,
      { chunks: async () => chunks } as unknown as AiIndexService,
      { configured: true, embedOne: async () => [1, 0, 0] } as unknown as EmbeddingClient,
      llm,
      { open: () => { openCalled = true; return 'x'; } } as unknown as AiSecretService,
    );

    const res = await svc.ask({ question: 'Hiện vật này?', scope: { type: 'exhibit', id: 'e1' } });
    assert.equal(res.status, AiQuestionStatus.ANSWERED);
    assert.equal(openCalled, false, 'nhà cung cấp không khóa không được gọi secrets.open');
    assert.equal(llmRequests[0].apiKey, null);
    assert.deepEqual(res.sources.map((s) => s.id), ['e1', 'e2']);
    assert.match(llmRequests[0].prompt, /đoạn e1#0\n…\nđoạn e1#2/);
    assert.doesNotMatch(llmRequests[0].prompt, /đoạn e3#0/);
    assert.equal(logs[0].scopeType, 'exhibit');
    assert.equal(logs[0].scopeId, 'e1');
  });

  it('ask: lỗi embedOne hoặc lỗi publicSourceKeys → ghi ERROR (cắt lỗi 300 ký tự), không giữ chỗ hạn mức và không gọi LLM', async () => {
    const inserted: Partial<AiQuestion>[] = [];
    let reserved = 0;
    let llmCalls = 0;
    let embedFails = true;
    const longMsg = 'E'.repeat(400);

    const repo = {
      getSettings: async () => makeSettings(),
      findActiveProviderWithKey: async () => makeProvider(),
      publicSourceKeys: async () => { throw new Error(longMsg); },
      reserveLlmCall: async () => { reserved += 1; return null; },
      insertQuestion: async (data: Partial<AiQuestion>) => {
        inserted.push(data);
        return data as AiQuestion;
      },
    } as unknown as AiRepository;
    const llm = new LlmClient();
    llm.chat = async () => { llmCalls += 1; return { text: 'x', promptTokens: 0, completionTokens: 0, latencyMs: 0 }; };
    const embeddings = {
      configured: true,
      embedOne: async () => {
        if (embedFails) throw new Error(longMsg);
        return [1, 0, 0];
      },
    } as unknown as EmbeddingClient;
    const svc = new AiAssistantService(
      repo,
      { chunks: async () => [makeChunk('c1', 'exhibit', 'e1', [1, 0, 0])] } as unknown as AiIndexService,
      embeddings,
      llm,
      SECRETS,
    );

    const r1 = await svc.ask({ question: 'A?' });
    assert.equal(r1.status, AiQuestionStatus.ERROR);
    assert.equal(inserted[0].topScore, null);
    assert.equal(inserted[0].error!.length, 300);
    assert.match(inserted[0].error!, /^Tìm nội dung lỗi:/);

    embedFails = false;
    const r2 = await svc.ask({ question: 'B?' });
    assert.equal(r2.status, AiQuestionStatus.ERROR);
    assert.equal(inserted[1].topScore, 1);
    assert.equal(inserted[1].error!.length, 300);
    assert.match(inserted[1].error!, /^Kiểm tra nguồn công khai lỗi:/);

    assert.equal(reserved, 0);
    assert.equal(llmCalls, 0);
  });
});
