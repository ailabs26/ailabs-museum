import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type EmbeddingTask = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

const BATCH_SIZE = 100;
const TIMEOUT_MS = 30_000;

/** Lỗi khi gọi API embedding; thông điệp đã lược bỏ khóa, hiển thị được cho quản trị viên. */
export class EmbeddingError extends Error {}

interface BatchEmbedResponse {
  embeddings?: { values?: number[] }[];
}

/**
 * Tạo embedding bằng Gemini API (`batchEmbedContents`). Khóa gửi qua header `x-goog-api-key`
 * (không đặt trên URL để không lọt vào log proxy).
 */
@Injectable()
export class EmbeddingClient {
  private readonly apiKey: string | null;
  readonly model: string;
  private readonly baseUrl: string;
  readonly dimensions: number;
  /** Ghi đè được trong test. */
  fetchFn: typeof fetch = (...args) => fetch(...args);

  constructor(config: ConfigService) {
    this.apiKey = config.get<string | null>('ai.embedding.apiKey') ?? null;
    this.model = config.get<string>('ai.embedding.model') ?? 'gemini-embedding-001';
    this.baseUrl = config.get<string>('ai.embedding.baseUrl') ?? 'https://generativelanguage.googleapis.com/v1beta';
    this.dimensions = config.get<number>('ai.embedding.dimensions') ?? 768;
  }

  get configured(): boolean {
    return this.apiKey !== null;
  }

  async embedOne(text: string, task: EmbeddingTask): Promise<number[]> {
    const [vector] = await this.embed([text], task);
    return vector;
  }

  async embed(texts: string[], task: EmbeddingTask): Promise<number[][]> {
    if (!this.apiKey) throw new ServiceUnavailableException('Chưa cấu hình AI_EMBEDDING_API_KEY');
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      vectors.push(...(await this.embedBatch(texts.slice(i, i + BATCH_SIZE), task, this.apiKey)));
    }
    return vectors;
  }

  private async embedBatch(texts: string[], task: EmbeddingTask, apiKey: string): Promise<number[][]> {
    const model = `models/${this.model}`;
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/${model}:batchEmbedContents`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model,
            content: { parts: [{ text }] },
            taskType: task,
            outputDimensionality: this.dimensions,
          })),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new EmbeddingError(`Không kết nối được API embedding: ${(error as Error).name}`);
    }
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).replaceAll(apiKey, '***').slice(0, 200);
      throw new EmbeddingError(`API embedding trả lỗi ${response.status}: ${detail}`);
    }
    const body = (await response.json()) as BatchEmbedResponse;
    const vectors = (body.embeddings ?? []).map((embedding) => embedding.values ?? []);
    if (vectors.length !== texts.length || vectors.some((vector) => vector.length === 0)) {
      throw new EmbeddingError('API embedding trả về thiếu vector');
    }
    return vectors;
  }
}
