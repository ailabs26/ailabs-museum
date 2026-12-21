import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { AiContentChunk } from '../entities/ai-content-chunk.entity';
import { AiProvider, AiProviderKind } from '../entities/ai-provider.entity';
import { AiQuestion, AiQuestionStatus } from '../entities/ai-question.entity';
import { AiSettings } from '../entities/ai-settings.entity';
import type { AiRepository, ChunkInput, IndexableExhibit, IndexablePost } from '../repositories/ai.repository';
import { AiAdminService, lastDaysRange, questionsCsv, toProviderView, vnDate } from '../services/ai-admin.service';
import { AiAssistantService, keepCitedSources } from '../services/ai-assistant.service';
import { AiIndexService, exhibitDocument, postDocument } from '../services/ai-index.service';
import type { AiSecretService } from '../services/ai-secret.service';
import { sha256Hex } from '../services/ai-text';
import type { EmbeddingClient } from '../services/embedding.client';
import { LlmClient, LlmError } from '../services/llm.client';

const secrets = { seal: (plain: string) => `sealed:${plain}`, open: (sealed: string) => sealed.replace(/^sealed:/, '') } as AiSecretService;

function settings(overrides: Partial<AiSettings> = {}): AiSettings {
  return Object.assign(new AiSettings(), { id: 1, enabled: true, dailyLimit: 0, topK: 5, minScore: 0.5, extraInstructions: null }, overrides);
}

function provider(overrides: Partial<AiProvider> = {}): AiProvider {
  return Object.assign(new AiProvider(), {
    id: 'p1', name: 'Google', kind: AiProviderKind.GOOGLE, baseUrl: 'https://g/openai', model: 'gemini-flash-latest',
    apiKeySealed: 'sealed:key-1234', apiKeyLast4: '1234', temperature: 0.3, maxTokens: 800, isActive: true,
    createdAt: new Date(0), updatedAt: new Date(0),
  }, overrides);
}

function chunk(id: string, sourceType: 'exhibit' | 'post', sourceId: string, embedding: number[], chunkIndex = 0): AiContentChunk {
  return Object.assign(new AiContentChunk(), {
    id, sourceType, sourceId, chunkIndex, embedding, title: `T-${sourceId}`, url: sourceType === 'post' ? `/posts/${sourceId}-slug` : `/collection/r/exhibits/${sourceId}`,
    content: `nội dung ${sourceId} #${chunkIndex}`, contentHash: 'h',
  });
}

describe('keepCitedSources', () => {
  it('chỉ giữ nguồn được trích, đánh số lại theo thứ tự xuất hiện; số ngoài phạm vi giữ nguyên', () => {
    assert.deepEqual(keepCitedSources('B [3], A [1], lại B [3], lạ [9].', ['a', 'b', 'c']), {
      answer: 'B [1], A [2], lại B [1], lạ [9].',
      sources: ['c', 'a'],
    });
  });

  it('không trích gì → không nguồn', () => {
    assert.deepEqual(keepCitedSources('Xin lỗi, tôi không thể làm vậy.', ['a']), { answer: 'Xin lỗi, tôi không thể làm vậy.', sources: [] });
  });
});

