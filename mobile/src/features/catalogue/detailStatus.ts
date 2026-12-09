import type { PublicRoomExhibitPayload, PublicRoomPayload } from '@/features/scene3d/museumTypes';

export type DetailStatus = 'loading' | 'offline' | 'error' | 'not-found' | 'ready';

export function readDetailParam(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

export function getDetailStatus({ slug, exhibitId, query, exhibit, isRestoring }: {
  slug: string | undefined;
  exhibitId: string | undefined;
  query: {
    data?: Pick<PublicRoomPayload, 'id' | 'slug'>;
    isPending: boolean;
    fetchStatus: 'idle' | 'paused' | 'fetching';
  };
  exhibit?: Pick<PublicRoomExhibitPayload, 'id' | 'roomId'>;
  isRestoring: boolean;
}): DetailStatus {
  if (!slug || !exhibitId) return 'not-found';
  if (query.data?.slug === slug) {
    return exhibit?.id === exhibitId && exhibit.roomId === query.data.id ? 'ready' : 'not-found';
  }
  if (query.fetchStatus === 'paused') return 'offline';
  if (isRestoring || query.isPending || query.fetchStatus === 'fetching') return 'loading';
  return 'error';
}
