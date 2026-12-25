import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { DataSource } from 'typeorm';
import { dataSource as appDataSource } from '../../../config/data-source';
import { ExhibitRevision } from '../../exhibits/entities/exhibit-revision.entity';
import { Exhibit } from '../../exhibits/entities/exhibit.entity';
import { Hotspot } from '../../exhibits/entities/hotspot.entity';
import { ExhibitsRepository } from '../../exhibits/repositories/exhibits.repository';
import { Post } from '../../posts/entities/post.entity';
import { AiContentChunk } from '../entities/ai-content-chunk.entity';
import { AiProvider, AiProviderKind } from '../entities/ai-provider.entity';
import { AiQuestion, AiQuestionStatus } from '../entities/ai-question.entity';
import { AiSettings } from '../entities/ai-settings.entity';
import { AiRepository } from '../repositories/ai.repository';
import { AiAdminService } from '../services/ai-admin.service';
import { AiAssistantService } from '../services/ai-assistant.service';
import { AiIndexService } from '../services/ai-index.service';
import type { AiSecretService } from '../services/ai-secret.service';
import type { EmbeddingClient } from '../services/embedding.client';
import { LlmClient } from '../services/llm.client';

/**
 * Chạy truy vấn thật trên PostgreSQL CỤC BỘ (không bao giờ trên DB dùng chung):
 *   AI_TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/aura_test \
 *     node -r reflect-metadata -r ts-node/register --test src/modules/ai-assistant/tests/ai.integration.spec.ts
 */
const TEST_DATABASE_URL = process.env.AI_TEST_DATABASE_URL;
const isLocalDatabase = !!TEST_DATABASE_URL && /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(TEST_DATABASE_URL);
const skip = isLocalDatabase ? false : 'Cần AI_TEST_DATABASE_URL trỏ tới PostgreSQL cục bộ';

/** Embedding giả, tất định: mỗi từ khóa một chiều — đủ để kiểm tra tìm kiếm ngữ nghĩa đầu-cuối. */
const KEYWORDS = ['trống', 'gốm', 'bài', 'ẩn'];
function fakeVector(text: string): number[] {
  const lower = text.toLowerCase();
  return [...KEYWORDS.map((word): number => (lower.includes(word) ? 1 : 0)), 0.01];
}

