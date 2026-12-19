import { useMemo } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useI18n } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { ExhibitCatalogueCard } from './ExhibitCatalogueCard';
import { localizeExhibit } from './localizeContent';

const GAP = 12;
const LIMIT = 10;

/** Thẻ nhỏ hơn carousel trang chủ: ~52% cột nội dung (tối đa 600) để thấy hơn một thẻ. */
export function relatedCardWidth(windowWidth: number): number {
  return Math.round(Math.min(windowWidth, 600) * 0.52);
}

/** Các hiện vật khác cùng phòng (theo thứ tự trưng bày, tối đa 10), trừ hiện vật đang xem. */
export function pickRelatedExhibits(
  exhibits: readonly PublicRoomExhibitPayload[],
  currentId: string,
): PublicRoomExhibitPayload[] {
  return exhibits
    .filter((item) => item.id !== currentId)
    .sort((a, b) => a.displayOrder - b.displayOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, LIMIT);
}

/** Carousel "Hiện vật khác trong phòng này" ở cuối trang chi tiết. */
export function RelatedExhibits({ exhibits, currentId, roomSlug, onSelect }: {
  exhibits: readonly PublicRoomExhibitPayload[];
  currentId: string;
  roomSlug: string;
  onSelect: (exhibitId: string) => void;
}) {
  const { locale, t } = useI18n();
  const { width } = useWindowDimensions();
  const cardWidth = relatedCardWidth(width);
  const items = useMemo(
    () => pickRelatedExhibits(exhibits, currentId).map((item) => localizeExhibit(item, locale)),
    [exhibits, currentId, locale],
  );
  if (!items.length) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        eyebrow={t('ui.mobile.detail.related-eyebrow', 'Cùng phòng')}
        title={t('ui.mobile.detail.related-title', 'Hiện vật khác trong phòng này')}
        actionLabel={t('ui.mobile.common.see-all', 'Xem tất cả')}
        actionAccessibilityLabel={t('ui.mobile.home.featured-room', 'Xem bộ sưu tập của phòng')}
        actionHref={{ pathname: '/catalogue/[slug]', params: { slug: roomSlug } }}
      />
      <FlatList
        testID="related-exhibits"
        horizontal
        data={items}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + GAP}
        snapToAlignment="start"
        decelerationRate="fast"
        initialNumToRender={3}
        contentContainerStyle={styles.track}
        renderItem={({ item }) => (
          <ExhibitCatalogueCard variant="carousel" style={{ width: cardWidth }} exhibit={item} onSelect={onSelect} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  track: { gap: GAP, paddingBottom: 8, paddingRight: 16 },
});
