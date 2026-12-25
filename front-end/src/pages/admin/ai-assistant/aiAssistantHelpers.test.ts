import { describe, expect, it } from 'vitest';
import { AI_PROVIDER_PRESETS, type AiProvider } from '@/services/ai.service';
import {
  buildProviderInput,
  buildQuestionFilters,
  calcAnsweredRate,
  createProviderFormValues,
  formatDateTime,
  formatLatencySeconds,
  formatTodayCallsSubtitle,
  getProviderPresetPatch,
  PROVIDER_FORM_VALIDATORS,
  sumIndexChunks,
} from './aiAssistantHelpers';

function makeProvider(overrides: Partial<AiProvider> = {}): AiProvider {
  return {
    id: 'p-1',
    name: 'Gemini Prod',
    kind: 'google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    hasApiKey: true,
    apiKeyLast4: '9876',
    temperature: 0.4,
    maxTokens: 1024,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

describe('aiAssistantHelpers', () => {
  it('formats dates, latency seconds, answered rate, and today call subtitle', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime(undefined)).toBe('—');
    expect(formatDateTime('2026-03-15T08:30:00Z')).not.toBe('—');

    expect(calcAnsweredRate(undefined)).toBe(0);
    expect(calcAnsweredRate({ total: 0, answered: 0 })).toBe(0);
    expect(calcAnsweredRate({ total: 3, answered: 2 })).toBe(67);

    expect(formatLatencySeconds(1234)).toBe('1.2s');
    expect(formatTodayCallsSubtitle(undefined)).toBeUndefined();
    expect(formatTodayCallsSubtitle({ llmCalls: 12, dailyLimit: 0 })).toBe('Hôm nay gọi LLM 12');
    expect(formatTodayCallsSubtitle({ llmCalls: 12, dailyLimit: 100 })).toBe('Hôm nay gọi LLM 12 / 100');
  });

  it('initializes provider form from default preset or existing provider', () => {
    const fresh = createProviderFormValues(null);
    expect(fresh).toMatchObject({
      name: AI_PROVIDER_PRESETS[0].label,
      kind: AI_PROVIDER_PRESETS[0].kind,
      baseUrl: AI_PROVIDER_PRESETS[0].baseUrl,
      model: AI_PROVIDER_PRESETS[0].model,
      apiKey: '',
      clearKey: false,
      temperature: 0.3,
      maxTokens: 800,
    });

    const edited = createProviderFormValues(makeProvider());
    expect(edited).toMatchObject({
      name: 'Gemini Prod',
      model: 'gemini-2.5-flash',
      temperature: 0.4,
      maxTokens: 1024,
      apiKey: '',
      clearKey: false,
    });
  });

  it('validates provider fields and applies preset patch preserving custom name while editing', () => {
    expect(PROVIDER_FORM_VALIDATORS.name('   ')).toBe('Nhập tên');
    expect(PROVIDER_FORM_VALIDATORS.name('OpenAI')).toBeNull();
    expect(PROVIDER_FORM_VALIDATORS.baseUrl('ftp://bad')).toContain('http:// hoặc https://');
    expect(PROVIDER_FORM_VALIDATORS.baseUrl('https://api.openai.com/v1')).toBeNull();
    expect(PROVIDER_FORM_VALIDATORS.model('')).toBe('Nhập tên model');

    expect(getProviderPresetPatch('unknown', false)).toBeNull();
    expect(getProviderPresetPatch('openai', false)).toEqual({
      kind: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      name: 'OpenAI',
    });
    expect(getProviderPresetPatch('openai', true)).toEqual({
      kind: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
    });
  });

  it('handles keep, replace, and clear API key semantics when building provider input', () => {
    const base = createProviderFormValues(makeProvider());
    base.name = '  My Provider  ';
    base.baseUrl = ' https://api.example.com/v1 ';
    base.model = ' model-x ';

    // Giữ khóa cũ khi sửa và bỏ trống apiKey + không bật clearKey
    const keepKey = buildProviderInput(base, true);
    expect('apiKey' in keepKey).toBe(false);

    // Xóa khóa đang lưu khi sửa và bật clearKey
    const clearKey = buildProviderInput({ ...base, clearKey: true }, true);
    expect(clearKey.apiKey).toBe('');

    // Tạo mới có bật clearKey vẫn không gửi apiKey rỗng
    const createNoKey = buildProviderInput({ ...base, clearKey: true }, false);
    expect('apiKey' in createNoKey).toBe(false);

    // Nhập khóa mới luôn ưu tiên hơn clearKey
    const replaceKey = buildProviderInput({ ...base, apiKey: '  sk-new  ', clearKey: true }, true);
    expect(replaceKey.apiKey).toBe('sk-new');
    expect(replaceKey.name).toBe('My Provider');
    expect(replaceKey.baseUrl).toBe('https://api.example.com/v1');
    expect(replaceKey.model).toBe('model-x');
  });

  it('sums index chunks and builds trimmed question filters', () => {
    expect(sumIndexChunks(undefined)).toBe(0);
    expect(
      sumIndexChunks([
        { sourceType: 'exhibit', sources: 10, chunks: 42, updatedAt: null },
        { sourceType: 'post', sources: 5, chunks: 18, updatedAt: null },
      ]),
    ).toBe(60);

    expect(buildQuestionFilters(null, '   ')).toEqual({ status: undefined, q: undefined });
    expect(buildQuestionFilters('no_context', '  trống đồng  ')).toEqual({
      status: 'no_context',
      q: 'trống đồng',
    });
  });
});
