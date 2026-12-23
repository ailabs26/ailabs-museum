import type { AppLocale } from '@/core/i18n/locales';
import { localizeExhibit } from '@/features/catalogue/localizeContent';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import type { ExhibitRef } from './savedStore';

/** Ảnh chụp tối thiểu của hiện vật để lưu/ghi lịch sử: tên theo ngôn ngữ đang dùng + ảnh đại diện. */
export function toExhibitRef(exhibit: PublicRoomExhibitPayload, roomSlug: string, locale: AppLocale): ExhibitRef {
  const { name } = localizeExhibit(exhibit, locale);
  const imageUrl = exhibit.image?.url?.trim();
  return imageUrl ? { exhibitId: exhibit.id, roomSlug, name, imageUrl } : { exhibitId: exhibit.id, roomSlug, name };
}
