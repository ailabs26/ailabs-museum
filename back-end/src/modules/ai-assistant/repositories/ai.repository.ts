import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThan, Repository } from 'typeorm';
import type { Paginated } from '../../../common/types/paginated.type';
import { ExhibitsRepository } from '../../exhibits/repositories/exhibits.repository';
import { Post } from '../../posts/entities/post.entity';
import { AiContentChunk, AiSourceType } from '../entities/ai-content-chunk.entity';
import { AiProvider } from '../entities/ai-provider.entity';
import { AiQuestion, AiQuestionStatus } from '../entities/ai-question.entity';
import { AiSettings } from '../entities/ai-settings.entity';

/** Múi giờ tính "ngày" cho trần câu hỏi/ngày và thống kê theo ngày. */
export const AI_TIMEZONE = 'Asia/Ho_Chi_Minh';

export interface IndexableExhibit {
  id: string;
  roomSlug: string;
  roomName: string;
  roomNameEn: string | null;
  content: { name: unknown; description: unknown; transcript?: string | null };
}

export interface IndexablePost {
  id: string;
  slug: string;
  published: NonNullable<Post['published']>;
}

export type ChunkInput = Pick<AiContentChunk, 'sourceType' | 'sourceId' | 'chunkIndex' | 'title' | 'url' | 'content' | 'embedding' | 'contentHash'>;

export interface QuestionFilter {
  status?: AiQuestionStatus;
  from?: Date;
  to?: Date;
  q?: string;
}

export interface StatsRange {
  from: Date;
  to: Date;
}

/** Truy cập dữ liệu trợ lý AI + đọc nội dung công khai (hiện vật, bài viết) để lập chỉ mục. */
@Injectable()
export class AiRepository {
  constructor(
    @InjectRepository(AiProvider) private readonly providers: Repository<AiProvider>,
    @InjectRepository(AiSettings) private readonly settings: Repository<AiSettings>,
    @InjectRepository(AiContentChunk) private readonly chunks: Repository<AiContentChunk>,
    @InjectRepository(AiQuestion) private readonly questions: Repository<AiQuestion>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    private readonly exhibits: ExhibitsRepository,
    private readonly dataSource: DataSource,
  ) {}

  // ---------- Nhà cung cấp ----------

  listProviders(): Promise<AiProvider[]> {
    return this.providers.find({ order: { isActive: 'DESC', createdAt: 'ASC' } });
  }

  findProvider(id: string): Promise<AiProvider | null> {
    return this.providers.findOne({ where: { id } });
  }

  /** Kèm khóa đã mã hóa (cột `select: false`). */
  findProviderWithKey(id: string): Promise<AiProvider | null> {
    return this.providers.createQueryBuilder('p').addSelect('p.apiKeySealed').where('p.id = :id', { id }).getOne();
  }

  findActiveProviderWithKey(): Promise<AiProvider | null> {
    return this.providers.createQueryBuilder('p').addSelect('p.apiKeySealed').where('p.isActive = true').getOne();
  }

  saveProvider(provider: AiProvider): Promise<AiProvider> {
    return this.providers.save(provider);
  }

  createProvider(data: Partial<AiProvider>): AiProvider {
    return this.providers.create(data);
  }

  async deleteProvider(id: string): Promise<void> {
    await this.providers.delete({ id });
  }

