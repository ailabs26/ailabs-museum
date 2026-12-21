import { Injectable } from '@nestjs/common';
import { AiProviderKind } from '../entities/ai-provider.entity';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Thông số gọi một nhà cung cấp (đã giải mã khóa). */
export interface LlmTarget {
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  apiKey: string | null;
  temperature: number;
  maxTokens: number;
}

export interface ChatResult {
  text: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}

/** Lỗi khi gọi nhà cung cấp LLM; thông điệp đã lược bỏ khóa. */
export class LlmError extends Error {}

const TIMEOUT_MS = 30_000;

interface ChatCompletionResponse {
  choices?: { message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

/** Bỏ `/` thừa và `/chat/completions` nếu quản trị viên dán cả đường dẫn đầy đủ. */
export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
}

/**
 * Gọi chat completion kiểu OpenAI — chuẩn chung của Google AI Studio (endpoint `/v1beta/openai`),
 * OpenRouter, OpenAI, Groq, DeepSeek, Ollama và phần lớn nhà cung cấp khác.
 */
@Injectable()
export class LlmClient {
  /** Ghi đè được trong test. */
  fetchFn: typeof fetch = (...args) => fetch(...args);
  now: () => number = Date.now;

  async chat(target: LlmTarget, messages: ChatMessage[]): Promise<ChatResult> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (target.apiKey) headers.authorization = `Bearer ${target.apiKey}`;
    if (target.kind === AiProviderKind.OPENROUTER) headers['x-title'] = 'Aura Museum';

    const started = this.now();
    let response: Response;
    try {
      response = await this.fetchFn(`${normalizeBaseUrl(target.baseUrl)}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: target.model,
          messages,
          temperature: target.temperature,
          max_tokens: target.maxTokens,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'error',
      });
    } catch (error) {
      const name = (error as Error).name;
      throw new LlmError(name === 'TimeoutError' ? 'Nhà cung cấp không phản hồi sau 30 giây' : `Không kết nối được nhà cung cấp (${name})`);
    }
    if (!response.ok) {
      let detail = await response.text().catch(() => '');
      if (target.apiKey) detail = detail.replaceAll(target.apiKey, '***');
      throw new LlmError(`Nhà cung cấp trả lỗi ${response.status}: ${detail.replace(/\s+/g, ' ').slice(0, 200)}`);
    }
    const body = (await response.json().catch(() => ({}))) as ChatCompletionResponse;
    const text = body.choices?.[0]?.message?.content?.trim();
    if (!text) throw new LlmError('Nhà cung cấp trả về câu trả lời rỗng');
    return {
      text,
      promptTokens: body.usage?.prompt_tokens ?? 0,
      completionTokens: body.usage?.completion_tokens ?? 0,
      latencyMs: this.now() - started,
    };
  }
}
