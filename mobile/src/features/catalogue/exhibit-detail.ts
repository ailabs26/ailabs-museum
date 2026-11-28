import { useMemo } from 'react';
import { useRoomQuery } from './room-queries';
import type { PublicExhibitImage, PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

/** Tìm hiện vật theo id trong payload phòng đã tải. */
export function findExhibit(
  exhibits: readonly PublicRoomExhibitPayload[] | undefined,
  exhibitId: string | undefined,
): PublicRoomExhibitPayload | undefined {
  if (!exhibits || !exhibitId) return undefined;
  return exhibits.find((item) => item.id === exhibitId);
}

/** Alt text ưu tiên bản đã localize, rồi tiếng Việt, rồi tiếng Anh; rỗng khi không có. */
export function resolveAltText(image: PublicExhibitImage | null | undefined): string {
  if (!image) return '';
  return image.localizedAltText ?? image.altText?.vi ?? image.altText?.en ?? '';
}

/**
 * Chi tiết hiện vật lấy từ query phòng đã cache (MOB-E5-01) — không gọi API riêng,
 * tái dùng cache của `useRoomQuery` (MOB-E3-02) nên xem lại được khi offline.
 */
export function useExhibit(slug: string | undefined, exhibitId: string | undefined) {
  const query = useRoomQuery(slug);
  const exhibit = useMemo(
    () => findExhibit(query.data?.exhibits, exhibitId),
    [query.data, exhibitId],
  );
  return { query, exhibit };
}
