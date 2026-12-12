import { useIsRestoring, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { ApiException } from '@/core/api/api-error';
import { retryDelay, shouldRetry } from '@/core/api/retry';
import { useIsOnline } from '@/core/network/online-status';
import type { PublicRoomPayload } from '@/features/scene3d/museumTypes';
import { parseRoomSlug, type ExhibitIntent } from './deepLinkParams';
import { fetchExhibitLocation } from './exhibit-location-api';
import { getRetryDeadline, useRetryAllowed } from './retryAfter';

export type DestinationState =
  | { status: 'invalid' | 'loading' | 'offline' | 'not-found' }
  | { status: 'error'; retry?: () => void }
  | { status: 'ready'; slug: string; exhibitId: string };

function offlineRoom(client: QueryClient, id: string): string | undefined {
  let match: string | undefined;
  const rooms = client.getQueriesData<PublicRoomPayload>({ queryKey: ['rooms', 'detail'] });
  for (const [key, room] of rooms) {
    const slug = parseRoomSlug(key[2]);
    if (key.length !== 3 || !slug || room?.slug !== slug || !room.id ||
        !Array.isArray(room.exhibits) ||
        !room.exhibits.some((exhibit) => exhibit?.id === id && exhibit.roomId === room.id)) continue;
    if (match) return undefined;
    match = slug;
  }
  return match;
}

export function useExhibitDestination(intent: ExhibitIntent, focused: boolean): DestinationState {
  const client = useQueryClient();
  const restoring = useIsRestoring();
  const online = useIsOnline();
  const id = intent.kind === 'lookup' ? intent.exhibitId : '';
  const active = Boolean(id) && focused && !restoring && online;
  const canScan = Boolean(id) && focused && !restoring && !online;
  const key = useMemo(() => ['visitor-exhibit-location', id] as const, [id]);

  // Every online visit must observe a new response, even for a cached ID with the same slug.
  const visit = useMemo(() => {
    const previous = client.getQueryState(key);
    return {
      dataUpdateCount: previous?.dataUpdateCount ?? 0,
      enabled: active && getRetryDeadline(previous?.error, previous?.errorUpdatedAt ?? 0) <= Date.now(),
    };
  }, [active, client, key]);

  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchExhibitLocation(id, signal),
    enabled: visit.enabled,
    staleTime: 0,
    gcTime: id ? 120000 : 0,
    meta: { persist: false },
    retry: (count, error) => count < 1 && !(error instanceof ApiException && error.status === 429) && shouldRetry(count, error),
    retryDelay,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  useEffect(() => {
    if (!active) return;
    return () => {
      // Let another observer of the same exact key keep its in-flight request.
      void Promise.resolve().then(() => {
        const entry = client.getQueryCache().find({ queryKey: key, exact: true });
        if (entry && !entry.isActive()) void client.cancelQueries({ queryKey: key, exact: true });
      });
    };
  }, [active, client, key]);

  const cachedSlug = useSyncExternalStore(
    useCallback((onChange) => canScan ? client.getQueryCache().subscribe(onChange) : () => {}, [canScan, client]),
    () => canScan ? offlineRoom(client, id) : undefined,
    () => undefined,
  );
  const deadline = getRetryDeadline(query.error, query.errorUpdatedAt);
  const retryAllowed = useRetryAllowed(deadline);

  if (intent.kind === 'invalid') return { status: 'invalid' };
  if (intent.kind === 'explicit') return { status: 'ready', slug: intent.slug, exhibitId: intent.exhibitId };
  if (restoring || !focused) return { status: 'loading' };
  if (!online) return cachedSlug ? { status: 'ready', slug: cachedSlug, exhibitId: id } : { status: 'offline' };
  if (query.isFetching || query.isPending) return { status: 'loading' };
  if (query.error instanceof ApiException && query.error.status === 404) return { status: 'not-found' };
  if (query.error) {
    return {
      status: 'error',
      retry: retryAllowed ? () => {
        if (Date.now() >= deadline) void query.refetch({ cancelRefetch: false });
      } : undefined,
    };
  }
  const state = client.getQueryState(key);
  if (!query.data || !state || state.dataUpdateCount <= visit.dataUpdateCount) return { status: 'loading' };
  return { status: 'ready', slug: query.data.roomSlug, exhibitId: id };
}
