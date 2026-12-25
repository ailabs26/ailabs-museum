import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useI18n } from '@/core/i18n/I18nProvider';
import { ExhibitCatalogueCard } from '@/features/catalogue/ExhibitCatalogueCard';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { localizeExhibit } from '@/features/catalogue/localizeContent';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import { HomeFeedback } from './HomeFeedback';
import type { HomeExhibit } from './homeContent';
import type { HomeLoadState } from './useHomeContent';

const GAP = 12;
/** Cột nội dung tối đa 600 (CatalogueSurface); thẻ chiếm ~76% để hé lộ thẻ kế tiếp. */
export function carouselCardWidth(windowWidth: number) {
  return Math.round(Math.min(windowWidth, 600) * 0.76);
}

/**
 * "Hiện vật nổi bật" dạng Horizontal Editorial Carousel: snap theo từng thẻ, ảnh 4:5 `cover`,
 * badge năng lực và nút tim (khi màn hình truyền `isSaved`/`onToggleSave`).
 */
export function HomeFeaturedSection({ items, firstRoom, state, onRetry, onSelect, isSaved, onToggleSave }: {
  items: readonly HomeExhibit[];
  firstRoom: PublicRoomSummary;
  state: HomeLoadState;
  onRetry: () => void;
  onSelect: (item: HomeExhibit) => void;
  isSaved?: (item: HomeExhibit) => boolean;
  onToggleSave?: (item: HomeExhibit) => void;
}) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const { width } = useWindowDimensions();
  const cardWidth = carouselCardWidth(width);
  return (
    <View style={styles.section}>
      <SectionHeader index={2}
        eyebrow={t('ui.mobile.home.featured-eyebrow', 'Tuyển tập')}
        title={t('ui.home.featured.title', 'Hiện vật nổi bật')}
        actionLabel={items.length ? t('ui.mobile.common.see-all', 'Xem tất cả') : undefined}
        actionAccessibilityLabel={t('ui.mobile.home.featured-room', 'Xem bộ sưu tập của phòng')}
        actionHref={{ pathname: '/catalogue/[slug]', params: { slug: firstRoom.slug } }}
      />
      {items.length ? (
        <Text style={[styles.body, theme.type.body, { color: theme.muted }]}>
          {t('ui.home.featured.description', 'Một số hiện vật theo thứ tự trưng bày')}
        </Text>
      ) : null}
      <HomeFeedback section="featured" state={state} onRetry={onRetry} />
      {items.length ? (
        <FlatList
          testID="home-featured-carousel"
          horizontal
          data={items}
          keyExtractor={(item) => `${item.roomSlug}:${item.exhibit.id}`}
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + GAP}
          snapToAlignment="start"
          decelerationRate="fast"
          contentContainerStyle={styles.track}
          renderItem={({ item }) => (
            <ExhibitCatalogueCard
              variant="carousel"
              style={{ width: cardWidth }}
              exhibit={localizeExhibit(item.exhibit, locale)}
              onSelect={() => onSelect(item)}
              saved={isSaved?.(item)}
              onToggleSave={onToggleSave ? () => onToggleSave(item) : undefined}
            />
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  body: { fontSize: 15, lineHeight: 23 },
  // Đệm dưới để shadow card không bị cắt.
  track: { gap: GAP, paddingRight: 16, paddingBottom: 8 },
});
