import { http } from '@/core/api/http-client';
import type { Page } from '@/core/api/api-response';
import { filenameFromDisposition } from '@/helpers/saveBlob';

export type AiAnswerStatus = 'answered' | 'no_context' | 'error' | 'limited' | 'disabled';
export type AiSourceType = 'exhibit' | 'post';
export type AiProviderKind = 'google' | 'openrouter' | 'openai' | 'groq' | 'deepseek' | 'ollama' | 'custom';

export interface AiSource {
  type: AiSourceType;
  id: string;
  title: string;
  url: string;
}

export interface AskAiInput {
  question: string;
  locale: string;
  scope?: { type: AiSourceType; id: string };
}

export interface AskAiResult {
  status: AiAnswerStatus;
  answer: string | null;
  sources: AiSource[];
}

export interface AiProvider {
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
  createdAt: string;
  updatedAt: string;
}

export interface AiProviderInput {
  name: string;
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  /** Vắng = giữ khóa cũ (khi sửa); chuỗi rỗng = xóa khóa. */
  apiKey?: string;
  temperature: number;
  maxTokens: number;
}

export interface AiProviderPreset {
  kind: AiProviderKind;
  label: string;
  baseUrl: string;
  model: string;
  keyHint: string;
}

/** Gợi ý điền sẵn cho từng nhà cung cấp (đều có endpoint chuẩn OpenAI `/chat/completions`). */
export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  { kind: 'google', label: 'Google AI Studio (Gemini)', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-flash-latest', keyHint: 'aistudio.google.com/apikey' },
  { kind: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash', keyHint: 'openrouter.ai/keys' },
  { kind: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', keyHint: 'platform.openai.com/api-keys' },
  { kind: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', keyHint: 'console.groq.com/keys' },
  { kind: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', keyHint: 'platform.deepseek.com/api_keys' },
  { kind: 'ollama', label: 'Ollama (máy chủ riêng)', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:7b', keyHint: 'Không cần khóa' },
  { kind: 'custom', label: 'Tùy chỉnh (chuẩn OpenAI)', baseUrl: 'https://', model: '', keyHint: 'Khóa của nhà cung cấp' },
];

export interface AiSettings {
  enabled: boolean;
  dailyLimit: number;
  topK: number;
  minScore: number;
  extraInstructions: string | null;
  updatedAt: string;
}

export type AiSettingsInput = Partial<Omit<AiSettings, 'updatedAt'>>;

export interface AiIndexStatus {
  running: boolean;
  embeddingConfigured: boolean;
  embeddingModel: string;
  lastResult: { sources: number; chunks: number; embedded: number; removed: number; durationMs: number; finishedAt: string } | null;
  lastError: string | null;
  summary: { sourceType: AiSourceType; sources: number; chunks: number; updatedAt: string | null }[];
}

export interface AiIndexResult {
  sources: number;
  chunks: number;
  embedded: number;
  removed: number;
  durationMs: number;
}

export interface AiStats {
  range: { from: string; to: string; days: number };
  totals: {
    total: number; answered: number; noContext: number; error: number; limited: number; disabled: number;
    promptTokens: number; completionTokens: number; avgLatencyMs: number; p95LatencyMs: number;
  };
  today: { llmCalls: number; dailyLimit: number };
  daily: { day: string; total: number; answered: number; noContext: number; failed: number; tokens: number }[];
  byModel: { provider: string | null; model: string; total: number; errors: number; promptTokens: number; completionTokens: number; avgLatencyMs: number }[];
  byLocale: { locale: string; total: number }[];
  topSources: { type: AiSourceType; id: string; title: string; url: string; total: number }[];
}

export interface AiQuestionRow {
  id: string;
  question: string;
  answer: string | null;
  sources: (AiSource & { score: number })[];
  status: AiAnswerStatus;
  providerName: string | null;
  model: string | null;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  topScore: number | null;
  locale: string;
  scopeType: AiSourceType | null;
  scopeId: string | null;
  error: string | null;
  createdAt: string;
}

export interface AiQuestionsParams {
  page?: number;
  pageSize?: number;
  status?: AiAnswerStatus;
  q?: string;
  from?: string;
  to?: string;
}

async function download(url: string, params: object, fallback: string): Promise<{ blob: Blob; filename: string }> {
  const res = await http.raw.get<Blob>(url, { params, responseType: 'blob' });
  return { blob: res.data, filename: filenameFromDisposition(res.headers['content-disposition'], fallback) };
}

export const aiService = {
  status(): Promise<{ enabled: boolean }> {
    return http.get('/public/ai/status');
  },
  ask(input: AskAiInput): Promise<AskAiResult> {
    return http.post('/public/ai/ask', input);
  },

  listProviders(): Promise<AiProvider[]> {
    return http.get('/ai/providers');
  },
  createProvider(input: AiProviderInput): Promise<AiProvider> {
    return http.post('/ai/providers', input);
  },
  updateProvider(id: string, input: Partial<AiProviderInput>): Promise<AiProvider> {
    return http.patch(`/ai/providers/${id}`, input);
  },
  deleteProvider(id: string): Promise<{ deleted: true }> {
    return http.delete(`/ai/providers/${id}`);
  },
  activateProvider(id: string): Promise<AiProvider> {
    return http.post(`/ai/providers/${id}/activate`);
  },
  testProvider(id: string): Promise<{ ok: boolean; latencyMs: number; reply: string | null; error: string | null }> {
    return http.post(`/ai/providers/${id}/test`);
  },

  getSettings(): Promise<AiSettings> {
    return http.get('/ai/settings');
  },
  updateSettings(input: AiSettingsInput): Promise<AiSettings> {
    return http.patch('/ai/settings', input);
  },
  indexStatus(): Promise<AiIndexStatus> {
    return http.get('/ai/index');
  },
  rebuildIndex(): Promise<AiIndexResult> {
    return http.post('/ai/index/rebuild', undefined, { timeout: 300_000 });
  },

  stats(days: number): Promise<AiStats> {
    return http.get('/ai/stats', { params: { days } });
  },
  questions(params: AiQuestionsParams): Promise<Page<AiQuestionRow>> {
    return http.getPage('/ai/questions', { params });
  },
  exportQuestions(params: Omit<AiQuestionsParams, 'page' | 'pageSize'>) {
    return download('/ai/questions/export', params, 'ai-questions.csv');
  },
  exportStats(days: number) {
    return download('/ai/stats/export', { days }, 'ai-stats.csv');
  },
  async exportReport(days: number): Promise<{ blob: Blob; filename: string }> {
    const report = await http.get<unknown>('/ai/report', { params: { days } });
    const stamp = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return { blob: new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), filename: `ai-report-${stamp}.json` };
  },
};
