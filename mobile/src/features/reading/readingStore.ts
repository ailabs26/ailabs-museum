import type { TextStyle } from 'react-native';
import { createPersistedStore } from '@/core/storage/persistedStore';

export interface ReadingSettings { enabled: boolean; fontScale: number }
export const READING_SCALES = [1, 1.15, 1.3, 1.5] as const;
const DEFAULT: ReadingSettings = { enabled: false, fontScale: 1 };

const store = createPersistedStore<ReadingSettings>('aura:visitor:reading:v1', DEFAULT, (value) => {
  const input = (value ?? {}) as Partial<ReadingSettings>;
  return {
    enabled: input.enabled === true,
    fontScale: READING_SCALES.find((scale) => scale === input.fontScale) ?? 1,
  };
});

export const useReading = (): ReadingSettings => store.useStore().value;
export const setReadingEnabled = (enabled: boolean) => store.update((current) => ({ ...current, enabled }));
/** Tăng (1) hoặc giảm (-1) một nấc cỡ chữ. */
export const stepReadingScale = (direction: 1 | -1) => store.update((current) => {
  const index = READING_SCALES.findIndex((scale) => scale === current.fontScale) + direction;
  return { ...current, fontScale: READING_SCALES[Math.max(0, Math.min(index, READING_SCALES.length - 1))]! };
});
export const resetReading = () => store.update(() => DEFAULT);

/** Cỡ chữ nội dung dài: mặc định 16/26, chế độ đọc lớn hơn và thoáng dòng hơn, nhân cỡ khách chọn. */
export function readingText({ enabled, fontScale }: ReadingSettings): TextStyle {
  const size = (enabled ? 19 : 16) * (enabled ? fontScale : 1);
  return { fontSize: size, lineHeight: Math.round(size * (enabled ? 1.68 : 1.625)) };
}
