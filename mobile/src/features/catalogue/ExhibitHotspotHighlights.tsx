import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { useCatalogueTheme } from './catalogueTheme';

const CARD_WIDTH = 220;

/**
 * Điểm khám phá nổi bật của hiện vật dạng thẻ ngang. Có 3D thì chạm một điểm mở thẳng phòng 3D tại đúng
 * hotspot đó; không có 3D thì chỉ đọc nội dung.
 */
export function ExhibitHotspotHighlights({ exhibit, roomSlug, canVisit3d }: {
  exhibit: PublicRoomExhibitPayload;
  roomSlug?: string;
  canVisit3d: boolean;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const hotspots = [...(exhibit.hotspots ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  if (!hotspots.length) return null;
  const interactive = canVisit3d && Boolean(roomSlug);

  return (
    <View style={styles.section}>
      <SectionHeader
        eyebrow={t('ui.mobile.detail.hotspots-eyebrow', 'Điểm khám phá')}
        title={t('ui.mobile.detail.hotspots-title', 'Chi tiết đáng chú ý')}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {hotspots.map((hotspot, index) => {
          const label = hotspot.label.trim() || t('ui.mobile.detail.hotspot-fallback', 'Điểm {number}', { number: index + 1 });
          const body = hotspot.body.trim();
          const card = (
            <View style={[styles.card, theme.cardShadow, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
              <View style={styles.cardTop}>
                <View style={[styles.index, { backgroundColor: theme.bronzeSoft }]}>
                  <Text style={[styles.indexText, theme.type.bold, { color: theme.bronzeText }]}>{index + 1}</Text>
                </View>
                {interactive ? <VisitorIcon name="cube-outline" color={theme.bronzeText} size={16} /> : null}
              </View>
              <Text numberOfLines={2} style={[styles.label, theme.type.title, { color: theme.ink }]}>{label}</Text>
              {body ? (
                <Text numberOfLines={3} style={[styles.body, theme.type.body, { color: theme.muted }]}>{body}</Text>
              ) : null}
            </View>
          );
          return interactive && roomSlug ? (
            <Link key={hotspot.id} asChild href={{
              pathname: '/room/[slug]',
              params: { slug: roomSlug, exhibitId: exhibit.id, hotspotId: hotspot.id },
            }}>
              <Pressable
                testID={`exhibit-hotspot-${hotspot.id}`}
                accessibilityRole="link"
                accessibilityLabel={t('ui.mobile.detail.hotspot-open', 'Xem {label} trong phòng 3D', { label })}
                style={styles.target}
              >
                {card}
              </Pressable>
            </Link>
          ) : (
            <View key={hotspot.id} testID={`exhibit-hotspot-${hotspot.id}`} accessible style={styles.target}>
              {card}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  row: { gap: 12, paddingVertical: 4, paddingRight: 16 },
  target: { width: CARD_WIDTH, minHeight: 48 },
  card: { flex: 1, gap: 8, padding: 14, borderWidth: 1, borderRadius: 16 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  index: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  indexText: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 16, lineHeight: 22 },
  body: { fontSize: 14, lineHeight: 20 },
});
