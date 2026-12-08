import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/layout/Screen';
import { Loading } from '@/components/feedback/Loading';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ExhibitCatalogueList } from '@/features/catalogue/ExhibitCatalogueList';
import { useT } from '@/core/i18n/I18nProvider';
import {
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
  const t = useT();
  const query = useRoomQuery(slug);

  const loading = query.data === undefined && query.isFetching;
  const errorMessage =
    query.data || loading
      ? null
      : isWaitingForNetwork(query)
        ? t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')
        : query.isError
          ? t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.')
          : null;

  const exhibits = query.data?.exhibits ?? [];

  return (
    <Screen>
      {loading ? <Loading fullscreen message={t('ui.exhibit.loading', 'Đang tải hiện vật…')} /> : null}
      {!loading && errorMessage ? (
        <EmptyState
          title={t('ui.mobile.exhibit.load-error', 'Không tải được hiện vật')}
          description={errorMessage}
          actionLabel={t('ui.common.retry', 'Thử lại')}
          onAction={() => void query.refetch()}
        />
      ) : null}
      {!loading && !errorMessage && exhibits.length === 0 ? (
        <EmptyState title={t('ui.rooms.no-exhibits', 'Phòng này chưa có hiện vật được xuất bản.')} />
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
