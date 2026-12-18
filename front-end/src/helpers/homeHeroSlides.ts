import { responsiveFields, type ResponsiveSource } from '@/shared/components/media/responsive-image';
import { localizedAltText, localizeExhibit, localizeRoom } from './localizeExhibit';
import type { RoomDetail } from '@/validations/roomSchema';

export type HomeHeroSlide = {
  key: string;
  roomSlug: string;
  /** Tên phòng (đã dịch) — dùng làm "thể loại" của ảnh trên dải trưng bày. */
  roomName: string;
  exhibitId: string;
  name: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  /** Ảnh thu nhỏ của ảnh hero; chỉ có khi back-end đã sinh. */
  imageResponsive?: ResponsiveSource;
  detailHref: string;
  shape: RoomDetail['exhibits'][number]['placeholderShape'];
  color: string;
};

function roomSlides(room: RoomDetail, locale: string): HomeHeroSlide[] {
  return [...room.exhibits]
    .sort((left, right) => left.displayOrder - right.displayOrder || left.id.localeCompare(right.id))
    .filter((exhibit) => !!exhibit.image?.url)
    .map((exhibit) => {
      const localized = localizeExhibit(exhibit, locale);
      const image = exhibit.image!;
      const responsive = responsiveFields(image);
      return {
        key: `${room.id}:${exhibit.id}`,
        roomSlug: room.slug,
        roomName: localizeRoom(room, locale).name,
        exhibitId: exhibit.id,
        name: localized.name,
        description: localized.description,
        imageUrl: image.url,
        imageAlt: localizedAltText(image.altText, locale, localized.name),
        ...(responsive.width ? { imageResponsive: responsive } : {}),
        detailHref: `/collection/${encodeURIComponent(room.slug)}/exhibits/${encodeURIComponent(exhibit.id)}`,
        shape: exhibit.placeholderShape,
        color: exhibit.placeholderColor,
      };
    });
}

export function selectHomeHeroSlides(rooms: readonly RoomDetail[], locale: string): HomeHeroSlide[] {
  return rooms.flatMap((room) => roomSlides(room, locale)).slice(0, 5);
}

/**
 * Dải trưng bày trang chủ: lấy ảnh xen kẽ từng phòng (phòng 1, phòng 2, … rồi quay lại) để mỗi lượt trượt là một
 * thể loại khác nhau, giữ thứ tự trưng bày trong từng phòng.
 */
export function mixHomeHeroSlides(rooms: readonly RoomDetail[], locale: string, limit = 9): HomeHeroSlide[] {
  const perRoom = rooms.map((room) => roomSlides(room, locale));
  const mixed: HomeHeroSlide[] = [];
  for (let round = 0; mixed.length < limit && perRoom.some((list) => round < list.length); round += 1) {
    for (const list of perRoom) if (round < list.length && mixed.length < limit) mixed.push(list[round]);
  }
  return mixed;
}
