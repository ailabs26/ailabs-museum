import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { StaticRouter } from 'react-router-dom/server';
import { describe, expect, it } from 'vitest';
import type { AiQuestionRow } from '@/services/ai.service';
import { buildQuestionColumns, QuestionDetailContent } from './QuestionsTab';

function makeQuestion(overrides: Partial<AiQuestionRow> = {}): AiQuestionRow {
  return {
    id: 'q-1',
    question: 'Trống đồng Đông Sơn có niên đại khi nào?',
    answer: 'Trống đồng Đông Sơn thuộc thời kỳ văn hóa Đông Sơn.',
    sources: [
      { type: 'exhibit', id: 'ex-1', title: 'Trống đồng Ngọc Lũ', url: '/exhibit/ex-1', score: 0.8768 },
    ],
    status: 'answered',
    providerName: 'Google AI Studio',
    model: 'gemini-2.5-flash',
    promptTokens: 320,
    completionTokens: 80,
    latencyMs: 1460,
    topScore: 0.8768,
    locale: 'vi',
    scopeType: 'exhibit',
    scopeId: 'ex-1',
    error: null,
    createdAt: '2026-03-01T10:00:00Z',
    ...overrides,
  };
}

describe('QuestionsTab helpers & QuestionDetailContent', () => {
  it('defines expected question columns and formats zero tokens/latency as em dash', () => {
    const columns = buildQuestionColumns();
    expect(columns.map((c) => c.key)).toEqual(['time', 'question', 'status', 'locale', 'tokens', 'latency']);

    const byKey = Object.fromEntries(columns.map((c) => [c.key, c]));
    const answered = makeQuestion();
    expect(byKey.locale.render?.(answered)).toBe('VI');
    expect(byKey.tokens.render?.(answered)).toBe(400);
    expect(byKey.latency.render?.(answered)).toBe('1.5s');

    const emptyMetrics = makeQuestion({ promptTokens: 0, completionTokens: 0, latencyMs: 0, locale: 'en' });
    expect(byKey.locale.render?.(emptyMetrics)).toBe('EN');
    expect(byKey.tokens.render?.(emptyMetrics)).toBe('—');
    expect(byKey.latency.render?.(emptyMetrics)).toBe('—');
  });

  it('renders answer, numbered sources with scores, and metadata in QuestionDetailContent', () => {
    const html = renderToStaticMarkup(
      createElement(
        StaticRouter,
        { location: '/admin/ai-assistant' },
        createElement(
          MantineProvider,
          null,
          createElement(QuestionDetailContent, { detail: makeQuestion() }),
        ),
      ),
    );
    expect(html).toContain('Đã trả lời');
    expect(html).toContain('Trống đồng Đông Sơn có niên đại khi nào?');
    expect(html).toContain('Trống đồng Ngọc Lũ');
    expect(html).toContain('0.877');
    expect(html).toContain('gemini-2.5-flash');
    expect(html).toContain('320 vào · 80 ra');
    expect(html).toContain('exhibit · ex-1');

    const errHtml = renderToStaticMarkup(
      createElement(
        StaticRouter,
        { location: '/admin/ai-assistant' },
        createElement(
          MantineProvider,
          null,
          createElement(QuestionDetailContent, {
            detail: makeQuestion({ status: 'error', answer: null, sources: [], error: 'HTTP 502', scopeType: null, scopeId: null, topScore: null }),
          }),
        ),
      ),
    );
    expect(errHtml).toContain('Lỗi nhà cung cấp');
    expect(errHtml).toContain('HTTP 502');
  });
});
