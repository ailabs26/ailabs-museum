import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FormField } from '@/components/ui/FormField';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { MuseumDisplay } from './museumTypes';
import { RoomMinimap } from './RoomMinimap';

const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** Tìm đường trong phòng 3D: ô tìm hiện vật (không cần gõ dấu), sơ đồ mặt bằng, danh sách và đổi phòng. */
export function RoomNavigatorSheet({ visible, onClose, displays, selectedId, onSelect, rooms = [], currentSlug, onSwitchRoom }: {
  visible: boolean;
  onClose: () => void;
  displays: readonly MuseumDisplay[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  rooms?: readonly { slug: string; name: string }[];
  currentSlug?: string;
  onSwitchRoom?: (slug: string) => void;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const [query, setQuery] = useState('');
  const needle = fold(query.trim());
  const matches = displays.map((item, index) => ({ item, index })).filter(({ item }) => fold(item.title).includes(needle));
  const others = rooms.filter((room) => room.slug !== currentSlug);
  const choose = (id: string) => { onSelect(id); setQuery(''); onClose(); };
  const row = (key: string, label: string, onPress: () => void, prefix?: number, selected = false) => (
    <Pressable key={key} testID={key} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress}
      style={[styles.row, { borderBottomColor: theme.hairline }]}>
      {prefix !== undefined ? <Text style={[theme.type.italic, styles.prefix, { color: theme.bronzeText }]}>{prefix}</Text> : null}
      <Text numberOfLines={2} style={[theme.type.medium, styles.name, { color: selected ? theme.bronzeText : theme.ink }]}>{label}</Text>
    </Pressable>
  );
  return (
    <BottomSheet testID="room-navigator" height="tall" visible={visible} onClose={onClose} title={t('ui.minimap.caption', 'Sơ đồ phòng')}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <FormField testID="room-navigator-search" label={t('ui.mobile.room.find', 'Tìm hiện vật trong phòng')} value={query} onChangeText={setQuery}
          autoCorrect={false} returnKeyType="search" />
        {needle ? null : <RoomMinimap displays={displays} selectedId={selectedId} onSelect={choose} />}
        <View>
          {matches.length ? matches.map(({ item, index }) => row(`navigate-${item.id}`, item.title, () => choose(item.id), index + 1, item.id === selectedId))
            : <Text accessibilityLiveRegion="polite" style={[theme.type.body, styles.name, { color: theme.muted }]}>{t('ui.mobile.room.find-empty', 'Không có hiện vật nào khớp.')}</Text>}
        </View>
        {onSwitchRoom && others.length && !needle ? (
          <View>
            <Text accessibilityRole="header" style={[theme.type.heading, styles.heading, { color: theme.ink }]}>{t('ui.mobile.room.switch', 'Sang phòng khác')}</Text>
            {others.map((room) => row(`switch-${room.slug}`, room.name, () => { onClose(); onSwitchRoom(room.slug); }))}
          </View>
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 20, paddingHorizontal: 20, paddingBottom: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  prefix: { width: 26, fontSize: 17, lineHeight: 22 },
  name: { flex: 1, fontSize: 16, lineHeight: 22 },
  heading: { fontSize: 20, lineHeight: 26, marginBottom: 4 },
});
