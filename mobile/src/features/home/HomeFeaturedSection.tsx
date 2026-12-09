import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueAction } from '@/features/catalogue/CatalogueSurface';
import { ExhibitCatalogueCard } from '@/features/catalogue/ExhibitCatalogueCard';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { localizeExhibit } from '@/features/catalogue/localizeContent';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import { HomeFeedback } from './HomeFeedback';
import type { HomeExhibit } from './homeContent';
import type { HomeLoadState } from './useHomeContent';

export function HomeFeaturedSection({ items, firstRoom, state, onRetry, onSelect }: {
  items: readonly HomeExhibit[];
  firstRoom: PublicRoomSummary;
  state: HomeLoadState;
  onRetry: () => void;
  onSelect: (item: HomeExhibit) => void;
}) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.heading, { color: theme.ink, fontFamily: theme.headingFont }]}>
        {t('ui.home.featured.title', 'Hiện vật nổi bật')}
      </Text>
      {items.length ? (
        <Text style={[styles.body, { color: theme.muted }]}>
          {t('ui.home.featured.description', 'Một số hiện vật theo thứ tự trưng bày')}
        </Text>
      ) : null}
      <HomeFeedback section="featured" state={state} onRetry={onRetry} />
      {items.map((item) => (
        <ExhibitCatalogueCard
          key={`${item.roomSlug}:${item.exhibit.id}`}
          exhibit={localizeExhibit(item.exhibit, locale)}
          onSelect={() => onSelect(item)}
        />
      ))}
      {items.length ? (
        <CatalogueAction
          label={t('ui.mobile.home.featured-room', 'Xem bộ sưu tập của phòng')}
          href={{ pathname: '/catalogue/[slug]', params: { slug: firstRoom.slug } }}
          variant="outline"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24 },
});
