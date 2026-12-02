import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/layout/Screen';
import { ExhibitDetailView } from '@/features/catalogue/ExhibitDetailView';
import { useExhibit } from '@/features/catalogue/exhibit-detail';
import {
  OFFLINE_NOT_CACHED_MESSAGE,
  isWaitingForNetwork,
} from '@/features/catalogue/room-queries';

/**
 * Route chi tiết hiện vật (MOB-E5-01): nhận `slug` (phòng) + `exhibitId`,
 * lấy dữ liệu từ query phòng đã cache. Mở từ catalogue hoặc từ 3D.
 */
export default function ExhibitDetailScreen() {
  const { slug, roomSlug, exhibitId } = useLocalSearchParams<{
    slug?: string;
    roomSlug?: string;
    exhibitId: string;
  }>();
  const router = useRouter();
  const { query, exhibit } = useExhibit(slug ?? roomSlug, exhibitId);

  const loading = query.data === undefined && query.isFetching;
  const errorMessage =
    query.data || loading
      ? null
      : isWaitingForNetwork(query)
        ? OFFLINE_NOT_CACHED_MESSAGE
        : query.isError
          ? query.error.message || 'Không tải được hiện vật.'
          : null;

  return (
    <Screen>
      <ExhibitDetailView
        exhibit={exhibit}
        loading={loading}
        errorMessage={errorMessage}
        onRetry={() => void query.refetch()}
        onReport={
          exhibit
            ? () => router.push({ pathname: '/report/[exhibitId]', params: { exhibitId } })
            : undefined
        }
      />
    </Screen>
  );
}
