import { useMemo } from 'react';
import { useRoomQuery } from './room-queries';
import type { AppLocale } from '@/core/i18n/locales';
import type { PublicExhibitImage, PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

/** Tìm hiện vật theo id trong payload phòng đã tải. */
export function findExhibit(
  exhibits: readonly PublicRoomExhibitPayload[] | undefined,
  exhibitId: string | undefined,
): PublicRoomExhibitPayload | undefined {
  if (!exhibits || !exhibitId) return undefined;
  return exhibits.find((item) => item.id === exhibitId);
}

/** Giữ mô tả ảnh đã xuất bản, kể cả khi ảnh chỉ có bản tiếng Anh. */
export function resolveAltText(
  image: PublicExhibitImage | null | undefined,
  locale: AppLocale = 'vi',
  fallback = '',
): string {
  if (!image) return '';
  const translation = locale === 'vi' || locale === 'en' ? image.altText?.[locale] : undefined;
  return [translation, image.altText?.vi, image.altText?.en].find((text) => text?.trim()) ?? fallback;
}

/**
 * Chi tiết hiện vật lấy từ query phòng đã cache (MOB-E5-01) — không gọi API riêng,
 * tái dùng cache của `useRoomQuery` (MOB-E3-02) nên xem lại được khi offline.
 */
export function useExhibit(slug: string | undefined, exhibitId: string | undefined, options?: Parameters<typeof useRoomQuery>[1]) {
  const query = useRoomQuery(slug, options);
  const exhibit = useMemo(
    () => findExhibit(query.data?.exhibits, exhibitId),
    [query.data, exhibitId],
  );
  return { query, exhibit };
}
