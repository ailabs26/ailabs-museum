import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

export interface ContinueItem {
  exhibitId: string;
  roomSlug: string;
  name: string;
  imageUrl?: string | null;
}

/**
 * "Tiếp tục khám phá": hàng trượt ngang các hiện vật xem gần đây. Ẩn hoàn toàn khi chưa có lịch sử.
 */
export function HomeContinueSection({ items, allHref }: { items: readonly ContinueItem[]; allHref?: Href }) {
  const t = useT();
  const theme = useCatalogueTheme();
  if (!items.length) return null;
  const open = t('ui.mobile.catalogue.open-detail', 'Xem chi tiết');
  return (
    <View testID="home-continue" style={styles.section}>
      <SectionHeader
        eyebrow={t('ui.mobile.home.continue-eyebrow', 'Lịch sử tham quan')}
        title={t('ui.mobile.home.continue-title', 'Tiếp tục khám phá')}
        actionLabel={allHref ? t('ui.mobile.common.see-all', 'Xem tất cả') : undefined}
        actionHref={allHref}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {items.map((item) => (
          <Link key={`${item.roomSlug}:${item.exhibitId}`} asChild
            href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: item.exhibitId, slug: item.roomSlug } }}>
            <Pressable
              testID={`continue-${item.exhibitId}`}
              accessibilityRole="link"
              accessibilityLabel={`${open} · ${item.name}`}
              style={{ ...styles.card, backgroundColor: theme.paper, borderColor: theme.hairline }}
            >
              <View style={[styles.thumb, { backgroundColor: theme.sand }]}>
                {item.imageUrl ? (
                  <Image source={item.imageUrl} accessible={false} contentFit="cover" cachePolicy="disk"
                    recyclingKey={`${item.exhibitId}:${item.imageUrl}`} style={styles.image} />
                ) : (
                  <VisitorIcon name="image-outline" color={theme.muted} size={22} />
                )}
              </View>
              <Text numberOfLines={2} style={[styles.name, theme.type.title, { color: theme.ink }]}>{item.name}</Text>
            </Pressable>
          </Link>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  row: { gap: 12, paddingRight: 16 },
  card: { width: 148, borderRadius: 16, borderWidth: 1, overflow: 'hidden', minHeight: 48 },
  thumb: { width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  name: { fontSize: 15, lineHeight: 20, padding: 10 },
});
