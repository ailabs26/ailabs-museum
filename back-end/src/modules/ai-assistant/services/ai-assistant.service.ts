import { Injectable, Logger } from '@nestjs/common';
import { AiContentChunk } from '../entities/ai-content-chunk.entity';
import { AiAnswerSource, AiQuestionStatus } from '../entities/ai-question.entity';
import { AiRepository } from '../repositories/ai.repository';
import { AskAiDto } from '../dto/ai.dto';
import { AiIndexService, postPath } from './ai-index.service';
import { buildMessages } from './ai-prompt';
import { AiSecretService } from './ai-secret.service';
import { Scored, topK } from './ai-text';
import { EmbeddingClient } from './embedding.client';
import { LlmClient, LlmTarget } from './llm.client';

/** Điểm cộng xếp hạng cho đoạn thuộc trang khách đang xem. */
const SCOPE_BOOST = 0.08;
/** Đoạn kém đoạn tốt nhất quá mức này thì không đưa vào ngữ cảnh (tránh nhiễu). */
const RELATIVE_CUTOFF = 0.12;
/** Lỗi ghi sẵn ở dòng giữ chỗ; còn nguyên nghĩa là tiến trình dừng giữa lúc chờ nhà cung cấp trả lời. */
const PENDING_ERROR = 'Gián đoạn khi đang chờ nhà cung cấp trả lời';

/**
 * Chỉ giữ nguồn mà câu trả lời thực sự trích ([n]) và đánh số lại liên tục theo thứ tự xuất hiện,
 * để khách không thấy nguồn thừa. Câu trả lời không trích gì (vd từ chối) → không kèm nguồn.
 */
export function keepCitedSources<T>(answer: string, sources: T[]): { answer: string; sources: T[] } {
  const order: number[] = [];
  for (const match of answer.matchAll(/\[(\d{1,2})\]/g)) {
    const index = Number(match[1]) - 1;
    if (index >= 0 && index < sources.length && !order.includes(index)) order.push(index);
  }
  const renumbered = answer.replace(/\[(\d{1,2})\]/g, (raw, digits: string) => {
    const position = order.indexOf(Number(digits) - 1);
    return position === -1 ? raw : `[${position + 1}]`;
  });
  return { answer: renumbered, sources: order.map((index) => sources[index]) };
}

export interface AskResult {
  status: AiQuestionStatus;
  answer: string | null;
  sources: Omit<AiAnswerSource, 'score'>[];
}

/** Hỏi đáp RAG cho khách: tìm đoạn nội dung liên quan → gọi LLM của nhà cung cấp đang bật → ghi nhật ký. */
@Injectable()
export class AiAssistantService {
  private readonly logger = new Logger(AiAssistantService.name);

  constructor(
    private readonly repo: AiRepository,
    private readonly index: AiIndexService,
    private readonly embeddings: EmbeddingClient,
    private readonly llm: LlmClient,
    private readonly secrets: AiSecretService,
  ) {}

  /** Trợ lý có sẵn sàng cho khách không (bật + có nhà cung cấp + có khóa embedding). */
  async publicStatus(): Promise<{ enabled: boolean }> {
    const settings = await this.repo.getSettings();
    if (!settings.enabled || !this.embeddings.configured) return { enabled: false };
    const provider = await this.repo.findActiveProviderWithKey();
    return { enabled: provider !== null };
  }

