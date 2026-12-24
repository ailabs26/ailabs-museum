import { RefreshControl, ScrollView } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { isFeatureEnabled } from '@/config/env';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CataloguePageHeader, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { RoomCard } from '@/features/catalogue/RoomCard';
import { isWaitingForNetwork, useRoomsQuery } from '@/features/catalogue/room-queries';
import { OfflineRoomButton } from '@/features/offline/OfflineRoomButton';
import { usePullRefresh } from '@/hooks/usePullRefresh';

export default function RoomsScreen() {
  const { locale, t } = useI18n();
  const query = useRoomsQuery();
  const rooms = query.data ?? [];
  const canVisit3d = isFeatureEnabled('scene3d');
  const theme = useCatalogueTheme();
  const { refreshing, onRefresh } = usePullRefresh(query.refetch);
  let feedback;
  if (isWaitingForNetwork(query)) {
    feedback = <CatalogueFeedback kind="offline"
      title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')}
    />;
  } else if (query.isPending) {
    feedback = <CatalogueFeedback kind="loading" skeleton="room"
      title={t('ui.rooms.loading', 'Đang tải danh sách phòng…')} />;
  } else if (query.data === undefined && query.isError) {
    feedback = <CatalogueFeedback kind="error"
      title={t('ui.rooms.load-error', 'Không tải được danh sách phòng')}
      description={t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.')}
      onRetry={() => void query.refetch()}
    />;
  } else if (rooms.length === 0) {
    feedback = <CatalogueFeedback kind="empty" title={t('ui.rooms.empty', 'Chưa có phòng trưng bày công khai.')} />;
  }

  return (
    <CatalogueSurface>
      <ScrollView
        testID="rooms-scroll"
        contentContainerStyle={{ gap: 20, padding: 16, paddingBottom: 32 }}
        refreshControl={(
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()}
            tintColor={theme.bronze} colors={[theme.action]}
            title={t('ui.mobile.common.pull-refresh', 'Kéo để làm mới')} />
        )}
      >
        <CataloguePageHeader
          testID="rooms-heading"
          eyebrow="Aura Museum"
          title={t('ui.mobile.rooms.heading', 'Danh sách phòng')}
          description={t('ui.mobile.rooms.intro', 'Chọn một phòng để bắt đầu hành trình khám phá.')}
        />
        <EditorialButton testID="tour-scan" variant="outline" iconLeft="qr-code-outline" href="/scan"
          label={t('ui.mobile.home.scan', 'Quét mã QR hiện vật')} />
        {feedback}
        {rooms.map((room) => {
          const localized = localizeRoom(room, locale);
          return (
            <RoomCard
              key={room.id}
              room={localized}
              show3d={canVisit3d}
              renderOfflineControl={(style) => (
                <OfflineRoomButton slug={room.slug} name={localized.name} containerStyle={style} />
              )}
            />
          );
        })}
      </ScrollView>
    </CatalogueSurface>
  );
}
