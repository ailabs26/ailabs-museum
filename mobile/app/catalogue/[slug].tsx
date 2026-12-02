import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/layout/Screen';
import { Loading } from '@/components/feedback/Loading';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ExhibitCatalogueList } from '@/features/catalogue/ExhibitCatalogueList';
import {
  OFFLINE_NOT_CACHED_MESSAGE,
  isWaitingForNetwork,
  useRoomQuery,
} from '@/features/catalogue/room-queries';

/**
 * Route catalogue hiện vật của một phòng (MOB-E4-03): list 2D → chạm mở chi tiết (MOB-E5-01).
 * Dùng chung query phòng đã cache nên xem lại được khi offline.
 */
export default function RoomCatalogueScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const query = useRoomQuery(slug);

  const loading = query.data === undefined && query.isFetching;
  const errorMessage =
    query.data || loading
      ? null
      : isWaitingForNetwork(query)
        ? OFFLINE_NOT_CACHED_MESSAGE
        : query.isError
          ? query.error.message || 'Không tải được danh sách hiện vật.'
          : null;

  const exhibits = query.data?.exhibits ?? [];

  return (
    <Screen>
      {loading ? <Loading fullscreen message="Đang tải hiện vật…" /> : null}
      {!loading && errorMessage ? (
        <EmptyState
          title="Không tải được hiện vật"
          description={errorMessage}
          actionLabel="Thử lại"
          onAction={() => void query.refetch()}
        />
      ) : null}
      {!loading && !errorMessage && exhibits.length === 0 ? (
        <EmptyState title="Phòng chưa có hiện vật" description="Hãy quay lại sau." />
      ) : null}
      {!loading && !errorMessage && exhibits.length > 0 ? (
        <ExhibitCatalogueList
          exhibits={exhibits}
          onSelect={(exhibitId) =>
            router.push({ pathname: '/exhibit/[exhibitId]', params: { exhibitId, slug } })
          }
        />
      ) : null}
    </Screen>
  );
}
