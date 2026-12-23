import { useVisitorLinkParams } from '@/features/navigation/useVisitorLinkParams';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { isFeatureEnabled } from '@/config/env';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueFilterBar } from '@/features/catalogue/CatalogueFilterBar';
import { CataloguePageHeader, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { filterCatalogue, type CatalogueFilter, type CatalogueLayout } from '@/features/catalogue/catalogueFilters';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { ExhibitCatalogueList } from '@/features/catalogue/ExhibitCatalogueList';
import { localizeExhibit, localizeRoom } from '@/features/catalogue/localizeContent';
import { useRoomQuery } from '@/features/catalogue/room-queries';
import { parseRoomSlug } from '@/features/navigation/deepLinkParams';
import { LinkFeedback } from '@/features/navigation/LinkFeedback';
import { useRoomLink } from '@/features/navigation/useRoomLink';
import { toExhibitRef } from '@/features/saved/exhibitRef';
import { useOptionalSaved } from '@/features/saved/SavedProvider';
import { usePullRefresh } from '@/hooks/usePullRefresh';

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
  const saved = useOptionalSaved();
  const theme = useCatalogueTheme();
  const state = useRoomLink(slug);
  const query = useRoomQuery(slug);
  const { refreshing, onRefresh } = usePullRefresh(query.refetch);
  const [filter, setFilter] = useState<CatalogueFilter>('all');
  const [layout, setLayout] = useState<CatalogueLayout>('grid');
  const [search, setSearch] = useState('');
  const room = state.status === 'ready' ? state.room : undefined;
  const context = room && localizeRoom(room, locale);
  const ordered = useMemo(
    () => room?.exhibits.map((item) => localizeExhibit(item, locale)).sort((a, b) => {
      const order = a.displayOrder - b.displayOrder;
      return order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    }),
    [room, locale],
  );
  const visible = useMemo(
    () => ordered && filterCatalogue(ordered, filter, search),
    [ordered, filter, search],
  );
  const narrowed = filter !== 'all' || search.trim() !== '';
  const clearFilters = () => {
    setFilter('all');
    setSearch('');
  };

  let feedback;
  if (state.status === 'not-found') {
    return <LinkFeedback kind="not-found" title={t('ui.exhibit.room-not-found', 'Không tìm thấy phòng trưng bày')} />;
  } else if (state.status === 'offline') {
    feedback = <CatalogueFeedback kind="offline"
      title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')}
    />;
  } else if (state.status === 'loading') {
    feedback = <CatalogueFeedback kind="loading" skeleton="exhibit"
      title={t('ui.exhibit.loading', 'Đang tải hiện vật…')} />;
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
  } else if (!visible?.length) {
    feedback = (
      <View style={styles.noMatch}>
        <CatalogueFeedback kind="empty"
          title={t('ui.mobile.catalogue.no-match', 'Không có hiện vật phù hợp bộ lọc.')} />
        <EditorialButton
          testID="catalogue-clear-filters"
          variant="outline"
          size="compact"
          iconLeft="close"
          label={t('ui.mobile.catalogue.clear-filters', 'Xóa bộ lọc')}
          onPress={clearFilters}
        />
      </View>
    );
  }

  const header = room && context ? (
    <View style={styles.header}>
      <CataloguePageHeader eyebrow={t('ui.mobile.catalogue.eyebrow', 'Bộ sưu tập')} title={context.name}
        description={context.description}>
        <Text style={[styles.count, theme.type.medium, { color: theme.muted }]}>
          {t('ui.mobile.catalogue.count', '{count} hiện vật', { count: formatNumber(room.exhibits.length, locale) })}
        </Text>
        {isFeatureEnabled('scene3d') ? (
          <EditorialButton
            variant="primary"
            size="compact"
            iconLeft="cube-outline"
            label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
            href={{ pathname: '/room/[slug]', params: { slug: room.slug } }}
          />
        ) : null}
      </CataloguePageHeader>
      <CatalogueFilterBar
        filter={filter}
        onFilterChange={setFilter}
        layout={layout}
        onLayoutChange={setLayout}
        query={search}
        onQueryChange={setSearch}
      />
      {narrowed && visible?.length ? (
        <Text accessibilityLiveRegion="polite" style={[styles.results, theme.type.label, { color: theme.muted }]}>
          {t('ui.mobile.catalogue.result-count', '{count} kết quả', { count: formatNumber(visible.length, locale) })}
        </Text>
      ) : null}
    </View>
  ) : undefined;

  return (
    <ExhibitCatalogueList
      exhibits={visible}
      presorted
      layout={layout}
      isSaved={saved?.isSaved}
      onToggleSave={saved ? (exhibit) => saved.toggleSaved(toExhibitRef(exhibit, slug, locale)) : undefined}
      header={header}
      empty={feedback}
      refreshControl={(
        <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()}
          tintColor={theme.bronze} colors={[theme.action]}
          title={t('ui.mobile.common.pull-refresh', 'Kéo để làm mới')} />
      )}
      onSelect={(exhibitId) =>
        router.push({ pathname: '/exhibit/[exhibitId]', params: { exhibitId, slug } })
      }
    />
  );
}

const styles = StyleSheet.create({
  header: { gap: 16, paddingBottom: 4 },
  count: { fontSize: 15, lineHeight: 22 },
  results: { fontSize: 13, lineHeight: 18 },
  noMatch: { gap: 12, alignItems: 'flex-start' },
});
