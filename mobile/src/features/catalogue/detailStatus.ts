import { ApiException } from '@/core/api/api-error';
import type { PublicRoomExhibitPayload, PublicRoomPayload } from '@/features/scene3d/museumTypes';

export type DetailStatus = 'loading' | 'offline' | 'error' | 'not-found' | 'ready';

export function getDetailStatus({ slug, exhibitId, query, exhibit, isRestoring, awaitingFreshData = false }: {
  slug: string | undefined;
  exhibitId: string | undefined;
  query: {
    data?: Pick<PublicRoomPayload, 'id' | 'slug'>;
    isPending: boolean;
    fetchStatus: 'idle' | 'paused' | 'fetching';
    error?: unknown;
  };
  exhibit?: Pick<PublicRoomExhibitPayload, 'id' | 'roomId'>;
  isRestoring: boolean;
  awaitingFreshData?: boolean;
}): DetailStatus {
  if (!slug || !exhibitId) return 'not-found';
  const room = query.data?.slug === slug ? query.data : undefined;
  const matchingExhibit = room && exhibit?.id === exhibitId && exhibit.roomId === room.id;

  if (isRestoring && (!matchingExhibit || awaitingFreshData)) return 'loading';
  if (awaitingFreshData && query.fetchStatus === 'fetching') return 'loading';
  if (query.error instanceof ApiException && query.error.status === 404) return 'not-found';
  if (matchingExhibit && !awaitingFreshData) return 'ready';
  if (query.fetchStatus === 'fetching') return 'loading';
  if (query.fetchStatus === 'paused') return 'offline';
  if (query.error) return 'error';
  if (query.isPending || awaitingFreshData) return 'loading';
  return room ? 'not-found' : 'error';
}
