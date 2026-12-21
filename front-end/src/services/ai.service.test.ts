import { isValidElement, type ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { http } from '@/core/api/http-client';
import { renderAnswer, scopeOf } from '@/layouts/AskAssistant';
import { AI_PROVIDER_PRESETS, aiService } from './ai.service';

describe('scopeOf', () => {
  it('trang hiện vật → exhibit id; trang bài viết → slug; trang khác → không phạm vi', () => {
    expect(scopeOf('/collection/phong-dong/exhibits/abc-123')).toEqual({ type: 'exhibit', id: 'abc-123' });
    expect(scopeOf('/posts/gom-chu-dau')).toEqual({ type: 'post', id: 'gom-chu-dau' });
    expect(scopeOf('/collection')).toBeUndefined();
    expect(scopeOf('/posts')).toBeUndefined();
  });
});

describe('renderAnswer', () => {
  const sources = [{ type: 'exhibit' as const, id: 'e1', title: 'Trống đồng', url: '/collection/r/exhibits/e1' }];

  it('[1] thành link tới nguồn 1; số không có nguồn giữ nguyên chữ', () => {
    const parts = renderAnswer('Trống [1] và [7].', sources, () => {});
    const links = parts.filter((part): part is ReactElement<{ to: string; children: string }> =>
      isValidElement(part) && typeof (part.props as { to?: unknown }).to === 'string');
    expect(links).toHaveLength(1);
    expect(links[0].props.to).toBe('/collection/r/exhibits/e1');
    expect(links[0].props.children).toBe('1');
    const texts = parts.map((part) => (isValidElement(part) ? (part.props as { children?: unknown }).children : part));
    expect(texts).toContain('[7]');
  });
});

describe('aiService', () => {
  const originalAdapter = http.raw.defaults.adapter;
  afterEach(() => {
    http.raw.defaults.adapter = originalAdapter;
  });

  it('preset nào cũng có base URL http(s) và loại không trùng', () => {
    expect(new Set(AI_PROVIDER_PRESETS.map((preset) => preset.kind)).size).toBe(AI_PROVIDER_PRESETS.length);
    for (const preset of AI_PROVIDER_PRESETS) expect(preset.baseUrl).toMatch(/^https?:\/\//);
  });

  it('exportQuestions tải CSV dạng blob theo bộ lọc, lấy tên file từ header', async () => {
    let seen: { url?: string; params?: unknown; responseType?: string } = {};
    http.raw.defaults.adapter = async (config) => {
      seen = { url: config.url, params: config.params, responseType: config.responseType };
      return { status: 200, statusText: '', config, data: new Blob(['a']),
        headers: { 'content-disposition': 'attachment; filename="ai-questions-20261221-1000.csv"' } };
    };
    const result = await aiService.exportQuestions({ status: 'answered' });
    expect(seen).toEqual({ url: '/ai/questions/export', params: { status: 'answered' }, responseType: 'blob' });
    expect(result.filename).toBe('ai-questions-20261221-1000.csv');
  });
});
