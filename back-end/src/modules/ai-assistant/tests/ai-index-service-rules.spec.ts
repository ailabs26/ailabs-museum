import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EMPTY_DOC } from '../../posts/content/post-content';
import { AiContentChunk } from '../entities/ai-content-chunk.entity';
import type { AiRepository, ChunkInput, IndexableExhibit, IndexablePost } from '../repositories/ai.repository';
import { AiIndexService, exhibitDocument, exhibitPath, postDocument, postPath } from '../services/ai-index.service';
import { sha256Hex } from '../services/ai-text';
import type { EmbeddingClient } from '../services/embedding.client';

describe('AiIndexService — TTL cache, chia lô 20 đoạn, đổi model và cron an toàn', () => {
  it('chunks(): dùng lại cache trong 10 phút và tự đọc lại DB khi vượt quá TTL', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-01T00:00:00Z') });
    let reads = 0;
    const repo = {
      listChunks: async () => {
        reads += 1;
        return [Object.assign(new AiContentChunk(), { id: `c-${reads}` })];
      },
    } as unknown as AiRepository;
    const svc = new AiIndexService(repo, { model: 'm', configured: true } as unknown as EmbeddingClient);

    const first = await svc.chunks();
    t.mock.timers.tick(9 * 60_000);
    const cached = await svc.chunks();
    assert.equal(reads, 1);
    assert.equal(cached[0].id, first[0].id);

    t.mock.timers.tick(2 * 60_000);
    const refreshed = await svc.chunks();
    assert.equal(reads, 2);
    assert.equal(refreshed[0].id, 'c-2');
  });

  it('rebuild(): chia lô 20 đoạn khi embed; nếu lô thứ 2 lỗi thì lô 1 đã lưu vẫn giữ, không gọi pruneChunks và lastError cắt 300 ký tự', async () => {
    const posts: IndexablePost[] = Array.from({ length: 25 }, (_, i) => ({
      id: `p-${i}`,
      slug: `slug-${i}`,
      published: { title: `Tiêu đề ${i}`, excerpt: `Tóm tắt ${i}`, content: EMPTY_DOC, coverMediaId: null, readingMinutes: 1 },
    }));
    const upsertedBatches: number[] = [];
    let pruned = false;
    let embedCall = 0;
    const longErr = 'X'.repeat(450);

    const repo = {
      listIndexableExhibits: async () => [],
      listIndexablePosts: async () => posts,
      chunkHashes: async () => new Map(),
      upsertChunks: async (rows: ChunkInput[]) => { upsertedBatches.push(rows.length); },
      pruneChunks: async () => { pruned = true; return 0; },
    } as unknown as AiRepository;
    const embeddings = {
      model: 'embed-v1',
      configured: true,
      embed: async (texts: string[], task: string) => {
        assert.equal(task, 'RETRIEVAL_DOCUMENT');
        embedCall += 1;
        if (embedCall === 2) throw new Error(longErr);
        return texts.map(() => [0.5]);
      },
    } as unknown as EmbeddingClient;

    const svc = new AiIndexService(repo, embeddings);
    await assert.rejects(svc.rebuild(), /X{10}/);
    assert.deepEqual(upsertedBatches, [20], 'lô đầu 20 đoạn phải được lưu ngay trước khi sang lô kế tiếp');
    assert.equal(pruned, false, 'lỗi giữa chừng không được xóa các đoạn cũ');
    assert.equal(svc.isRunning, false);
    assert.equal(svc.status.lastError?.length, 300);
  });

  it('đổi model embedding làm đổi contentHash → tự embed lại dù nội dung không đổi', async () => {
    const post: IndexablePost = {
      id: 'p1',
      slug: 'bai',
      published: { title: 'Bài', excerpt: '', content: EMPTY_DOC, coverMediaId: null, readingMinutes: 1 },
    };
    const oldModelHash = sha256Hex(`old-model\n${postDocument(post).text}`);
    let embedCount = 0;
    const repo = {
      listIndexableExhibits: async () => [],
      listIndexablePosts: async () => [post],
      chunkHashes: async () => new Map([['post:p1:0', oldModelHash]]),
      upsertChunks: async () => undefined,
      pruneChunks: async () => 0,
    } as unknown as AiRepository;
    const embeddings = {
      model: 'new-model',
      configured: true,
      embed: async (texts: string[]) => {
        embedCount += texts.length;
        return texts.map(() => [1]);
      },
    } as unknown as EmbeddingClient;

    const res = await new AiIndexService(repo, embeddings).rebuild();
    assert.equal(embedCount, 1);
    assert.equal(res.embedded, 1);
  });

  it('scheduledRebuild: bỏ qua khi chưa cấu hình hoặc đang chạy; nuốt lỗi nếu rebuild thất bại', async () => {
    let runs = 0;
    const unconfigured = new AiIndexService(
      { listIndexableExhibits: async () => { runs += 1; return []; } } as unknown as AiRepository,
      { model: 'm', configured: false } as unknown as EmbeddingClient,
    );
    await unconfigured.scheduledRebuild();
    assert.equal(runs, 0);

    let release!: () => void;
    const busyRepo = {
      listIndexableExhibits: () => new Promise<IndexableExhibit[]>((resolve) => {
        runs += 1;
        release = () => resolve([]);
      }),
      listIndexablePosts: async () => [],
      chunkHashes: async () => new Map(),
      pruneChunks: async () => 0,
    } as unknown as AiRepository;
    const busySvc = new AiIndexService(busyRepo, { model: 'm', configured: true } as unknown as EmbeddingClient);
    const active = busySvc.rebuild();
    await assert.doesNotReject(busySvc.scheduledRebuild());
    assert.equal(runs, 1, 'đang chạy rồi thì cron bỏ qua, không ném 409');
    release();
    await active;

    const failingSvc = new AiIndexService(
      {
        listIndexableExhibits: async () => { throw new Error('cron db error'); },
        listIndexablePosts: async () => [],
      } as unknown as AiRepository,
      { model: 'm', configured: true } as unknown as EmbeddingClient,
    );
    await assert.doesNotReject(failingSvc.scheduledRebuild());
    assert.equal(failingSvc.status.lastError, 'cron db error');
  });

  it('exhibitDocument và postDocument: fallback tên tiếng Anh/mặc định, mã hóa URL slug, cắt title/url 300 ký tự khi tạo chunk', async () => {
    const enOnly = exhibitDocument({
      id: 'e1',
      roomSlug: 'phòng đặc biệt',
      roomName: 'Phòng A',
      roomNameEn: null,
      content: { name: { en: 'Bronze Vessel' }, description: null, transcript: '   ' },
    });
    assert.equal(enOnly.title, 'Bronze Vessel');
    assert.equal(enOnly.url, exhibitPath('phòng đặc biệt', 'e1'));
    assert.ok(!enOnly.text.includes('(Bronze Vessel)'), 'không lặp lại tên tiếng Anh khi title chính là tiếng Anh');
    assert.ok(!enOnly.text.includes('Thuyết minh:'));

    const unnamed = exhibitDocument({
      id: 'e2',
      roomSlug: 'r',
      roomName: 'P',
      roomNameEn: null,
      content: { name: {}, description: null },
    });
    assert.equal(unnamed.title, 'Hiện vật');
    assert.equal(postPath('bài viết/1'), '/posts/b%C3%A0i%20vi%E1%BA%BFt%2F1');

    const longPost: IndexablePost = {
      id: 'p-long',
      slug: 's'.repeat(400),
      published: { title: 'T'.repeat(400), excerpt: '', content: EMPTY_DOC, coverMediaId: null, readingMinutes: 1 },
    };
    const upserted: ChunkInput[] = [];
    const repo = {
      listIndexableExhibits: async () => [],
      listIndexablePosts: async () => [longPost],
      chunkHashes: async () => new Map(),
      upsertChunks: async (rows: ChunkInput[]) => { upserted.push(...rows); },
      pruneChunks: async () => 0,
    } as unknown as AiRepository;
    await new AiIndexService(repo, { model: 'm', configured: true, embed: async (t: string[]) => t.map(() => [1]) } as unknown as EmbeddingClient).rebuild();
    assert.equal(upserted[0].title.length, 300);
    assert.equal(upserted[0].url.length, 300);
  });
});
