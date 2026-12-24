import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { MuseumImage } from '@/components/ui/MuseumImage';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';

/** Chọn phòng ngay tại chỗ: ảnh bìa, tên, số hiện vật và dấu tích ở phòng đang xem. */
export function RoomPickerSheet({ visible, rooms, selectedSlug, onSelect, onClose }: {
  visible: boolean;
  rooms: readonly PublicRoomSummary[];
  selectedSlug?: string;
  onSelect: (slug: string) => void;
  onClose: () => void;
}) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  return (
    <BottomSheet testID="room-picker" visible={visible} onClose={onClose} title={t('ui.collection.pick-room-aria', 'Chọn phòng trưng bày')}>
      <ScrollView contentContainerStyle={styles.list}>
        {rooms.map((source) => {
          const room = localizeRoom(source, locale);
          const selected = room.slug === selectedSlug;
          const count = room.exhibitCount === undefined ? undefined
            : t('ui.mobile.rooms.exhibit-count', '{count} hiện vật', { count: formatNumber(room.exhibitCount, locale) });
          return (
            <Pressable key={room.id} testID={`pick-room-${room.slug}`} accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={[room.name, count].filter(Boolean).join(' · ')}
              onPress={() => { onSelect(room.slug); onClose(); }}
              style={[styles.row, { borderBottomColor: theme.hairline }]}>
              <MuseumImage image={room.coverImageUrl ? { url: room.coverImageUrl } : null} layoutWidth={72} style={styles.cover} />
              <View style={styles.copy}>
                <Text numberOfLines={2} style={[styles.name, theme.type.title, { color: theme.ink }]}>{room.name}</Text>
                {count ? <Text style={[styles.count, theme.type.body, { color: theme.muted }]}>{count}</Text> : null}
              </View>
              {selected ? <VisitorIcon name="checkmark" color={theme.bronzeText} size={22} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 20, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  cover: { width: 72, height: 54, borderRadius: 2 },
  copy: { flex: 1, gap: 2 },
  name: { fontSize: 17, lineHeight: 23 },
  count: { fontSize: 13, lineHeight: 18 },
});
