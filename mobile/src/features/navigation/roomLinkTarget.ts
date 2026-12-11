import type { PublicRoomPayload } from '@/features/scene3d/museumTypes';
import type { parseRoomIntent } from './deepLinkParams';

export type ValidRoomIntent = Extract<ReturnType<typeof parseRoomIntent>, { kind: 'valid' }>;

export function resolveRoomTarget(
  intent: ValidRoomIntent,
  room: Pick<PublicRoomPayload, 'id' | 'slug' | 'exhibits'>,
): { exhibitId?: string; hotspotId?: string; invalidTarget: boolean } {
  if (room.slug !== intent.slug) return { invalidTarget: true };
  if (!intent.exhibitId) return { invalidTarget: intent.invalidTarget || Boolean(intent.hotspotId) };
  const exhibit = room.exhibits.find((item) => item.id === intent.exhibitId && item.roomId === room.id);
  if (!exhibit) return { invalidTarget: true };
  const hotspotId = exhibit.hotspots?.find((item) => item.id === intent.hotspotId)?.id;

  return {
    exhibitId: exhibit.id,
    ...(hotspotId ? { hotspotId } : {}),
    invalidTarget: intent.invalidTarget || Boolean(intent.hotspotId && !hotspotId),
  };
}