  async ask(dto: AskAiDto): Promise<AskResult> {
    const locale = dto.locale ?? 'vi';
    const base = {
      question: dto.question,
      locale,
      scopeType: dto.scope?.type ?? null,
      scopeId: dto.scope?.id ?? null,
    };

    const settings = await this.repo.getSettings();
    const provider = settings.enabled && this.embeddings.configured ? await this.repo.findActiveProviderWithKey() : null;
    if (!provider) {
      await this.repo.insertQuestion({ ...base, status: AiQuestionStatus.DISABLED });
      return { status: AiQuestionStatus.DISABLED, answer: null, sources: [] };
    }

    let hits: Scored<AiContentChunk>[];
    try {
      const vector = await this.embeddings.embedOne(dto.question, 'RETRIEVAL_QUERY');
      const chunks = await this.index.chunks();
      const inScope = (chunk: AiContentChunk) =>
        dto.scope?.type === 'exhibit'
          ? chunk.sourceType === 'exhibit' && chunk.sourceId === dto.scope.id
          : dto.scope?.type === 'post' && chunk.sourceType === 'post' && chunk.url === postPath(dto.scope.id);
      hits = topK(chunks, (chunk) => chunk.embedding, vector, settings.topK, (chunk) => (inScope(chunk) ? SCOPE_BOOST : 0));
    } catch (error) {
      return this.fail(base, `Tìm nội dung lỗi: ${(error as Error).message}`, provider.name, provider.model, null);
    }

    const best = hits.reduce((max, hit) => Math.max(max, hit.score), 0);
    let used = hits.filter((hit) => hit.score >= settings.minScore - RELATIVE_CUTOFF && hit.score >= best - RELATIVE_CUTOFF);
    if (used.length > 0 && best >= settings.minScore) {
      // Chỉ mục có thể còn đoạn của nội dung vừa gỡ/ẩn (tới lần lập chỉ mục thành công kế tiếp): bỏ trước khi gửi LLM.
      try {
        const live = await this.repo.publicSourceKeys(this.sourcesOf(used));
        used = used.filter(({ item }) => live.has(`${item.sourceType}:${item.sourceId}`));
      } catch (error) {
        return this.fail(base, `Kiểm tra nguồn công khai lỗi: ${(error as Error).message}`, provider.name, provider.model, best);
      }
    }
    if (best < settings.minScore || used.length === 0) {
      await this.repo.insertQuestion({ ...base, status: AiQuestionStatus.NO_CONTEXT, topScore: hits.length ? best : null });
      return { status: AiQuestionStatus.NO_CONTEXT, answer: null, sources: [] };
    }

    const sources = this.sourcesOf(used);
    let target: LlmTarget;
    try {
      target = {
        kind: provider.kind,
        baseUrl: provider.baseUrl,
        model: provider.model,
        apiKey: provider.apiKeySealed ? this.secrets.open(provider.apiKeySealed) : null,
        temperature: provider.temperature,
        maxTokens: provider.maxTokens,
      };
    } catch {
      return this.fail(base, 'Không giải mã được API key (khóa mã hóa đã đổi?) — nhập lại khóa', provider.name, provider.model, best);
    }

    // Giữ chỗ hạn mức/ngày (nguyên tử trong DB) ngay trước khi gọi LLM: hai request cùng lúc không thể cùng dùng
    // lượt cuối. Dòng nhật ký được ghi sẵn với trạng thái được đếm, gọi xong thì cập nhật kết quả vào chính dòng đó.
    const reserved = await this.repo.reserveLlmCall(settings.dailyLimit, {
      ...base,
      status: AiQuestionStatus.ERROR,
      error: PENDING_ERROR,
      providerName: provider.name,
      model: provider.model,
      topScore: best,
    });
    if (!reserved) {
      await this.repo.insertQuestion({ ...base, status: AiQuestionStatus.LIMITED, topScore: best });
      return { status: AiQuestionStatus.LIMITED, answer: null, sources: [] };
    }

    try {
      // Gộp đoạn theo nguồn: số [n] trong câu trả lời trỏ đúng phần tử thứ n của `sources`.
      const contexts = sources.map((source) => ({
        title: source.title,
        url: source.url,
        content: used
          .filter(({ item }) => item.sourceType === source.type && item.sourceId === source.id)
          .sort((left, right) => left.item.chunkIndex - right.item.chunkIndex)
          .map(({ item }) => item.content)
          .join('\n…\n'),
      }));
      const messages = buildMessages(dto.question, contexts, locale, settings.extraInstructions);
      const result = await this.llm.chat(target, messages);
      const cited = keepCitedSources(result.text, sources);
      await this.repo.finishQuestion(reserved, {
        status: AiQuestionStatus.ANSWERED,
        error: null,
        answer: cited.answer,
        sources: cited.sources,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        latencyMs: result.latencyMs,
      });
      return { status: AiQuestionStatus.ANSWERED, answer: cited.answer, sources: cited.sources.map((source) => ({ type: source.type, id: source.id, title: source.title, url: source.url })) };
    } catch (error) {
      const message = (error as Error).message;
      this.logger.warn(`Trợ lý AI lỗi (${provider.name}/${provider.model}): ${message}`);
      await this.repo.finishQuestion(reserved, { status: AiQuestionStatus.ERROR, error: message.slice(0, 300) });
      return { status: AiQuestionStatus.ERROR, answer: null, sources: [] };
    }
  }

  /** Nguồn duy nhất theo hiện vật/bài viết, giữ điểm cao nhất, theo thứ tự xếp hạng. */
  private sourcesOf(hits: Scored<AiContentChunk>[]): AiAnswerSource[] {
    const byKey = new Map<string, AiAnswerSource>();
    for (const { item, score } of hits) {
      const key = `${item.sourceType}:${item.sourceId}`;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { type: item.sourceType, id: item.sourceId, title: item.title, url: item.url, score: Math.round(score * 1000) / 1000 });
      } else if (score > existing.score) {
        existing.score = Math.round(score * 1000) / 1000;
      }
    }
    return [...byKey.values()];
  }

  private async fail(
    base: { question: string; locale: string; scopeType: 'exhibit' | 'post' | null; scopeId: string | null },
    message: string,
    providerName: string,
    model: string,
    topScore: number | null,
  ): Promise<AskResult> {
    this.logger.warn(`Trợ lý AI lỗi (${providerName}/${model}): ${message}`);
    await this.repo.insertQuestion({ ...base, status: AiQuestionStatus.ERROR, providerName, model, topScore, error: message.slice(0, 300) });
    return { status: AiQuestionStatus.ERROR, answer: null, sources: [] };
  }
}