describe('Trợ lý AI (PostgreSQL)', { skip }, () => {
  let db: DataSource;
  let repo: AiRepository;
  let index: AiIndexService;
  let assistant: AiAssistantService;
  let admin: AiAdminService;
  const embedCalls: string[][] = [];
  const tag = randomUUID().slice(0, 8);
  const ids = { user: randomUUID(), room: randomUUID(), drum: randomUUID(), hidden: randomUUID(), post: randomUUID(), draft: randomUUID(), revisions: [] as string[] };

  async function exhibit(id: string, name: object, description: object, visible: boolean): Promise<void> {
    const revisionId = randomUUID();
    await db.query(`INSERT INTO exhibits (id, room_id, visibility, display_order) VALUES ($1, $2, $3, 1)`, [id, ids.room, visible ? 'visible' : 'hidden']);
    await db.query(`INSERT INTO exhibit_revisions (id, exhibit_id, revision_no, state, content, created_by) VALUES ($1, $2, 1, 'approved', $3, $4)`, [
      revisionId, id, JSON.stringify({ name, description }), ids.user,
    ]);
    await db.query(`UPDATE exhibits SET published_revision_id = $1 WHERE id = $2`, [revisionId, id]);
    ids.revisions.push(revisionId);
  }

  before(async () => {
    db = new DataSource({ ...appDataSource.options, url: TEST_DATABASE_URL, ssl: undefined } as typeof appDataSource.options);
    await db.initialize();
    await db.runMigrations();
    repo = new AiRepository(
      db.getRepository(AiProvider), db.getRepository(AiSettings), db.getRepository(AiContentChunk), db.getRepository(AiQuestion), db.getRepository(Post),
      new ExhibitsRepository(db.getRepository(Exhibit), db.getRepository(ExhibitRevision), db.getRepository(Hotspot)),
      db,
    );
    const embeddings = {
      model: 'fake-embed',
      configured: true,
      embed: (texts: string[]) => { embedCalls.push(texts); return Promise.resolve(texts.map(fakeVector)); },
      embedOne: (text: string) => Promise.resolve(fakeVector(text)),
    } as unknown as EmbeddingClient;
    const secrets = { seal: (plain: string) => `sealed:${plain}`, open: (sealed: string) => sealed.slice(7) } as AiSecretService;
    const llm = new LlmClient();
    llm.chat = (_target, messages) => Promise.resolve({ text: `Đáp: ${messages[1].content.split('\n')[1]}`, promptTokens: 100, completionTokens: 20, latencyMs: 400 });
    index = new AiIndexService(repo, embeddings);
    assistant = new AiAssistantService(repo, index, embeddings, llm, secrets);
    admin = new AiAdminService(repo, index, llm, secrets);

    await db.query(`DELETE FROM ai_questions`);
    await db.query(`DELETE FROM ai_content_chunks`);
    await db.query(`DELETE FROM ai_providers`);
    await db.query(`UPDATE ai_settings SET enabled = false, daily_limit = 500, top_k = 5, min_score = 0.55, extra_instructions = NULL`);
    await db.query(`INSERT INTO users (id, email, password_hash, display_name) VALUES ($1, $2, 'x', 'Test')`, [ids.user, `ai-${tag}@test.local`]);
    await db.query(`INSERT INTO rooms (id, slug, name, translations) VALUES ($1, $2, 'Phòng Đồng', $3)`, [ids.room, `ai-${tag}`, JSON.stringify({ name: { en: 'Bronze' } })]);
    await exhibit(ids.drum, { vi: 'Trống đồng', en: 'Bronze drum' }, { vi: 'Trống đồng Đông Sơn.' }, true);
    await exhibit(ids.hidden, { vi: 'Hiện vật ẩn' }, { vi: 'Ẩn' }, false);
    const doc = (text: string) => JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
    await db.query(
      `INSERT INTO posts (id, slug, title, content, state, published, published_at, author_id) VALUES ($1, $2, 'Bài gốm', $3, 'published', $4, now(), $5)`,
      [ids.post, `bai-gom-${tag}`, doc('Gốm Chu Đậu'), JSON.stringify({ title: 'Bài gốm', excerpt: 'Về gốm', content: JSON.parse(doc('Gốm Chu Đậu')), coverMediaId: null, readingMinutes: 1 }), ids.user],
    );
    await db.query(`INSERT INTO posts (id, slug, title, content, state, author_id) VALUES ($1, $2, 'Nháp', $3, 'draft', $4)`, [ids.draft, `nhap-${tag}`, doc('Nháp'), ids.user]);
  });

  after(async () => {
    if (!db?.isInitialized) return;
    await db.query(`DELETE FROM ai_questions`);
    await db.query(`DELETE FROM ai_content_chunks`);
    await db.query(`DELETE FROM ai_providers`);
    await db.query(`UPDATE ai_settings SET enabled = false, daily_limit = 500, top_k = 5, min_score = 0.55, extra_instructions = NULL`);
    await db.query(`DELETE FROM posts WHERE id = ANY($1)`, [[ids.post, ids.draft]]);
    await db.query(`UPDATE exhibits SET published_revision_id = NULL WHERE id = ANY($1)`, [[ids.drum, ids.hidden]]);
    await db.query(`DELETE FROM exhibit_revisions WHERE id = ANY($1)`, [ids.revisions]);
    await db.query(`DELETE FROM exhibits WHERE id = ANY($1)`, [[ids.drum, ids.hidden]]);
    await db.query(`DELETE FROM rooms WHERE id = $1`, [ids.room]);
    await db.query(`DELETE FROM users WHERE id = $1`, [ids.user]);
    await db.destroy();
  });

  it('cài đặt một dòng (migration tạo sẵn), mặc định trợ lý TẮT', async () => {
    const settings = await repo.getSettings();
    assert.equal(settings.enabled, false);
    assert.equal(settings.dailyLimit, 500);
    assert.equal(settings.topK, 5);
  });

  it('lập chỉ mục chỉ nội dung công khai; vector real[] đọc lại đúng; lần hai không embed lại', async () => {
    const own: string[] = [ids.drum, ids.hidden, ids.post, ids.draft];
    const mine = (chunks: AiContentChunk[]) => chunks.filter((c) => own.includes(c.sourceId));
    const first = await index.rebuild();
    assert.ok(first.embedded >= 2);
    const chunks = mine(await index.chunks());
    assert.deepEqual(chunks.map((c) => c.sourceId).sort(), [ids.drum, ids.post].sort(), 'không có hiện vật ẩn / bài nháp');
    const drum = chunks.find((c) => c.sourceId === ids.drum)!;
    assert.equal(drum.url, `/collection/ai-${tag}/exhibits/${ids.drum}`);
    assert.equal(drum.embedding.length, 5);
    assert.ok(Math.abs(drum.embedding[0] - 1) < 1e-6 && Math.abs(drum.embedding[4] - 0.01) < 1e-6);

    const second = await index.rebuild();
    assert.equal(second.embedded, 0);
    assert.equal(embedCalls.length, 1);
    assert.deepEqual(embedCalls[0].filter((text) => /Trống đồng|Bài gốm/.test(text)).length, 2);
  });

  it('nội dung bị ẩn → lần lập chỉ mục sau xóa đoạn của nó', async () => {
    await db.query(`UPDATE exhibits SET visibility = 'hidden' WHERE id = $1`, [ids.drum]);
    const result = await index.rebuild();
    assert.equal(result.removed, 1);
    const remaining = (await index.chunks()).map((c) => c.sourceId);
    assert.ok(!remaining.includes(ids.drum) && remaining.includes(ids.post));
    await db.query(`UPDATE exhibits SET visibility = 'visible' WHERE id = $1`, [ids.drum]);
    assert.equal((await index.rebuild()).embedded, 1);
  });

  it('chỉ một nhà cung cấp được bật (unique index một phần); khóa không trả về API', async () => {
    const first = await admin.createProvider({ name: 'Google', kind: AiProviderKind.GOOGLE, baseUrl: 'https://g/openai', model: 'flash', apiKey: 'key-abcd' });
    const second = await admin.createProvider({ name: 'Groq', kind: AiProviderKind.GROQ, baseUrl: 'https://groq/v1', model: 'llama' });
    assert.equal(first.isActive, true);
    assert.equal(second.isActive, false);
    await admin.activateProvider(second.id);
    await admin.activateProvider(first.id);
    const list = await admin.listProviders();
    assert.deepEqual(list.filter((p) => p.isActive).map((p) => p.id), [first.id]);
    assert.ok(!JSON.stringify(list).includes('sealed:'));
    const withKey = await repo.findActiveProviderWithKey();
    assert.equal(withKey?.apiKeySealed, 'sealed:key-abcd');
    await assert.rejects(db.query(`UPDATE ai_providers SET is_active = true`), /UQ_ai_providers_active/);
  });

  it('hỏi đầu-cuối: trả lời kèm nguồn, ghi nhật ký; thống kê và trần câu hỏi/ngày đếm đúng', async () => {
    await admin.updateSettings({ enabled: true, minScore: 0.5, dailyLimit: 2 });
    const answer = await assistant.ask({ question: 'Kể về trống đồng', locale: 'vi' });
    assert.equal(answer.status, AiQuestionStatus.ANSWERED);
    assert.deepEqual(answer.sources.map((s) => s.id), [ids.drum]);
    assert.match(answer.answer!, /Trống đồng/);

    const none = await assistant.ask({ question: 'Có gì ẩn giấu không?', locale: 'en' });
    assert.equal(none.status, AiQuestionStatus.NO_CONTEXT);
    assert.equal((await assistant.ask({ question: 'Bài gốm nói gì?', locale: 'en', scope: { type: 'post', id: `bai-gom-${tag}` } })).status, AiQuestionStatus.ANSWERED);
    assert.equal((await assistant.ask({ question: 'Trống đồng nữa?', locale: 'vi' })).status, AiQuestionStatus.LIMITED, 'trần 2 câu/ngày');

    assert.equal(await repo.countLlmCallsToday(), 2);
    const stats = await admin.stats(7);
    assert.deepEqual(
      { total: stats.totals.total, answered: stats.totals.answered, noContext: stats.totals.noContext, limited: stats.totals.limited },
      { total: 4, answered: 2, noContext: 1, limited: 1 },
    );
    assert.equal(stats.totals.promptTokens, 200);
    assert.equal(stats.totals.avgLatencyMs, 400);
    assert.equal(stats.daily.length, 7);
    assert.equal(stats.daily.at(-1)!.total, 4);
    assert.equal(stats.daily.at(-1)!.tokens, 240);
    assert.deepEqual(stats.byModel.map((row) => [row.provider, row.model, row.total]), [['Google', 'flash', 2]]);
    assert.deepEqual(stats.byLocale.map((row) => row.locale).sort(), ['en', 'vi']);
    assert.deepEqual(stats.topSources.map((row) => row.id).sort(), [ids.drum, ids.post].sort());

    const page = await admin.listQuestions({ status: AiQuestionStatus.ANSWERED, q: 'TRỐNG', page: 1, pageSize: 10 });
    assert.equal(page.total, 1);
    assert.equal(page.items[0].question, 'Kể về trống đồng');

    const csv = await admin.exportQuestionsCsv({});
    assert.equal(csv.trim().split('\r\n').length, 5, 'tiêu đề + 4 câu hỏi');
    const statsCsv = await admin.exportStatsCsv(3);
    assert.equal(statsCsv.trim().split('\r\n').length, 4);
    const report = await admin.exportReport(7);
    assert.ok(!JSON.stringify(report).includes('sealed:'));
    assert.ok(report.index.summary.reduce((sum, row) => sum + row.chunks, 0) >= 2);
  });

  it('hai câu hỏi cùng lúc khi chỉ còn một lượt/ngày → khóa advisory cho đúng một câu gọi LLM', async () => {
    const before = await repo.countLlmCallsToday();
    await admin.updateSettings({ dailyLimit: before + 1 });
    const results = await Promise.all([
      assistant.ask({ question: 'Kể về trống đồng', locale: 'vi' }),
      assistant.ask({ question: 'Trống đồng Đông Sơn?', locale: 'vi' }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [AiQuestionStatus.ANSWERED, AiQuestionStatus.LIMITED]);
    assert.equal(await repo.countLlmCallsToday(), before + 1);
    const pending = await db.query(`SELECT count(*)::int AS n FROM ai_questions WHERE error LIKE 'Gián đoạn%'`);
    assert.equal(pending[0].n, 0, 'dòng giữ chỗ đã được cập nhật kết quả');
  });

  it('dọn lịch sử: chỉ xóa câu hỏi cũ hơn mốc', async () => {
    const cutoff = new Date('2020-01-02T00:00:00Z');
    const before = (await db.query(`SELECT count(*)::int AS n FROM ai_questions`))[0].n;
    for (const createdAt of ['2020-01-01T23:59:59Z', '2020-01-02T00:00:00Z']) {
      await db.query(`INSERT INTO ai_questions (question, status, locale, created_at) VALUES ('Cũ', 'answered', 'vi', $1)`, [createdAt]);
    }
    assert.equal(await repo.deleteQuestionsBefore(cutoff), 1);
    assert.equal(await repo.deleteQuestionsBefore(cutoff), 0);
    assert.equal((await db.query(`SELECT count(*)::int AS n FROM ai_questions`))[0].n, before + 1);
  });

  it('hiện vật vừa bị ẩn nhưng chưa lập chỉ mục lại → không gửi cho LLM, trả no_context', async () => {
    await admin.updateSettings({ dailyLimit: 0 });
    await index.chunks(); // chỉ mục trong RAM vẫn có đoạn của trống đồng
    await db.query(`UPDATE exhibits SET visibility = 'hidden' WHERE id = $1`, [ids.drum]);
    try {
      const result = await assistant.ask({ question: 'Kể về trống đồng', locale: 'vi' });
      assert.equal(result.status, AiQuestionStatus.NO_CONTEXT);
      assert.ok((await index.chunks()).some((c) => c.sourceId === ids.drum), 'chỉ mục vẫn cũ, chỉ lọc lúc hỏi');
    } finally {
      await db.query(`UPDATE exhibits SET visibility = 'visible' WHERE id = $1`, [ids.drum]);
    }
  });
});
