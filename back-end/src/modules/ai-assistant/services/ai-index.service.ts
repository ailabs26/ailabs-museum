import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { plainText } from '../../posts/content/post-content';
import { resolveBilingual } from '../../exhibits/utils/bilingual';
import { AiContentChunk, AiSourceType } from '../entities/ai-content-chunk.entity';
import { AI_TIMEZONE, AiRepository, ChunkInput, IndexableExhibit, IndexablePost } from '../repositories/ai.repository';
import { chunkText, sha256Hex } from './ai-text';
import { EmbeddingClient } from './embedding.client';

/** Số đoạn embed rồi lưu mỗi lượt: nhỏ để một lô không vượt hạn mức token/phút của gói Gemini miễn phí. */
const EMBED_SAVE_BATCH = 20;
/** Đọc lại chỉ mục từ DB sau khoảng này, để instance khác (hoặc lần chạy ngoài tiến trình) lập chỉ mục cũng được thấy. */
const CACHE_TTL_MS = 10 * 60_000;

/** Một tài liệu nguồn trước khi cắt đoạn. */
export interface SourceDocument {
  type: AiSourceType;
  id: string;
  title: string;
  url: string;
  text: string;
}

export interface IndexResult {
  sources: number;
  chunks: number;
  embedded: number;
  removed: number;
  durationMs: number;
}

/** Đường dẫn hiện vật trên trang khách (khớp route `collection/:roomSlug/exhibits/:exhibitId`). */
export function exhibitPath(roomSlug: string, exhibitId: string): string {
  return `/collection/${encodeURIComponent(roomSlug)}/exhibits/${exhibitId}`;
}

export function postPath(slug: string): string {
  return `/posts/${encodeURIComponent(slug)}`;
}

/** Văn bản lập chỉ mục cho một hiện vật: tên, phòng, mô tả và lời thuyết minh, mọi ngôn ngữ có sẵn. */
export function exhibitDocument(exhibit: IndexableExhibit): SourceDocument {
  const name = resolveBilingual(exhibit.content.name);
  const description = resolveBilingual(exhibit.content.description);
  const title = name.vi ?? name.en ?? 'Hiện vật';
  const lines = [`Hiện vật: ${title}${name.en && name.en !== title ? ` (${name.en})` : ''}`];
  lines.push(`Phòng trưng bày: ${exhibit.roomName}${exhibit.roomNameEn ? ` (${exhibit.roomNameEn})` : ''}`);
  const seen = new Set<string>();
  for (const text of Object.values(description)) {
    if (text && !seen.has(text)) {
      seen.add(text);
      lines.push(text);
    }
  }
  const transcript = typeof exhibit.content.transcript === 'string' ? exhibit.content.transcript.trim() : '';
  if (transcript) lines.push(`Thuyết minh: ${transcript}`);
  return { type: 'exhibit', id: exhibit.id, title, url: exhibitPath(exhibit.roomSlug, exhibit.id), text: lines.join('\n\n') };
}

export function postDocument(post: IndexablePost): SourceDocument {
  const { title, excerpt, content } = post.published;
  const body = content ? plainText(content) : '';
  return {
    type: 'post',
    id: post.id,
    title,
    url: postPath(post.slug),
    text: [`Bài viết: ${title}`, excerpt, body].filter(Boolean).join('\n\n'),
  };
}

/**
 * Lập chỉ mục nội dung công khai cho trợ lý AI: cắt đoạn, chỉ embed đoạn có hash đổi, xóa đoạn của
 * nội dung đã gỡ. Giữ bản sao chỉ mục trong RAM để tìm kiếm không phải đọc DB mỗi câu hỏi.
 */
@Injectable()
export class AiIndexService {
  private readonly logger = new Logger(AiIndexService.name);
  private running: Promise<IndexResult> | null = null;
  private cache: AiContentChunk[] | null = null;
  private cachedAt = 0;
  private lastResult: (IndexResult & { finishedAt: Date }) | null = null;
  private lastError: string | null = null;

