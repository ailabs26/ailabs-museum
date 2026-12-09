import { z } from 'zod';
import { http } from '@/core/api/http-client';
import type { AppLocale } from './locales';

/** Chuỗi UI theo key từ CMS — cùng endpoint web dùng (`GET /public/translations?locale=`). */
export type UiStrings = Readonly<Record<string, string>>;

const uiStringsSchema = z.record(z.string());

export const translationsQueryKey = (locale: AppLocale) => ['public-translations', locale] as const;

/**
 * Loader chuỗi UI (MOB-E10-01). Bỏ qua giá trị không phải chuỗi thay vì vứt cả bộ dịch, để một
 * bản ghi CMS lỗi không làm cả app quay về chữ dự phòng.
 */
export async function fetchUiStrings(locale: AppLocale, signal?: AbortSignal): Promise<UiStrings> {
  const data = await http.get<unknown>('/public/translations', { params: { locale }, signal });
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const entries = Object.entries(data).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim().length > 0,
  );
  return uiStringsSchema.parse(Object.fromEntries(entries));
}
