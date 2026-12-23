
import { z } from 'zod';
import { ApiException } from '@/core/api/api-error';
import { http } from '@/core/api/http-client';
import type { AppLocale } from '@/core/i18n/locales';

const PAGE_SIZE = 12;
const imageSchema = z.object({
  id: z.string().uuid(),
  url: z.string().url().refine((url) => /^https?:\/\//i.test(url)),
  altText: z.object({ vi: z.string().nullish(), en: z.string().nullish() }).nullish(),
  localizedAltText: z.string().nullish(),
});
const resultSchema = z.object({
  id: z.string().uuid(),
  roomId: z.string().uuid(),
  name: z.string().refine((name) => name.trim().length > 0),
  description: z.string(),
  image: z.unknown().transform((image) => {
    const parsed = imageSchema.safeParse(image);
    return parsed.success ? parsed.data : null;
  }),
});
const responseSchema = z.object({
  success: z.literal(true),
  data: z.array(resultSchema).max(PAGE_SIZE),
  meta: z.object({
    page: z.number().int().positive(),
    pageSize: z.literal(PAGE_SIZE),
    total: z.number().int().nonnegative(),
  }),
});

export type SearchParams = { q: string; roomId: string | null; locale: AppLocale };
export type SearchItem = z.infer<typeof resultSchema>;
export type SearchPage = { items: SearchItem[]; page: number; pageSize: number; total: number };

export async function searchExhibits(
  { q, roomId, locale }: SearchParams,
  page: number,
  signal?: AbortSignal,
): Promise<SearchPage> {
  const { data } = await http.raw.get<unknown>('/rooms/search', {
    params: { q, ...(roomId ? { roomId } : {}), lang: locale, page, pageSize: PAGE_SIZE },
    signal,
  });
  const parsed = responseSchema.safeParse(data);
  if (!parsed.success || parsed.data.meta.page !== page ||
      (roomId && parsed.data.data.some((item) => item.roomId.toLowerCase() !== roomId.toLowerCase()))) {
    throw new ApiException('Phản hồi tìm kiếm không hợp lệ', 502);
  }
  return { items: parsed.data.data, ...parsed.data.meta };
}
