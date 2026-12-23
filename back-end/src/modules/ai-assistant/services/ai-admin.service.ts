import { BadGatewayException, BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CSV_BOM, csvCell } from '../../../common/utils/csv.util';
import { AiProvider, AiProviderKind } from '../entities/ai-provider.entity';
import { AiQuestion } from '../entities/ai-question.entity';
import { AiSettings } from '../entities/ai-settings.entity';
import {
  AiQuestionsQueryDto,
  CreateAiProviderDto,
  UpdateAiProviderDto,
  UpdateAiSettingsDto,
} from '../dto/ai.dto';
import { AI_TIMEZONE, AiRepository, QuestionFilter, StatsRange } from '../repositories/ai.repository';
import { AiIndexService, IndexResult } from './ai-index.service';
import { AiSecretService } from './ai-secret.service';
import { EmbeddingError } from './embedding.client';
import { LlmClient, LlmError, normalizeBaseUrl } from './llm.client';

const DAY_MS = 86_400_000;
/** Trần dòng một lần xuất CSV câu hỏi. */
export const EXPORT_LIMIT = 50_000;

/** Origin (scheme + host + port) của base URL; URL hỏng thì so nguyên chuỗi đã hạ chữ thường. */
export function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url.trim().toLowerCase();
  }
}

/** Nhà cung cấp trả về cho CMS — không bao giờ kèm khóa. */
export interface AiProviderView {
  id: string;
  name: string;
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  apiKeyLast4: string | null;
  temperature: number;
  maxTokens: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toProviderView(provider: AiProvider): AiProviderView {
  return {
    id: provider.id,
    name: provider.name,
    kind: provider.kind,
    baseUrl: provider.baseUrl,
    model: provider.model,
    hasApiKey: provider.apiKeyLast4 !== null,
    apiKeyLast4: provider.apiKeyLast4,
    temperature: provider.temperature,
    maxTokens: provider.maxTokens,
    isActive: provider.isActive,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt,
  };
}

/** Ngày hiện tại theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function vnDate(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: AI_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

/** Nửa đêm (giờ Việt Nam, UTC+7 không đổi giờ mùa hè) của ngày `YYYY-MM-DD`. */
export function vnMidnight(date: string): Date {
  return new Date(`${date}T00:00:00+07:00`);
}

/** `days` ngày gần nhất tính cả hôm nay, theo giờ Việt Nam. */
export function lastDaysRange(days: number, now: Date = new Date()): StatsRange & { days: string[] } {
  const todayStart = vnMidnight(vnDate(now));
  const from = new Date(todayStart.getTime() - (days - 1) * DAY_MS);
  const list = Array.from({ length: days }, (_, i) => vnDate(new Date(from.getTime() + i * DAY_MS + 12 * 3_600_000)));
  return { from, to: new Date(todayStart.getTime() + DAY_MS), days: list };
}

function questionFilter(query: AiQuestionsQueryDto): QuestionFilter {
  return {
    status: query.status,
    q: query.q,
    from: query.from ? vnMidnight(query.from) : undefined,
    to: query.to ? new Date(vnMidnight(query.to).getTime() + DAY_MS) : undefined,
  };
}

function last4Of(key: string): string {
  return key.slice(-4);
}

/** Quản trị trợ lý AI: nhà cung cấp, cài đặt, chỉ mục, thống kê và xuất dữ liệu. */
@Injectable()
export class AiAdminService {
  constructor(
    private readonly repo: AiRepository,
    private readonly index: AiIndexService,
    private readonly llm: LlmClient,
    private readonly secrets: AiSecretService,
  ) {}

  // ---------- Nhà cung cấp ----------

  async listProviders(): Promise<AiProviderView[]> {
    return (await this.repo.listProviders()).map(toProviderView);
  }

  async createProvider(dto: CreateAiProviderDto): Promise<AiProviderView> {
    const provider = this.repo.createProvider({
      name: dto.name,
      kind: dto.kind,
      baseUrl: normalizeBaseUrl(dto.baseUrl),
      model: dto.model,
      apiKeySealed: dto.apiKey ? this.secrets.seal(dto.apiKey) : null,
      apiKeyLast4: dto.apiKey ? last4Of(dto.apiKey) : null,
      temperature: dto.temperature ?? 0.3,
      maxTokens: dto.maxTokens ?? 800,
      isActive: false,
    });
    const saved = await this.repo.saveProvider(provider);
    // Nhà cung cấp đầu tiên tự bật để quản trị viên không phải thêm một bước.
    if ((await this.repo.listProviders()).length === 1) {
      await this.repo.activateProvider(saved.id);
      saved.isActive = true;
    }
    return toProviderView(saved);
  }

