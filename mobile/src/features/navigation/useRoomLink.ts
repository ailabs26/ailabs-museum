import { useIsRestoring } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { useIsOnline } from '@/core/network/online-status';
import { useRoomQuery } from '@/features/catalogue/room-queries';
import type { PublicRoomPayload } from '@/features/scene3d/museumTypes';

import { getRetryDeadline, useRetryAllowed } from './retryAfter';

type RoomLinkState =
  | { status: 'loading' | 'offline' | 'not-found' }
  | { status: 'error'; retry?: () => void }
  | { status: 'ready'; room: PublicRoomPayload };

export function useRoomLink(slug: string): RoomLinkState {
  const isRestoring = useIsRestoring();
  const online = useIsOnline();
  const query = useRoomQuery(slug);
  const deadline = getRetryDeadline(query.error, query.errorUpdatedAt);
  const canRetry = useRetryAllowed(deadline);

  if (query.error instanceof ApiException && query.error.status === 404) return { status: 'not-found' };
  if (query.data?.slug === slug) return { status: 'ready', room: query.data };
  if (isRestoring) return { status: 'loading' };
  if (!online || query.fetchStatus === 'paused') return { status: 'offline' };
  if (query.isPending || query.isFetching) return { status: 'loading' };
  return {
    status: 'error',
    retry: canRetry ? () => {
      if (Date.now() >= deadline) void query.refetch({ cancelRefetch: false });
    } : undefined,
  };
}
