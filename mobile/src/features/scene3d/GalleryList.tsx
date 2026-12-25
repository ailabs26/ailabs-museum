import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { SelectHotspot } from './hotspotStory';
import type { MuseumDisplay } from './museumTypes';

/** Danh sách 2D của phòng: lối xem thay thế khi máy không dựng được 3D hoặc khách dùng trình đọc màn hình. */
export function GalleryList({ displays, roomId, selectedId, activeHotspotId, onSelect, onSelectHotspot }: {
  displays: readonly MuseumDisplay[];
  roomId?: string;
  selectedId: string | null;
  activeHotspotId?: string;
  onSelect: (exhibitId: string) => void;
  onSelectHotspot: SelectHotspot;
}) {
  const theme = useCatalogueTheme();
  const t = useT();
  return (
    <ScrollView
      testID="gallery-2d-list"
      style={styles.scroll}
      contentContainerStyle={styles.content}
    >
      {displays.map((item) => {
        const active = item.id === selectedId;
        const hotspots = roomId && item.roomId === roomId ? item.hotspots : undefined;
        return (
          <View key={item.id} style={styles.item}>
            <Pressable
              testID={`gallery-exhibit-${item.id}`}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(item.id)}
              style={[
                styles.card,
                {
                  backgroundColor: theme.paper,
                  borderColor: active ? theme.bronze : theme.hairline,
                  borderWidth: active ? 1.5 : 1,
                },
              ]}
            >
              <Text style={[theme.type.heading, styles.title, { color: theme.ink }]}>
                {item.title}
              </Text>
              <Text style={[theme.type.body, styles.body, { color: theme.muted }]}>
                {item.description}
              </Text>
            </Pressable>
            {hotspots?.map((hotspot) => {
              const selected = active && activeHotspotId === hotspot.id;
              const label = hotspot.label || item.title;
              return (
                <Pressable
                  key={hotspot.id}
                  testID={`gallery-hotspot-${hotspot.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={t('ui.mobile.room.hotspot-label', 'Điểm tương tác {name}, {label}', { name: item.title, label })}
                  accessibilityState={{ selected }}
                  onPress={() => onSelectHotspot(item.id, hotspot.id)}
                  style={[
                    styles.hotspot,
                    {
                      backgroundColor: selected ? theme.action : theme.paper,
                      borderColor: selected ? theme.action : theme.hairline,
                    },
                  ]}
                >
                  <Text style={[theme.type.medium, { color: selected ? theme.onAction : theme.ink }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: 12, paddingBottom: 16 },
  item: { gap: 6 },
  card: { borderRadius: 18, padding: 16, gap: 4 },
  title: { fontSize: 18 },
  body: { fontSize: 14, lineHeight: 20 },
  hotspot: { borderWidth: 1, borderRadius: 24, justifyContent: 'center', minHeight: 48, paddingHorizontal: 16 },
});
