import { useMutation } from '@tanstack/react-query';
import { saveBlob } from '@/helpers/saveBlob';
import {
  AI_PROVIDER_PRESETS,
  type AiAnswerStatus,
  type AiIndexStatus,
  type AiProvider,
  type AiProviderInput,
  type AiProviderKind,
  type AiStats,
} from '@/services/ai.service';
import { notify } from '@/shared/components/feedback/notify';

export const STATUS_LABEL: Record<AiAnswerStatus, { label: string; color: string }> = {
  answered: { label: 'Đã trả lời', color: 'teal' },
  no_context: { label: 'Không có thông tin', color: 'yellow' },
  error: { label: 'Lỗi nhà cung cấp', color: 'red' },
  limited: { label: 'Vượt trần/ngày', color: 'orange' },
  disabled: { label: 'Trợ lý tắt', color: 'gray' },
};

export const KIND_LABEL = new Map(AI_PROVIDER_PRESETS.map((preset) => [preset.kind, preset.label]));

export const viNumber = new Intl.NumberFormat('vi-VN');

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function useExport<T>(fn: (arg: T) => Promise<{ blob: Blob; filename: string }>) {
  return useMutation({
    mutationFn: fn,
    onSuccess: ({ blob, filename }) => saveBlob(blob, filename),
    onError: (error: Error) => notify.error(error.message),
  });
}

export function calcAnsweredRate(totals?: Pick<AiStats['totals'], 'total' | 'answered'>): number {
  return totals && totals.total ? Math.round((totals.answered / totals.total) * 100) : 0;
}

export function formatLatencySeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatTodayCallsSubtitle(today?: AiStats['today']): string | undefined {
  if (!today) return undefined;
  return `Hôm nay gọi LLM ${today.llmCalls}${today.dailyLimit ? ` / ${today.dailyLimit}` : ''}`;
}

export interface ProviderFormValues {
  name: string;
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  apiKey: string;
  clearKey: boolean;
  temperature: number;
  maxTokens: number;
}

export function createProviderFormValues(editing: AiProvider | null): ProviderFormValues {
  const initial = editing ?? AI_PROVIDER_PRESETS[0];
  return {
    name: editing?.name ?? AI_PROVIDER_PRESETS[0].label,
    kind: initial.kind as AiProviderKind,
    baseUrl: initial.baseUrl,
    model: initial.model,
    apiKey: '',
    clearKey: false,
    temperature: editing?.temperature ?? 0.3,
    maxTokens: editing?.maxTokens ?? 800,
  };
}

export const PROVIDER_FORM_VALIDATORS = {
  name: (value: string) => (value.trim() ? null : 'Nhập tên'),
  baseUrl: (value: string) =>
    /^https?:\/\/\S+$/.test(value.trim()) ? null : 'Base URL bắt đầu bằng http:// hoặc https://',
  model: (value: string) => (value.trim() ? null : 'Nhập tên model'),
};

export function buildProviderInput(values: ProviderFormValues, isEditing: boolean): AiProviderInput {
  const input: AiProviderInput = {
    name: values.name.trim(),
    kind: values.kind,
    baseUrl: values.baseUrl.trim(),
    model: values.model.trim(),
    temperature: values.temperature,
    maxTokens: values.maxTokens,
  };
  if (values.apiKey.trim()) input.apiKey = values.apiKey.trim();
  else if (isEditing && values.clearKey) input.apiKey = '';
  return input;
}

export function getProviderPresetPatch(
  kind: string | null,
  isEditing: boolean,
): Partial<ProviderFormValues> | null {
  const next = AI_PROVIDER_PRESETS.find((item) => item.kind === kind);
  if (!next) return null;
  return {
    kind: next.kind,
    baseUrl: next.baseUrl,
    model: next.model,
    ...(isEditing ? {} : { name: next.label }),
  };
}

export function sumIndexChunks(summary?: AiIndexStatus['summary']): number {
  return summary?.reduce((sum, row) => sum + row.chunks, 0) ?? 0;
}

export function buildQuestionFilters(
  status: AiAnswerStatus | null,
  search: string,
): { status?: AiAnswerStatus; q?: string } {
  return {
    status: status ?? undefined,
    q: search.trim() || undefined,
  };
}
