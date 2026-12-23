import type { PublicRoomExhibitPayload, PublicRoomPayload } from '@/features/scene3d/museumTypes';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';

export type HomeExhibit = { roomSlug: string; exhibit: PublicRoomExhibitPayload };
export type HomeSelection = {
  rooms: readonly PublicRoomSummary[];
  firstRoom: PublicRoomSummary | undefined;
  featured: readonly HomeExhibit[];
  hero: HomeExhibit | undefined;
  audio: HomeExhibit | undefined;
};

export function matchesHomeRoom(room: PublicRoomSummary, detail: PublicRoomPayload | undefined): detail is PublicRoomPayload {
  return detail?.id === room.id && detail.slug === room.slug;
}

export function selectHomeContent(
  rooms: readonly PublicRoomSummary[] | undefined,
  detail: PublicRoomPayload | undefined,
): HomeSelection {
  const previews = rooms?.slice(0, 2) ?? [];
  const firstRoom = previews[0];
  const featured = firstRoom && matchesHomeRoom(firstRoom, detail)
    ? [...detail.exhibits]
        .sort((a, b) => a.displayOrder - b.displayOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .slice(0, 3)
        .map((exhibit) => ({ roomSlug: firstRoom.slug, exhibit }))
    : [];

  return {
    rooms: previews,
    firstRoom,
    featured,
    hero: featured.find(({ exhibit }) => exhibit.image?.url.trim()),
    audio: featured.find(({ exhibit }) => exhibit.audio?.vi?.audio.url.trim() || exhibit.audio?.en?.audio.url.trim()),
  };
}
