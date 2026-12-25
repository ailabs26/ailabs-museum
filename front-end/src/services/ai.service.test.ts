import { isValidElement, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { http } from '@/core/api/http-client';
import { renderAnswer, scopeOf } from '@/layouts/AskAssistant';
import { AI_PROVIDER_PRESETS, aiService } from './ai.service';
import { envelope, failure, stubHttp } from './stubHttp.testHelper';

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

describe('aiService — nhà cung cấp, báo cáo và hỏi đáp', () => {
  let stub: ReturnType<typeof stubHttp> | undefined;
  afterEach(() => stub?.restore());

  it('sửa nhà cung cấp: vắng apiKey thì không gửi trường (giữ khóa cũ), chuỗi rỗng thì gửi để xóa khóa', async () => {
    stub = stubHttp(() => ({ body: envelope({ id: 'p1' }) }));
    await aiService.updateProvider('p1', { name: 'Gemini', apiKey: undefined });
    await aiService.updateProvider('p1', { apiKey: '' });
    expect(stub.seen.map((request) => request.body)).toEqual([{ name: 'Gemini' }, { apiKey: '' }]);
    expect(stub.seen[0]).toMatchObject({ method: 'PATCH', url: '/ai/providers/p1' });
  });

  it('kích hoạt, kiểm tra và xóa nhà cung cấp trỏ đúng endpoint', async () => {
    stub = stubHttp(() => ({ body: envelope(null) }));
    await aiService.activateProvider('p1');
    await aiService.testProvider('p1');
    await aiService.deleteProvider('p1');
    expect(stub.seen.map((request) => `${request.method} ${request.url}`)).toEqual([
      'POST /ai/providers/p1/activate', 'POST /ai/providers/p1/test', 'DELETE /ai/providers/p1',
    ]);
  });

  it('dựng lại chỉ mục chờ tới 5 phút thay vì timeout 20 giây mặc định', async () => {
    stub = stubHttp(() => ({ body: envelope({ sources: 1 }) }));
    await aiService.rebuildIndex();
    expect(stub.seen[0]).toMatchObject({ method: 'POST', url: '/ai/index/rebuild', config: { timeout: 300_000 } });
  });

  it('báo cáo JSON chứa đúng dữ liệu máy chủ trả và đọc lại được', async () => {
    const report = { totals: { total: 3 }, note: 'Tiếng Việt' };
    stub = stubHttp(() => ({ body: envelope(report) }));
    const { blob, filename } = await aiService.exportReport(30);
    expect(stub.seen[0]).toMatchObject({ url: '/ai/report', params: { days: 30 } });
    expect([blob.type, JSON.parse(await blob.text())]).toEqual(['application/json', report]);
    expect(filename).toMatch(/^ai-report-\d{4}-\d{2}-\d{2}\.json$/);
  });

  it('tên file báo cáo theo ngày Việt Nam, kể cả lúc rạng sáng khi giờ UTC còn là hôm trước', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T18:30:00Z') }); // 01:30 ngày 26/12 ở Việt Nam
    try {
      stub = stubHttp(() => ({ body: envelope({}) }));
      expect((await aiService.exportReport(7)).filename).toBe('ai-report-2026-12-26.json');
    } finally {
      vi.useRealTimers();
    }
  });

  it('xuất thống kê: thiếu header tên file thì dùng tên mặc định', async () => {
    stub = stubHttp(() => ({ body: new Blob(['a']) }));
    expect((await aiService.exportStats(7)).filename).toBe('ai-stats.csv');
    expect(stub.seen[0]).toMatchObject({ url: '/ai/stats/export', params: { days: 7 }, config: { responseType: 'blob' } });
  });

  it('khách hỏi quá giới hạn → lỗi 429 kèm thông điệp, phạm vi hỏi được gửi đi', async () => {
    const input = { question: 'Trống đồng?', locale: 'vi', scope: { type: 'exhibit' as const, id: 'e1' } };
    stub = stubHttp(() => failure(429, 'Bạn hỏi quá nhanh'));
    await expect(aiService.ask(input)).rejects.toMatchObject({ status: 429, message: 'Bạn hỏi quá nhanh' });
    expect(stub.seen[0]).toMatchObject({ url: '/public/ai/ask', body: input });
  });
});
