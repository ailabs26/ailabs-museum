import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text } from 'react-native';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueAction, CatalogueHero, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { ExhibitCatalogueList } from '@/features/catalogue/ExhibitCatalogueList';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { isWaitingForNetwork, useRoomQuery } from '@/features/catalogue/room-queries';

export default function RoomCatalogueScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const query = useRoomQuery(slug);
  const room = query.data;
  const context = room && localizeRoom(room, locale);
  let feedback;
  if (room === undefined && query.isFetching) {
    feedback = <CatalogueFeedback kind="loading" title={t('ui.exhibit.loading', 'Đang tải hiện vật…')} />;
  } else if (isWaitingForNetwork(query)) {
    feedback = <CatalogueFeedback kind="offline"
      title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')}
    />;
  } else if (room === undefined && query.isError) {
    feedback = <CatalogueFeedback kind="error"
      title={t('ui.mobile.exhibit.load-error', 'Không tải được hiện vật')}
      description={t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.')}
      onRetry={() => void query.refetch()}
    />;
  } else if (!room?.exhibits.length) {
    feedback = <CatalogueFeedback kind="empty"
      title={t('ui.rooms.no-exhibits', 'Phòng này chưa có hiện vật được xuất bản.')}
    />;
  }

  const header = room && context ? (
    <CatalogueHero title={context.name} description={context.description}>
      <Text style={{ color: theme.onCharcoal, fontSize: 16, lineHeight: 24 }}>
        {t('ui.mobile.catalogue.count', '{count} hiện vật', { count: formatNumber(room.exhibits.length, locale) })}
      </Text>
      <CatalogueAction
        label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
        href={{ pathname: '/room/[slug]', params: { slug: room.slug } }}
        variant="on-hero"
      />
    </CatalogueHero>
  ) : undefined;

  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <ExhibitCatalogueList
        exhibits={room?.exhibits}
        header={header}
        empty={feedback}
        onSelect={(exhibitId) =>
          router.push({ pathname: '/exhibit/[exhibitId]', params: { exhibitId, slug } })
        }
      />
    </CatalogueSurface>
  );
}
