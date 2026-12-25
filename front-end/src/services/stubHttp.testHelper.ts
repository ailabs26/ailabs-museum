import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { http } from '@/core/api/http-client';

export interface SeenRequest { method: string; url: string; params: unknown; body: unknown; config: InternalAxiosRequestConfig }
export interface StubReply { status?: number; body: unknown; headers?: Record<string, string> }

export const envelope = (data: unknown, meta?: unknown) => ({ success: true, data, message: null, ...(meta ? { meta } : {}) });
export const failure = (status: number, message: string, errors: unknown[] = []): StubReply =>
  ({ status, body: { success: false, data: null, message, errors } });

/**
 * Thay adapter của axios: ghi lại request thật mà service gửi, trả lời theo `answer`. Interceptor vẫn chạy thật.
 * Gắn cho cả axios mặc định vì http-client gọi `/auth/refresh` bằng `axios.post`.
 */
export function stubHttp(answer: (request: SeenRequest) => StubReply | Promise<StubReply>) {
  const original = { client: http.raw.defaults.adapter, refresh: axios.defaults.adapter };
  const seen: SeenRequest[] = [];
  const adapter = async (config: InternalAxiosRequestConfig) => {
    const request: SeenRequest = {
      method: (config.method ?? 'get').toUpperCase(), url: config.url ?? '', params: config.params, config,
      body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    };
    seen.push(request);
    const { status = 200, body, headers = {} } = await answer(request);
    const response = { status, statusText: '', data: body, headers, config };
    if (status >= 400) throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_RESPONSE', config, null, response);
    return response;
  };
  http.raw.defaults.adapter = adapter;
  axios.defaults.adapter = adapter;
  return {
    seen,
    restore: () => {
      http.raw.defaults.adapter = original.client;
      axios.defaults.adapter = original.refresh;
    },
  };
}
