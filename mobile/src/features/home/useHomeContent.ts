import { useMemo } from 'react';
import { isWaitingForNetwork, useRoomQuery, useRoomsQuery } from '@/features/catalogue/room-queries';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import { matchesHomeRoom, selectHomeContent, type HomeSelection } from './homeContent';

export type HomeLoadState = 'loading' | 'offline' | 'error' | 'empty' | 'ready';
export type HomeContent = HomeSelection & {
  /** Mọi phòng công khai (`rooms` chỉ là vài phòng giới thiệu). */
  allRooms?: readonly PublicRoomSummary[];
  roomsState: HomeLoadState;
  featuredState: HomeLoadState;
  retryRooms: () => void;
  retryFeatured: () => void;
  /** Kéo xuống làm mới: tải lại danh sách phòng và hiện vật nổi bật cùng lúc. */
  refresh: () => Promise<void>;
};

function unavailableState(query: { fetchStatus: string; isError: boolean }): HomeLoadState {
  if (isWaitingForNetwork({ data: undefined, fetchStatus: query.fetchStatus })) return 'offline';
  return query.isError && query.fetchStatus === 'idle' ? 'error' : 'loading';
}

export function useHomeContent(): HomeContent {
  const list = useRoomsQuery();
  const detail = useRoomQuery(list.data?.[0]?.slug);
  const selection = useMemo(() => selectHomeContent(list.data, detail.data), [list.data, detail.data]);
  const { firstRoom, featured } = selection;

  const roomsState = list.data
    ? (selection.rooms.length ? 'ready' : 'empty')
    : unavailableState(list);

  let featuredState: HomeLoadState = 'empty';
  if (firstRoom) {
    if (matchesHomeRoom(firstRoom, detail.data)) {
      featuredState = featured.length ? 'ready' : 'empty';
    } else if (detail.data && detail.fetchStatus === 'idle') {
      featuredState = 'error';
    } else {
      featuredState = unavailableState(detail);
    }
  }

  return {
    ...selection,
    allRooms: list.data,
    roomsState,
    featuredState,
    retryRooms: () => void list.refetch(),
    retryFeatured: () => { if (firstRoom) void detail.refetch(); },
    refresh: async () => {
      await Promise.all([list.refetch(), firstRoom ? detail.refetch() : undefined]);
    },
  };
}
