import { useVisitorLinkParams } from '@/features/navigation/useVisitorLinkParams';
import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { isFeatureEnabled } from '@/config/env';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueAction, CatalogueHero, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { ExhibitCatalogueList } from '@/features/catalogue/ExhibitCatalogueList';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { parseRoomSlug } from '@/features/navigation/deepLinkParams';
import { LinkFeedback } from '@/features/navigation/LinkFeedback';
import { useRoomLink } from '@/features/navigation/useRoomLink';

export default function RoomCatalogueScreen() {
  const slug = parseRoomSlug(useVisitorLinkParams().slug);
  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      {slug ? <RoomCatalogue slug={slug} /> : <LinkFeedback kind="invalid" />}
    </CatalogueSurface>
  );
}

function RoomCatalogue({ slug }: { slug: string }) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const state = useRoomLink(slug);
  const room = state.status === 'ready' ? state.room : undefined;
  const context = room && localizeRoom(room, locale);
  let feedback;
  if (state.status === 'not-found') {
    return <LinkFeedback kind="not-found" title={t('ui.exhibit.room-not-found', 'Không tìm thấy phòng trưng bày')} />;
  } else if (state.status === 'offline') {
    feedback = <CatalogueFeedback kind="offline"
      title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')}
    />;
  } else if (state.status === 'loading') {
    feedback = <CatalogueFeedback kind="loading" title={t('ui.exhibit.loading', 'Đang tải hiện vật…')} />;
  } else if (state.status === 'error') {
    feedback = <CatalogueFeedback kind="error"
      title={t('ui.mobile.exhibit.load-error', 'Không tải được hiện vật')}
      description={t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.')}
      onRetry={state.retry}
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
      {isFeatureEnabled('scene3d') ? (
        <CatalogueAction
          label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
          href={{ pathname: '/room/[slug]', params: { slug: room.slug } }}
          variant="on-hero"
        />
      ) : null}
    </CatalogueHero>
  ) : undefined;

  return (
    <ExhibitCatalogueList
      exhibits={room?.exhibits}
      header={header}
      empty={feedback}
      onSelect={(exhibitId) =>
        router.push({ pathname: '/exhibit/[exhibitId]', params: { exhibitId, slug } })
      }
    />
  );
}