  async updateProvider(id: string, dto: UpdateAiProviderDto): Promise<AiProviderView> {
    const provider = await this.repo.findProviderWithKey(id);
    if (!provider) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    if (dto.name !== undefined) provider.name = dto.name;
    if (dto.kind !== undefined) provider.kind = dto.kind;
    if (dto.baseUrl !== undefined) {
      const baseUrl = normalizeBaseUrl(dto.baseUrl);
      // Không gửi khóa cũ sang máy chủ khác: đổi origin mà để trống khóa thì bắt nhập lại (hoặc xóa khóa).
      if (provider.apiKeySealed && dto.apiKey === undefined && originOf(baseUrl) !== originOf(provider.baseUrl)) {
        throw new BadRequestException('Đổi Base URL sang máy chủ khác cần nhập lại API key (hoặc bật "Xóa khóa đang lưu")');
      }
      provider.baseUrl = baseUrl;
    }
    if (dto.model !== undefined) provider.model = dto.model;
    if (dto.temperature !== undefined) provider.temperature = dto.temperature;
    if (dto.maxTokens !== undefined) provider.maxTokens = dto.maxTokens;
    if (dto.apiKey !== undefined) {
      provider.apiKeySealed = dto.apiKey ? this.secrets.seal(dto.apiKey) : null;
      provider.apiKeyLast4 = dto.apiKey ? last4Of(dto.apiKey) : null;
    }
    return toProviderView(await this.repo.saveProvider(provider));
  }

  async deleteProvider(id: string): Promise<{ deleted: true }> {
    const provider = await this.repo.findProvider(id);
    if (!provider) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    await this.repo.deleteProvider(id);
    return { deleted: true };
  }

  async activateProvider(id: string): Promise<AiProviderView> {
    const provider = await this.repo.findProvider(id);
    if (!provider) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    await this.repo.activateProvider(id);
    return toProviderView({ ...provider, isActive: true });
  }

  /** Gửi một câu hỏi ngắn tới nhà cung cấp để kiểm tra base URL, khóa và tên model. */
  async testProvider(id: string): Promise<{ ok: boolean; latencyMs: number; reply: string | null; error: string | null }> {
    const provider = await this.repo.findProviderWithKey(id);
    if (!provider) throw new NotFoundException('Không tìm thấy nhà cung cấp');
    let apiKey: string | null;
    try {
      apiKey = provider.apiKeySealed ? this.secrets.open(provider.apiKeySealed) : null;
    } catch {
      return { ok: false, latencyMs: 0, reply: null, error: 'Không giải mã được API key — hãy nhập lại khóa' };
    }
    try {
      const result = await this.llm.chat(
        { kind: provider.kind, baseUrl: provider.baseUrl, model: provider.model, apiKey, temperature: 0, maxTokens: 64 },
        [{ role: 'user', content: 'Reply with exactly one word: OK' }],
      );
      return { ok: true, latencyMs: result.latencyMs, reply: result.text.slice(0, 200), error: null };
    } catch (error) {
      if (error instanceof LlmError) return { ok: false, latencyMs: 0, reply: null, error: error.message };
      throw error;
    }
  }

  // ---------- Cài đặt & chỉ mục ----------

  getSettings(): Promise<AiSettings> {
    return this.repo.getSettings();
  }

  async updateSettings(dto: UpdateAiSettingsDto): Promise<AiSettings> {
    const settings = await this.repo.getSettings();
    if (dto.enabled === true && !this.index.status.embeddingConfigured) {
      throw new BadRequestException('Chưa cấu hình AI_EMBEDDING_API_KEY trên máy chủ nên chưa bật được trợ lý');
    }
    if (dto.enabled !== undefined) settings.enabled = dto.enabled;
    if (dto.dailyLimit !== undefined) settings.dailyLimit = dto.dailyLimit;
    if (dto.topK !== undefined) settings.topK = dto.topK;
    if (dto.minScore !== undefined) settings.minScore = dto.minScore;
    if (dto.extraInstructions !== undefined) settings.extraInstructions = dto.extraInstructions?.trim() || null;
    return this.repo.saveSettings(settings);
  }