  constructor(
    private readonly repo: AiRepository,
    private readonly embeddings: EmbeddingClient,
  ) {}

  get isRunning(): boolean {
    return this.running !== null;
  }

  get status() {
    return { running: this.isRunning, lastResult: this.lastResult, lastError: this.lastError, embeddingModel: this.embeddings.model, embeddingConfigured: this.embeddings.configured };
  }

  /** Các đoạn đã embed: giữ trong RAM tối đa CACHE_TTL_MS hoặc tới lần lập chỉ mục kế tiếp. */
  async chunks(): Promise<AiContentChunk[]> {
    if (!this.cache || Date.now() - this.cachedAt > CACHE_TTL_MS) {
      this.cache = await this.repo.listChunks();
      this.cachedAt = Date.now();
    }
    return this.cache;
  }

  /** Lập lại chỉ mục; đang chạy → 409 (không chạy chồng hai lần tốn tiền embed). */
  rebuild(): Promise<IndexResult> {
    if (this.running) throw new ConflictException('Đang lập chỉ mục, vui lòng đợi lần chạy hiện tại xong');
    this.running = this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Lập chỉ mục lúc 04:00 hằng ngày (giờ Việt Nam) cho nội dung mới đăng/sửa. */
  @Cron('0 4 * * *', { timeZone: AI_TIMEZONE })
  async scheduledRebuild(): Promise<void> {
    if (!this.embeddings.configured || this.running) return;
    await this.rebuild().catch(() => undefined);
  }

  private async run(): Promise<IndexResult> {
    const started = Date.now();
    try {
      const [exhibits, posts] = await Promise.all([this.repo.listIndexableExhibits(), this.repo.listIndexablePosts()]);
      const documents = [...exhibits.map(exhibitDocument), ...posts.map(postDocument)];
      const existing = await this.repo.chunkHashes();
      const keep = new Map<string, number>();
      const pending: Omit<ChunkInput, 'embedding'>[] = [];
      let total = 0;

      for (const doc of documents) {
        const pieces = chunkText(doc.text);
        keep.set(`${doc.type}:${doc.id}`, pieces.length);
        total += pieces.length;
        let unchanged = 0;
        pieces.forEach((content, chunkIndex) => {
          const contentHash = sha256Hex(`${this.embeddings.model}\n${content}`);
          if (existing.get(`${doc.type}:${doc.id}:${chunkIndex}`) === contentHash) {
            unchanged += 1;
            return;
          }
          pending.push({ sourceType: doc.type, sourceId: doc.id, chunkIndex, title: doc.title.slice(0, 300), url: doc.url.slice(0, 300), content, contentHash });
        });
        if (unchanged > 0) await this.repo.updateChunkMeta(doc.type, doc.id, doc.title.slice(0, 300), doc.url.slice(0, 300));
      }

      // Embed và lưu từng lô: nếu lỗi giữa chừng (vd. hết hạn mức) thì phần đã lưu không phải embed lại.
      for (let i = 0; i < pending.length; i += EMBED_SAVE_BATCH) {
        const slice = pending.slice(i, i + EMBED_SAVE_BATCH);
        const vectors = await this.embeddings.embed(slice.map((row) => row.content), 'RETRIEVAL_DOCUMENT');
        await this.repo.upsertChunks(slice.map((row, j): ChunkInput => ({ ...row, embedding: vectors[j] })));
      }
      const removed = await this.repo.pruneChunks(keep);

      this.cache = null;
      const result = { sources: documents.length, chunks: total, embedded: pending.length, removed, durationMs: Date.now() - started };
      this.lastResult = { ...result, finishedAt: new Date() };
      this.lastError = null;
      this.logger.log(`Lập chỉ mục AI xong: ${result.sources} nguồn, ${result.chunks} đoạn, embed ${result.embedded}, xóa ${result.removed}`);
      return result;
    } catch (error) {
      this.lastError = (error as Error).message.slice(0, 300);
      this.logger.error(`Lập chỉ mục AI lỗi: ${this.lastError}`);
      throw error;
    }
  }
}
