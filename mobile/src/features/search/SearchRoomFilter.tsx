import { useRef, useState, type Ref } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueAction } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

function FilterButton({ title, onPress, selected, expanded, label, buttonRef }: {
  title: string;
  label?: string;
  buttonRef?: Ref<View>;
  selected?: boolean;
  expanded?: boolean;
  onPress: () => void;
}) {
  const theme = useCatalogueTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      ref={buttonRef}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, expanded }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, {
        borderColor: focused ? theme.focus : selected ? theme.action : theme.border,
        backgroundColor: selected ? theme.sand : theme.paper,
        opacity: pressed ? 0.8 : 1,
      }]}
    >
      <Text style={{ flexShrink: 1, color: selected ? theme.action : theme.ink, fontWeight: selected ? '700' : '500' }}>
        {title}
      </Text>
      {expanded === undefined ? null : (
        <VisitorIcon name={expanded ? 'chevron-up' : 'chevron-down'} color={theme.action} size={16} />
      )}
    </Pressable>
  );
}

export function SearchRoomFilter({ rooms, selectedRoomId, onSelect, onRetry, status }: {
  rooms: readonly { id: string; name: string }[];
  selectedRoomId: string | null;
  onSelect: (id: string | null) => void;
  onRetry?: () => void;
  status: 'loading' | 'error' | 'ready';
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const [expanded, setExpanded] = useState(false);
  const disclosureRef = useRef<View>(null);
  const allRooms = t('ui.mobile.search.all-rooms', 'Tất cả phòng');
  const filter = t('ui.mobile.search.room-filter', 'Lọc theo phòng');
  const roomName = rooms.find((room) => room.id === selectedRoomId)?.name;

  function select(id: string | null) {
    if (selectedRoomId !== id) onSelect(id);
    setExpanded(false);
    if (id !== null) disclosureRef.current?.focus();
  }

  return (
    <View style={styles.group}>
      <View style={styles.options}>
        <FilterButton title={allRooms} selected={selectedRoomId === null} onPress={() => select(null)} />
        {rooms.length ? (
          <FilterButton title={roomName ?? filter} label={roomName ? `${filter}, ${roomName}` : filter}
            buttonRef={disclosureRef} expanded={expanded} onPress={() => setExpanded((value) => !value)} />
        ) : null}
      </View>
      {expanded && rooms.length ? (
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled"
          style={styles.roomList} contentContainerStyle={styles.options}>
          {rooms.map(({ id, name }) => (
            <FilterButton key={id} title={name} selected={selectedRoomId === id} onPress={() => select(id)} />
          ))}
        </ScrollView>
      ) : null}
      {status === 'loading' ? (
        <Text style={{ color: theme.muted }}>{t('ui.mobile.search.rooms-loading', 'Đang tải danh sách phòng…')}</Text>
      ) : null}
      {status === 'error' ? (
        <View style={styles.group}>
          <Text accessibilityRole="alert" style={{ color: theme.error }}>
            {t('ui.mobile.search.rooms-error', 'Không tải được danh sách phòng')}
          </Text>
          {onRetry ? <CatalogueAction variant="outline" onPress={onRetry}
            label={t('ui.mobile.search.rooms-retry', 'Tải lại danh sách phòng')} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' },
  roomList: { maxHeight: 176 },
  chip: {
    minHeight: 48, minWidth: 48, maxWidth: '100%', flexDirection: 'row', gap: 6, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6, borderWidth: 2, borderRadius: 24,
  },
});