describe('AiAssistantService.ask', () => {
  let questions: Partial<AiQuestion>[];
  let state: {
    settings: AiSettings; provider: AiProvider | null; todayCalls: number; chunks: AiContentChunk[]; embeddingConfigured: boolean;
    /** Khóa `type:id` còn công khai trong DB; null = mọi nguồn trong chỉ mục đều còn công khai. */
    publicKeys: Set<string> | null;
  };
  let llmCalls: { messages: { role: string; content: string }[]; apiKey: string | null }[];
  let llmImpl: () => Promise<{ text: string; promptTokens: number; completionTokens: number; latencyMs: number }>;
  let service: AiAssistantService;

  beforeEach(() => {
    questions = [];
    llmCalls = [];
    state = {
      settings: settings(),
      provider: provider(),
      todayCalls: 0,
      chunks: [chunk('c1', 'exhibit', 'e1', [1, 0, 0]), chunk('c2', 'exhibit', 'e1', [0.95, 0.05, 0], 1), chunk('c3', 'post', 'p1', [0, 1, 0])],
      embeddingConfigured: true,
      publicKeys: null,
    };
    llmImpl = () => Promise.resolve({ text: 'Trống đồng [1]', promptTokens: 120, completionTokens: 30, latencyMs: 900 });
    const repo = {
      getSettings: () => Promise.resolve(state.settings),
      findActiveProviderWithKey: () => Promise.resolve(state.provider),
      // Giống DB: kiểm và giữ chỗ là một bước nguyên tử (khóa advisory + đếm + ghi trong một transaction).
      reserveLlmCall: (limit: number, data: Partial<AiQuestion>) => {
        if (limit > 0 && state.todayCalls >= limit) return Promise.resolve(null);
        state.todayCalls += 1;
        questions.push(data);
        return Promise.resolve(data as AiQuestion);
      },
      finishQuestion: (row: AiQuestion, data: Partial<AiQuestion>) => Promise.resolve(Object.assign(row, data)),
      insertQuestion: (data: Partial<AiQuestion>) => { questions.push(data); return Promise.resolve(data as AiQuestion); },
      publicSourceKeys: (sources: { type: string; id: string }[]) =>
        Promise.resolve(new Set(sources.map((s) => `${s.type}:${s.id}`).filter((key) => !state.publicKeys || state.publicKeys.has(key)))),
    } as unknown as AiRepository;
    const index = { chunks: () => Promise.resolve(state.chunks) } as unknown as AiIndexService;
    const embeddings = {
      get configured() { return state.embeddingConfigured; },
      embedOne: () => Promise.resolve([1, 0, 0]),
    } as unknown as EmbeddingClient;
    const llm = new LlmClient();
    llm.chat = (target, messages) => { llmCalls.push({ messages, apiKey: target.apiKey }); return llmImpl(); };
    service = new AiAssistantService(repo, index, embeddings, llm, secrets);
  });

  it('trả lời từ ngữ cảnh: gọi LLM với khóa đã giải mã, gộp nguồn trùng, ghi token/độ trễ', async () => {
    const result = await service.ask({ question: 'Trống đồng?', locale: 'en' });
    assert.equal(result.status, AiQuestionStatus.ANSWERED);
    assert.equal(result.answer, 'Trống đồng [1]');
    assert.deepEqual(result.sources, [{ type: 'exhibit', id: 'e1', title: 'T-e1', url: '/collection/r/exhibits/e1' }]);
    assert.equal(llmCalls[0].apiKey, 'key-1234');
    assert.match(llmCalls[0].messages[0].content, /English/);
    assert.match(llmCalls[0].messages[1].content, /\[1\] T-e1\nnội dung e1 #0\n…\nnội dung e1 #1/);
    const log = questions[0];
    assert.equal(log.status, AiQuestionStatus.ANSWERED);
    assert.equal(log.promptTokens, 120);
    assert.equal(log.completionTokens, 30);
    assert.equal(log.latencyMs, 900);
    assert.equal(log.providerName, 'Google');
    assert.equal(log.locale, 'en');
    assert.equal(log.sources![0].score, 1);
  });

  it('tắt / chưa có nhà cung cấp / chưa có khóa embedding → disabled, không gọi LLM', async () => {
    state.settings = settings({ enabled: false });
    assert.equal((await service.ask({ question: 'a b' })).status, AiQuestionStatus.DISABLED);
    state.settings = settings();
    state.provider = null;
    assert.equal((await service.ask({ question: 'a b' })).status, AiQuestionStatus.DISABLED);
    state.provider = provider();
    state.embeddingConfigured = false;
    assert.equal((await service.ask({ question: 'a b' })).status, AiQuestionStatus.DISABLED);
    assert.equal(llmCalls.length, 0);
    assert.deepEqual(questions.map((q) => q.status), ['disabled', 'disabled', 'disabled']);
  });

  it('vượt trần câu hỏi/ngày → limited; trần 0 = không giới hạn', async () => {
    state.settings = settings({ dailyLimit: 10 });
    state.todayCalls = 10;
    assert.equal((await service.ask({ question: 'a b' })).status, AiQuestionStatus.LIMITED);
    state.settings = settings({ dailyLimit: 0 });
    state.todayCalls = 10_000;
    assert.equal((await service.ask({ question: 'a b' })).status, AiQuestionStatus.ANSWERED);
  });

  it('hai câu hỏi cùng lúc khi chỉ còn một lượt → chỉ một lần gọi LLM, câu còn lại limited', async () => {
    state.settings = settings({ dailyLimit: 1 });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    // LLM trả lời chậm: câu đầu chưa xong thì câu sau đã tới bước kiểm hạn mức.
    llmImpl = async () => { await gate; return { text: 'Trống đồng [1]', promptTokens: 1, completionTokens: 1, latencyMs: 1 }; };
    const both = Promise.all([service.ask({ question: 'Trống đồng?' }), service.ask({ question: 'Trống đồng nữa?' })]);
    await new Promise((resolve) => setImmediate(resolve));
    release();
    const statuses = (await both).map((r) => r.status).sort();
    assert.deepEqual(statuses, [AiQuestionStatus.ANSWERED, AiQuestionStatus.LIMITED]);
    assert.equal(llmCalls.length, 1);
    assert.deepEqual(questions.map((q) => q.status).sort(), [AiQuestionStatus.ANSWERED, AiQuestionStatus.LIMITED]);
  });

  it('nhà cung cấp lỗi sau khi giữ chỗ → dòng giữ chỗ chuyển thành error, vẫn tính một lượt', async () => {
    state.settings = settings({ dailyLimit: 5 });
    llmImpl = () => Promise.reject(new LlmError('hết giờ'));
    await service.ask({ question: 'Trống đồng?' });
    assert.equal(questions.length, 1);
    assert.equal(questions[0].status, AiQuestionStatus.ERROR);
    assert.equal(questions[0].error, 'hết giờ');
    assert.equal(state.todayCalls, 1);
  });

  it('không có đoạn đủ liên quan / chỉ mục rỗng → no_context, không gọi LLM', async () => {
    state.settings = settings({ minScore: 0.99 });
    state.chunks = [chunk('c3', 'post', 'p1', [0.5, 0.5, 0])];
    const result = await service.ask({ question: 'thời tiết?' });
    assert.equal(result.status, AiQuestionStatus.NO_CONTEXT);
    assert.ok(questions[0].topScore! > 0.7 && questions[0].topScore! < 0.99);
    state.chunks = [];
    assert.equal((await service.ask({ question: 'x y' })).status, AiQuestionStatus.NO_CONTEXT);
    assert.equal(llmCalls.length, 0);
  });

  it('chỉ mục còn đoạn của nguồn đã gỡ công khai (lần lập chỉ mục kế tiếp lỗi) → no_context, không gọi LLM', async () => {
    // Chỉ mục trong RAM vẫn có e1 vì lần lập chỉ mục sau khi gỡ bị lỗi; DB không còn nguồn công khai nào.
    const index = new AiIndexService({
      listChunks: () => Promise.resolve(state.chunks),
      listIndexableExhibits: () => Promise.reject(new Error('DB tạm lỗi')),
      listIndexablePosts: () => Promise.resolve([]),
    } as unknown as AiRepository, { model: 'm', configured: true } as unknown as EmbeddingClient);
    await index.chunks();
    await assert.rejects(index.rebuild(), /DB tạm lỗi/);
    (service as unknown as { index: AiIndexService }).index = index;
    state.publicKeys = new Set();

    const result = await service.ask({ question: 'Trống đồng?' });
    assert.deepEqual(result, { status: AiQuestionStatus.NO_CONTEXT, answer: null, sources: [] });
    assert.equal(llmCalls.length, 0);
    assert.equal(questions[0].status, AiQuestionStatus.NO_CONTEXT);
  });

  it('chỉ một phần nguồn đã gỡ → ngữ cảnh và nguồn trích chỉ gồm nguồn còn công khai', async () => {
    state.chunks = [chunk('c1', 'exhibit', 'e1', [1, 0, 0]), chunk('c3', 'post', 'p1', [0.98, 0.2, 0])];
    state.publicKeys = new Set(['post:p1']);
    const result = await service.ask({ question: 'Trống đồng?' });
    assert.equal(result.status, AiQuestionStatus.ANSWERED);
    assert.deepEqual(result.sources.map((s) => s.id), ['p1']);
    assert.doesNotMatch(llmCalls[0].messages[1].content, /nội dung e1/);
  });

  it('phạm vi trang đang xem được ưu tiên xếp hạng (bài viết theo slug)', async () => {
    state.chunks = [chunk('c1', 'exhibit', 'e1', [1, 0, 0]), chunk('c3', 'post', 'p1', [0.95, 0.31, 0])];
    state.settings = settings({ topK: 1, minScore: 0.5 });
    const result = await service.ask({ question: 'bài này nói gì?', scope: { type: 'post', id: 'p1-slug' } });
    assert.equal(result.sources[0].id, 'p1');
    assert.equal(questions[0].scopeType, 'post');
    assert.equal(questions[0].scopeId, 'p1-slug');
  });

  it('nhà cung cấp lỗi → error (ghi lỗi đã rút gọn), khách không thấy chi tiết', async () => {
    llmImpl = () => Promise.reject(new LlmError('Nhà cung cấp trả lỗi 429: quota'));
    const result = await service.ask({ question: 'Trống đồng?' });
    assert.deepEqual(result, { status: AiQuestionStatus.ERROR, answer: null, sources: [] });
    assert.equal(questions[0].error, 'Nhà cung cấp trả lỗi 429: quota');
    assert.equal(questions[0].model, 'gemini-flash-latest');
  });

  it('khóa không giải mã được → error, không gọi LLM', async () => {
    state.provider = provider({ apiKeySealed: 'hỏng' });
    const broken = { seal: secrets.seal, open: () => { throw new Error('bad'); } } as unknown as AiSecretService;
    service = new AiAssistantService(
      (service as unknown as { repo: AiRepository }).repo,
      (service as unknown as { index: AiIndexService }).index,
      (service as unknown as { embeddings: EmbeddingClient }).embeddings,
      (service as unknown as { llm: LlmClient }).llm,
      broken,
    );
    const result = await service.ask({ question: 'Trống đồng?' });
    assert.equal(result.status, AiQuestionStatus.ERROR);
    assert.match(questions[0].error!, /giải mã/);
    assert.equal(llmCalls.length, 0);
  });
});

describe('AiIndexService', () => {
  const exhibit: IndexableExhibit = {
    id: 'e1', roomSlug: 'phong-dong', roomName: 'Phòng Đồng', roomNameEn: 'Bronze Hall',
    content: { name: { vi: 'Trống đồng', en: 'Bronze drum' }, description: { vi: 'Mô tả VI', en: 'Mô tả VI' }, transcript: ' Lời kể ' },
  };
  const post: IndexablePost = {
    id: 'p1', slug: 'bai-1',
    published: { title: 'Bài 1', excerpt: 'Trích', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Thân bài' }] }] }, coverMediaId: null, readingMinutes: 1 },
  };

  it('dựng tài liệu hiện vật/bài viết: tên song ngữ, phòng, mô tả không lặp, thuyết minh, URL trang khách', () => {
    const doc = exhibitDocument(exhibit);
    assert.equal(doc.title, 'Trống đồng');
    assert.equal(doc.url, '/collection/phong-dong/exhibits/e1');
    assert.equal(doc.text, 'Hiện vật: Trống đồng (Bronze drum)\n\nPhòng trưng bày: Phòng Đồng (Bronze Hall)\n\nMô tả VI\n\nThuyết minh: Lời kể');
    const postDoc = postDocument(post);
    assert.equal(postDoc.url, '/posts/bai-1');
    assert.equal(postDoc.text, 'Bài viết: Bài 1\n\nTrích\n\nThân bài');
  });

  it('chỉ embed đoạn đổi hash, cập nhật tiêu đề/URL cho đoạn không đổi, xóa đoạn thừa, làm mới cache', async () => {
    const unchangedHash = sha256Hex(`gemini-embedding-001\n${exhibitDocument(exhibit).text}`);
    const upserted: ChunkInput[] = [];
    const metaUpdates: string[] = [];
    let pruneKeep: Map<string, number> | null = null;
    let listCalls = 0;
    const repo = {
      listIndexableExhibits: () => Promise.resolve([exhibit]),
      listIndexablePosts: () => Promise.resolve([post]),
      chunkHashes: () => Promise.resolve(new Map([['exhibit:e1:0', unchangedHash]])),
      updateChunkMeta: (type: string, id: string) => { metaUpdates.push(`${type}:${id}`); return Promise.resolve(); },
      upsertChunks: (rows: ChunkInput[]) => { upserted.push(...rows); return Promise.resolve(); },
      pruneChunks: (keep: Map<string, number>) => { pruneKeep = keep; return Promise.resolve(2); },
      listChunks: () => { listCalls += 1; return Promise.resolve([]); },
    } as unknown as AiRepository;
    const embedded: string[][] = [];
    const embeddings = {
      model: 'gemini-embedding-001',
      configured: true,
      embed: (texts: string[]) => { embedded.push(texts); return Promise.resolve(texts.map(() => [0.1, 0.2])); },
    } as unknown as EmbeddingClient;
    const service = new AiIndexService(repo, embeddings);
    await service.chunks();
    const result = await service.rebuild();
    assert.deepEqual({ ...result, durationMs: 0 }, { sources: 2, chunks: 2, embedded: 1, removed: 2, durationMs: 0 });
    assert.deepEqual(embedded, [['Bài viết: Bài 1\n\nTrích\n\nThân bài']]);
    assert.equal(upserted[0].sourceType, 'post');
    assert.deepEqual(upserted[0].embedding, [0.1, 0.2]);
    assert.deepEqual(metaUpdates, ['exhibit:e1']);
    assert.deepEqual([...pruneKeep!.entries()], [['exhibit:e1', 1], ['post:p1', 1]]);
    await service.chunks();
    assert.equal(listCalls, 2, 'cache được làm mới sau khi lập chỉ mục');
    assert.equal(service.status.lastResult?.embedded, 1);
  });

  it('đang lập chỉ mục → lần gọi thứ hai báo 409; lỗi embed được ghi lại', async () => {
    let release!: () => void;
    const repo = {
      listIndexableExhibits: () => new Promise((resolve) => { release = () => resolve([]); }),
      listIndexablePosts: () => Promise.resolve([post]),
      chunkHashes: () => Promise.resolve(new Map()),
    } as unknown as AiRepository;
    const embeddings = { model: 'm', configured: true, embed: () => Promise.reject(new Error('quota')) } as unknown as EmbeddingClient;
    const service = new AiIndexService(repo, embeddings);
    const first = service.rebuild();
    assert.throws(() => service.rebuild(), ConflictException);
    release();
    await assert.rejects(first, /quota/);
    assert.equal(service.isRunning, false);
    assert.equal(service.status.lastError, 'quota');
  });
});

describe('AiAdminService', () => {
  function adminWith(repoOverrides: Record<string, unknown>) {
    const repo = {
      createProvider: (data: Partial<AiProvider>) => Object.assign(new AiProvider(), data),
      saveProvider: (p: AiProvider) => Promise.resolve(Object.assign(p, { id: p.id ?? 'new', createdAt: new Date(0), updatedAt: new Date(0) })),
      ...repoOverrides,
    } as unknown as AiRepository;
    return new AiAdminService(repo, {} as AiIndexService, new LlmClient(), secrets);
  }

  it('thêm nhà cung cấp: mã hóa khóa, chỉ lộ 4 ký tự cuối, chuẩn hóa base URL; nhà cung cấp đầu tiên tự bật', async () => {
    let activated: string | null = null;
    const admin = adminWith({
      listProviders: () => Promise.resolve([provider()]),
      activateProvider: (id: string) => { activated = id; return Promise.resolve(); },
    });
    // Khóa giả ghép từ nhiều phần để công cụ quét bí mật không nhận nhầm là khóa thật.
    const fakeKey = ['fake', 'key', '9876'].join('-');
    const view = await admin.createProvider({ name: 'OR', kind: AiProviderKind.OPENROUTER, baseUrl: 'https://openrouter.ai/api/v1/', model: 'x', apiKey: fakeKey });
    assert.equal(view.baseUrl, 'https://openrouter.ai/api/v1');
    assert.equal(view.apiKeyLast4, '9876');
    assert.equal(view.hasApiKey, true);
    assert.equal(view.isActive, true);
    assert.equal(activated, 'new');
    assert.ok(!JSON.stringify(view).includes(fakeKey));
    assert.ok(!('apiKeySealed' in view));
  });

  it('sửa: vắng apiKey giữ khóa cũ, chuỗi rỗng xóa khóa', async () => {
    const stored = provider();
    const admin = adminWith({ findProviderWithKey: () => Promise.resolve(stored) });
    await admin.updateProvider('p1', { model: 'new-model' });
    assert.equal(stored.apiKeySealed, 'sealed:key-1234');
    await admin.updateProvider('p1', { apiKey: '' });
    assert.equal(stored.apiKeySealed, null);
    assert.equal(toProviderView(stored).hasApiKey, false);
  });

  it('đổi base URL sang origin khác mà để trống khóa → 400, không giữ khóa cũ cho máy chủ mới', async () => {
    const stored = provider({ baseUrl: 'https://g/openai' });
    let saved = 0;
    const admin = adminWith({
      findProviderWithKey: () => Promise.resolve(stored),
      saveProvider: (p: AiProvider) => { saved += 1; return Promise.resolve(p); },
    });
    await assert.rejects(admin.updateProvider('p1', { baseUrl: 'https://attacker.example/v1' }), BadRequestException);
    assert.equal(saved, 0);
    assert.equal(stored.baseUrl, 'https://g/openai');
    assert.equal(stored.apiKeySealed, 'sealed:key-1234');

    // Cùng origin (chỉ đổi đường dẫn) → giữ khóa.
    await admin.updateProvider('p1', { baseUrl: 'https://g/v1beta/openai' });
    assert.equal(stored.apiKeySealed, 'sealed:key-1234');
    // Origin mới kèm khóa mới → lưu khóa mới.
    await admin.updateProvider('p1', { baseUrl: 'https://groq/v1', apiKey: 'key-5678' });
    assert.equal(stored.apiKeySealed, 'sealed:key-5678');
    // Origin mới và xóa khóa → không còn khóa.
    await admin.updateProvider('p1', { baseUrl: 'https://other/v1', apiKey: '' });
    assert.equal(stored.apiKeySealed, null);
    // Không có khóa thì đổi origin thoải mái.
    await admin.updateProvider('p1', { baseUrl: 'http://localhost:11434/v1' });
    assert.equal(stored.baseUrl, 'http://localhost:11434/v1');
  });

  it('thử kết nối: lỗi nhà cung cấp trả về ok=false kèm thông điệp, không ném', async () => {
    const admin = adminWith({ findProviderWithKey: () => Promise.resolve(provider()) });
    (admin as unknown as { llm: LlmClient }).llm.chat = () => Promise.reject(new LlmError('Nhà cung cấp trả lỗi 401: sai khóa'));
    assert.deepEqual(await admin.testProvider('p1'), { ok: false, latencyMs: 0, reply: null, error: 'Nhà cung cấp trả lỗi 401: sai khóa' });
  });

  it('lastDaysRange: N ngày theo giờ Việt Nam, tính cả hôm nay', () => {
    const now = new Date('2026-12-21T18:30:00Z'); // 01:30 ngày 22/12 giờ VN
    const range = lastDaysRange(3, now);
    assert.deepEqual(range.days, ['2026-12-20', '2026-12-21', '2026-12-22']);
    assert.equal(range.from.toISOString(), '2026-12-19T17:00:00.000Z');
    assert.equal(range.to.toISOString(), '2026-12-22T17:00:00.000Z');
    assert.equal(vnDate(now), '2026-12-22');
  });

  it('CSV câu hỏi: BOM, chặn công thức, gộp nguồn, số giữ nguyên', () => {
    const csv = questionsCsv([
      Object.assign(new AiQuestion(), {
        createdAt: new Date('2026-12-21T01:00:00Z'), status: AiQuestionStatus.ANSWERED, locale: 'vi', question: '=HYPERLINK("x")',
        answer: 'Có "trống"', sources: [{ type: 'exhibit', id: 'e1', title: 'Trống', url: '/a', score: 0.9 }, { type: 'post', id: 'p', title: 'Bài', url: '/b', score: 0.8 }],
        providerName: 'G', model: 'm', promptTokens: 10, completionTokens: -1, latencyMs: 5, topScore: 0.91234, scopeType: null, scopeId: null, error: null,
      }),
    ]);
    assert.ok(csv.startsWith('\uFEFF"created_at"'));
    const row = csv.split('\r\n')[1];
    assert.match(row, /"'=HYPERLINK\(""x""\)"/);
    assert.match(row, /"Có ""trống"""/);
    assert.match(row, /"Trống \(\/a\) \| Bài \(\/b\)"/);
    assert.match(row, /"10","-1","5","0.912"/);
  });
});