  async indexStatus() {
    return { ...this.index.status, summary: await this.repo.indexSummary() };
  }

  async rebuildIndex(): Promise<IndexResult> {
    try {
      return await this.index.rebuild();
    } catch (error) {
      if (error instanceof EmbeddingError) throw new BadGatewayException(error.message);
      throw error;
    }
  }

  // ---------- Thống kê & nhật ký ----------

  async stats(days = 30) {
    const range = lastDaysRange(days);
    const [totals, daily, byModel, byLocale, topSources, todayCalls, settings] = await Promise.all([
      this.repo.statsTotals(range),
      this.repo.statsDaily(range),
      this.repo.statsByModel(range),
      this.repo.statsByLocale(range),
      this.repo.statsTopSources(range, 10),
      this.repo.countLlmCallsToday(),
      this.repo.getSettings(),
    ]);
    const byDay = new Map(daily.map((row) => [row.day, row]));
    return {
      range: { from: range.from, to: range.to, days },
      totals,
      today: { llmCalls: todayCalls, dailyLimit: settings.dailyLimit },
      daily: range.days.map((day) => byDay.get(day) ?? { day, total: 0, answered: 0, noContext: 0, failed: 0, tokens: 0 }),
      byModel,
      byLocale,
      topSources,
    };
  }

  listQuestions(query: AiQuestionsQueryDto) {
    return this.repo.listQuestions(questionFilter(query), query.page ?? 1, query.pageSize ?? 20);
  }

  async exportQuestionsCsv(query: AiQuestionsQueryDto): Promise<string> {
    const rows = await this.repo.exportQuestions(questionFilter(query), EXPORT_LIMIT);
    return questionsCsv(rows);
  }

  async exportStatsCsv(days = 30): Promise<string> {
    const stats = await this.stats(days);
    const lines = [
      ['day', 'total', 'answered', 'no_context', 'failed', 'tokens'].map((cell) => csvCell(cell)).join(','),
      ...stats.daily.map((row) =>
        [row.day, row.total, row.answered, row.noContext, row.failed, row.tokens].map((cell) => csvCell(String(cell), { guardFormula: false })).join(','),
      ),
    ];
    return CSV_BOM + lines.join('\r\n') + '\r\n';
  }

  /** Toàn bộ thông tin trợ lý (không có khóa) để lưu trữ/báo cáo: cài đặt, nhà cung cấp, chỉ mục, thống kê. */
  async exportReport(days = 30) {
    const [settings, providers, index, stats] = await Promise.all([
      this.getSettings(),
      this.listProviders(),
      this.indexStatus(),
      this.stats(days),
    ]);
    return { generatedAt: new Date(), settings, providers, index, stats };
  }
}

const QUESTION_COLUMNS = [
  'created_at', 'status', 'locale', 'question', 'answer', 'sources', 'provider', 'model',
  'prompt_tokens', 'completion_tokens', 'latency_ms', 'top_score', 'scope_type', 'scope_id', 'error',
];

export function questionsCsv(rows: AiQuestion[]): string {
  const lines = [QUESTION_COLUMNS.map((cell) => csvCell(cell)).join(',')];
  for (const row of rows) {
    const number = (value: number | null) => csvCell(value === null ? null : String(value), { guardFormula: false });
    lines.push(
      [
        csvCell(row.createdAt.toISOString(), { guardFormula: false }),
        csvCell(row.status),
        csvCell(row.locale),
        csvCell(row.question),
        csvCell(row.answer),
        csvCell(row.sources.map((source) => `${source.title} (${source.url})`).join(' | ')),
        csvCell(row.providerName),
        csvCell(row.model),
        number(row.promptTokens),
        number(row.completionTokens),
        number(row.latencyMs),
        number(row.topScore === null ? null : Math.round(row.topScore * 1000) / 1000),
        csvCell(row.scopeType),
        csvCell(row.scopeId),
        csvCell(row.error),
      ].join(','),
    );
  }
  return CSV_BOM + lines.join('\r\n') + '\r\n';
}
