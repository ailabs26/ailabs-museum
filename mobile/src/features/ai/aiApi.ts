import { z } from 'zod';
import { ApiException } from '@/core/api/api-error';
import { http } from '@/core/api/http-client';

const answerSchema = z.object({
  status: z.enum(['answered', 'no_context', 'limited', 'disabled', 'error']),
  answer: z.string().nullable(),
  sources: z.array(z.object({ type: z.enum(['exhibit', 'post']), id: z.string(), title: z.string(), url: z.string() })).catch([]),
});
export type AiAnswer = z.infer<typeof answerSchema>;
/** Trang khách đang xem: `id` là UUID hiện vật hoặc slug bài viết. */
export interface AiScope { type: 'exhibit' | 'post'; id: string }

export const aiApi = {
  status: (signal?: AbortSignal) => http.get<{ enabled: boolean }>('/public/ai/status', { signal }),
  async ask(question: string, locale: string, scope?: AiScope): Promise<AiAnswer> {
    // Mô hình có thể trả lời lâu hơn hạn chờ mặc định của app.
    const result = answerSchema.safeParse(await http.post<unknown>('/public/ai/ask', { question, locale, scope }, { timeout: 60_000 }));
    if (!result.success) throw new ApiException('Dữ liệu trợ lý từ API không hợp lệ.', 502);
    return result.data;
  },
};