  /** Bật một nhà cung cấp và tắt các nhà cung cấp khác trong cùng transaction (unique index một phần). */
  async activateProvider(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.update(AiProvider, { isActive: true }, { isActive: false });
      await manager.update(AiProvider, { id }, { isActive: true });
    });
  }

  async deactivateProviders(): Promise<void> {
    await this.providers.update({ isActive: true }, { isActive: false });
  }

  // ---------- Cài đặt ----------

  async getSettings(): Promise<AiSettings> {
    const found = await this.settings.findOne({ where: { id: 1 } });
    if (found) return found;
    await this.settings.createQueryBuilder().insert().values({ id: 1 }).orIgnore().execute();
    return this.settings.findOneOrFail({ where: { id: 1 } });
  }

  saveSettings(settings: AiSettings): Promise<AiSettings> {
    return this.settings.save(settings);
  }

  // ---------- Nội dung để lập chỉ mục ----------

  async listIndexableExhibits(): Promise<IndexableExhibit[]> {
    const rows = await this.exhibits
      .buildPublicSearchIdQuery()
      .addSelect(['room.slug', 'room.name', 'room.translations', 'publishedRevision.content'])
      .orderBy('exhibit.id', 'ASC')
      .getMany();
    return rows
      .filter((exhibit) => exhibit.publishedRevision?.content)
      .map((exhibit) => ({
        id: exhibit.id,
        roomSlug: exhibit.room.slug,
        roomName: exhibit.room.name,
        roomNameEn: exhibit.room.translations?.name?.en?.trim() || null,
        content: exhibit.publishedRevision!.content,
      }));
  }

  async listIndexablePosts(): Promise<IndexablePost[]> {
    const rows = await this.posts
      .createQueryBuilder('post')
      .select(['post.id', 'post.slug', 'post.published'])
      .where('post.isDeleted = false')
      .andWhere('post.published IS NOT NULL')
      .orderBy('post.id', 'ASC')
      .getMany();
    return rows.map((post) => ({ id: post.id, slug: post.slug, published: post.published! }));
  }

  /**
   * Khóa `type:id` của các nguồn VẪN công khai ngay lúc này (cùng điều kiện với lúc lập chỉ mục). Chỉ mục trong
   * RAM có thể cũ tới lần lập chỉ mục thành công kế tiếp, nên phải lọc lại trước khi gửi ngữ cảnh cho LLM.
   */
  async publicSourceKeys(sources: readonly { type: AiSourceType; id: string }[]): Promise<Set<string>> {
    const idsOf = (type: AiSourceType) => [...new Set(sources.filter((source) => source.type === type).map((source) => source.id))];
    const exhibitIds = idsOf('exhibit');
    const postIds = idsOf('post');
    const [exhibits, posts] = await Promise.all([
      exhibitIds.length
        ? this.exhibits.buildPublicSearchIdQuery().andWhere('exhibit.id IN (:...sourceIds)', { sourceIds: exhibitIds }).getMany()
        : Promise.resolve([]),
      postIds.length
        ? this.posts
          .createQueryBuilder('post')
          .select(['post.id'])
          .where('post.isDeleted = false')
          .andWhere('post.published IS NOT NULL')
          .andWhere('post.id IN (:...sourceIds)', { sourceIds: postIds })
          .getMany()
        : Promise.resolve([]),
    ]);
    return new Set([...exhibits.map((row) => `exhibit:${row.id}`), ...posts.map((row) => `post:${row.id}`)]);
  }

  // ---------- Chỉ mục ----------

  listChunks(): Promise<AiContentChunk[]> {
    return this.chunks.find({ order: { sourceType: 'ASC', sourceId: 'ASC', chunkIndex: 'ASC' } });
  }

  /** Hash hiện có theo khóa `type:id:index` để bỏ qua đoạn không đổi. */
  async chunkHashes(): Promise<Map<string, string>> {
    const rows = await this.chunks.find({ select: ['sourceType', 'sourceId', 'chunkIndex', 'contentHash'] });
    return new Map(rows.map((row) => [`${row.sourceType}:${row.sourceId}:${row.chunkIndex}`, row.contentHash]));
  }

  async upsertChunks(rows: ChunkInput[]): Promise<void> {
    if (rows.length === 0) return;
    await this.chunks
      .createQueryBuilder()
      .insert()
      .values(rows)
      .orUpdate(['title', 'url', 'content', 'embedding', 'content_hash', 'updated_at'], ['source_type', 'source_id', 'chunk_index'])
      .execute();
  }

  /** Cập nhật tiêu đề/URL cho đoạn không đổi nội dung (đổi slug phòng/bài không cần embed lại). */
  async updateChunkMeta(sourceType: AiSourceType, sourceId: string, title: string, url: string): Promise<void> {
    await this.chunks.update({ sourceType, sourceId }, { title, url });
  }

  /** Xóa đoạn thừa: nguồn không còn công khai, hoặc đoạn có thứ tự vượt số đoạn mới. Trả về số đoạn đã xóa. */
  async pruneChunks(keep: Map<string, number>): Promise<number> {
    const rows = await this.chunks.find({ select: ['id', 'sourceType', 'sourceId', 'chunkIndex'] });
    const stale = rows
      .filter((row) => {
        const count = keep.get(`${row.sourceType}:${row.sourceId}`);
        return count === undefined || row.chunkIndex >= count;
      })
      .map((row) => row.id);
    for (let i = 0; i < stale.length; i += 500) {
      await this.chunks.delete({ id: In(stale.slice(i, i + 500)) });
    }
    return stale.length;
  }

  async indexSummary(): Promise<{ sourceType: AiSourceType; sources: number; chunks: number; updatedAt: Date | null }[]> {
    const rows = await this.chunks
      .createQueryBuilder('c')
      .select('c.sourceType', 'sourceType')
      .addSelect('COUNT(DISTINCT c.sourceId)::int', 'sources')
      .addSelect('COUNT(*)::int', 'chunks')
      .addSelect('MAX(c.updatedAt)', 'updatedAt')
      .groupBy('c.sourceType')
      .getRawMany<{ sourceType: AiSourceType; sources: number; chunks: number; updatedAt: Date | null }>();
    return rows;
  }

  // ---------- Nhật ký câu hỏi ----------

  async insertQuestion(data: Partial<AiQuestion>): Promise<AiQuestion> {
    return this.questions.save(this.questions.create(data));
  }

  /** Số câu đã gửi tới nhà cung cấp LLM trong ngày hiện tại (giờ Việt Nam). */
  countLlmCallsToday(questions: Repository<AiQuestion> = this.questions): Promise<number> {
    return questions
      .createQueryBuilder('q')
      .where(`q.createdAt >= (date_trunc('day', now() AT TIME ZONE :tz) AT TIME ZONE :tz)`, { tz: AI_TIMEZONE })
      .andWhere('q.status IN (:...statuses)', { statuses: [AiQuestionStatus.ANSWERED, AiQuestionStatus.ERROR] })
      .getCount();
  }

  /**
   * Giữ chỗ một lượt gọi LLM trong hạn mức/ngày: khóa advisory theo transaction để các request đếm-rồi-ghi lần
   * lượt, đếm lượt hôm nay rồi ghi sẵn dòng nhật ký (`data`, trạng thái được đếm) trước khi gọi LLM. Hết lượt →
   * null. `dailyLimit = 0` là không giới hạn (không cần khóa).
   */
  async reserveLlmCall(dailyLimit: number, data: Partial<AiQuestion>): Promise<AiQuestion | null> {
    return this.dataSource.transaction(async (manager) => {
      const questions = manager.getRepository(AiQuestion);
      if (dailyLimit > 0) {
        await manager.query("SELECT pg_advisory_xact_lock(hashtext('ai.daily_quota'))");
        if ((await this.countLlmCallsToday(questions)) >= dailyLimit) return null;
      }
      return questions.save(questions.create(data));
    });
  }

  /** Ghi kết quả cuối vào dòng nhật ký đã giữ chỗ. */
  finishQuestion(row: AiQuestion, data: Partial<AiQuestion>): Promise<AiQuestion> {
    return this.questions.save(Object.assign(row, data));
  }

  /** Xóa câu hỏi cũ hơn `cutoff`; trả về số dòng đã xóa. */
  async deleteQuestionsBefore(cutoff: Date): Promise<number> {
    const result = await this.questions.delete({ createdAt: LessThan(cutoff) });
    return result.affected ?? 0;
  }

  private filteredQuestions(filter: QuestionFilter) {
    const qb = this.questions.createQueryBuilder('q');
    if (filter.status) qb.andWhere('q.status = :status', { status: filter.status });
    if (filter.from) qb.andWhere('q.createdAt >= :from', { from: filter.from });
    if (filter.to) qb.andWhere('q.createdAt < :to', { to: filter.to });
    if (filter.q?.trim()) {
      const escaped = filter.q.trim().replace(/[\\%_]/g, (ch) => `\\${ch}`);
      qb.andWhere('q.question ILIKE :q', { q: `%${escaped}%` });
    }
    return qb;
  }

  async listQuestions(filter: QuestionFilter, page: number, pageSize: number): Promise<Paginated<AiQuestion>> {
    const [items, total] = await this.filteredQuestions(filter)
      .orderBy('q.createdAt', 'DESC')
      .addOrderBy('q.id', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return { items, total, page, pageSize };
  }

  /** Câu hỏi để xuất CSV (mới nhất trước), có trần số dòng. */
  exportQuestions(filter: QuestionFilter, limit: number): Promise<AiQuestion[]> {
    return this.filteredQuestions(filter).orderBy('q.createdAt', 'DESC').addOrderBy('q.id', 'DESC').take(limit).getMany();
  }

  async statsTotals(range: StatsRange) {
    const row = await this.questions
      .createQueryBuilder('q')
      .select('COUNT(*)::int', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE q.status = 'answered')::int`, 'answered')
      .addSelect(`COUNT(*) FILTER (WHERE q.status = 'no_context')::int`, 'noContext')
      .addSelect(`COUNT(*) FILTER (WHERE q.status = 'error')::int`, 'error')
      .addSelect(`COUNT(*) FILTER (WHERE q.status = 'limited')::int`, 'limited')
      .addSelect(`COUNT(*) FILTER (WHERE q.status = 'disabled')::int`, 'disabled')
      .addSelect('COALESCE(SUM(q.promptTokens), 0)::bigint', 'promptTokens')
      .addSelect('COALESCE(SUM(q.completionTokens), 0)::bigint', 'completionTokens')
      .addSelect(`COALESCE(ROUND(AVG(q.latencyMs) FILTER (WHERE q.status = 'answered')), 0)::int`, 'avgLatencyMs')
      .addSelect(`COALESCE(percentile_cont(0.95) WITHIN GROUP (ORDER BY q.latencyMs) FILTER (WHERE q.status = 'answered'), 0)::int`, 'p95LatencyMs')
      .where('q.createdAt >= :from AND q.createdAt < :to', range)
      .getRawOne<Record<string, string | number>>();
    const num = (key: string) => Number(row?.[key] ?? 0);
    return {
      total: num('total'),
      answered: num('answered'),
      noContext: num('noContext'),
      error: num('error'),
      limited: num('limited'),
      disabled: num('disabled'),
      promptTokens: num('promptTokens'),
      completionTokens: num('completionTokens'),
      avgLatencyMs: num('avgLatencyMs'),
      p95LatencyMs: num('p95LatencyMs'),
    };
  }

  async statsDaily(range: StatsRange) {
    const rows = await this.questions
      .createQueryBuilder('q')
      .select(`to_char(q.createdAt AT TIME ZONE :tz, 'YYYY-MM-DD')`, 'day')
      .addSelect('COUNT(*)::int', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE q.status = 'answered')::int`, 'answered')
      .addSelect(`COUNT(*) FILTER (WHERE q.status = 'no_context')::int`, 'noContext')
      .addSelect(`COUNT(*) FILTER (WHERE q.status IN ('error', 'limited', 'disabled'))::int`, 'failed')
      .addSelect('COALESCE(SUM(q.promptTokens + q.completionTokens), 0)::int', 'tokens')
      .where('q.createdAt >= :from AND q.createdAt < :to', range)
      .setParameter('tz', AI_TIMEZONE)
      .groupBy('day')
      .orderBy('day', 'ASC')
      .getRawMany<{ day: string; total: number; answered: number; noContext: number; failed: number; tokens: number }>();
    return rows;
  }

  async statsByModel(range: StatsRange) {
    return this.questions
      .createQueryBuilder('q')
      .select('q.providerName', 'provider')
      .addSelect('q.model', 'model')
      .addSelect('COUNT(*)::int', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE q.status = 'error')::int`, 'errors')
      .addSelect('COALESCE(SUM(q.promptTokens), 0)::int', 'promptTokens')
      .addSelect('COALESCE(SUM(q.completionTokens), 0)::int', 'completionTokens')
      .addSelect(`COALESCE(ROUND(AVG(q.latencyMs) FILTER (WHERE q.status = 'answered')), 0)::int`, 'avgLatencyMs')
      .where('q.createdAt >= :from AND q.createdAt < :to', range)
      .andWhere('q.model IS NOT NULL')
      .groupBy('q.providerName')
      .addGroupBy('q.model')
      .orderBy('total', 'DESC')
      .getRawMany<{ provider: string | null; model: string; total: number; errors: number; promptTokens: number; completionTokens: number; avgLatencyMs: number }>();
  }

  async statsByLocale(range: StatsRange) {
    return this.questions
      .createQueryBuilder('q')
      .select('q.locale', 'locale')
      .addSelect('COUNT(*)::int', 'total')
      .where('q.createdAt >= :from AND q.createdAt < :to', range)
      .groupBy('q.locale')
      .orderBy('total', 'DESC')
      .getRawMany<{ locale: string; total: number }>();
  }

  /** Nguồn được trích dẫn nhiều nhất trong câu trả lời — nội dung khách quan tâm. */
  async statsTopSources(range: StatsRange, limit: number) {
    return this.dataSource.query<{ type: string; id: string; title: string; url: string; total: number }[]>(
      `SELECT s->>'type' AS "type", s->>'id' AS "id", MAX(s->>'title') AS "title", MAX(s->>'url') AS "url", COUNT(*)::int AS "total"
         FROM "ai_questions" q, jsonb_array_elements(q."sources") s
        WHERE q."status" = 'answered' AND q."created_at" >= $1 AND q."created_at" < $2
        GROUP BY 1, 2 ORDER BY "total" DESC, "title" ASC LIMIT $3`,
      [range.from, range.to, limit],
    );
  }
}
