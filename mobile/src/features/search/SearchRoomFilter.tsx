
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueAction } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

export function SearchRoomFilter({ rooms, selectedRoomId, onSelect, onRetry, status }: {
  rooms: readonly { id: string; name: string }[];
  selectedRoomId: string | null;
  onSelect: (id: string | null) => void;
  onRetry?: () => void;
  status: 'loading' | 'error' | 'ready';
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const [focus, setFocus] = useState<string | null | undefined>();
  const options = [{ id: null, name: t('ui.mobile.search.all-rooms', 'Tất cả phòng') }, ...rooms];
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={[styles.label, { color: theme.ink }]}>
        {t('ui.mobile.search.room-filter', 'Lọc theo phòng')}
      </Text>
      <View style={styles.options}>
        {options.map(({ id, name }) => {
          const selected = selectedRoomId === id;
          return (
            <Pressable
              key={id ?? 'all'}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => { if (!selected) onSelect(id); }}
              onFocus={() => setFocus(id)}
              onBlur={() => setFocus(undefined)}
              style={({ pressed }) => [styles.chip, {
                borderColor: focus === id ? theme.focus : selected ? theme.action : theme.border,
                backgroundColor: selected ? theme.sand : theme.paper,
                opacity: pressed ? 0.8 : 1,
              }]}
            >
              <Text style={{ color: selected ? theme.action : theme.ink, fontWeight: selected ? '700' : '500' }}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
      {status === 'loading' ? (
        <Text style={{ color: theme.muted }}>{t('ui.mobile.search.rooms-loading', 'Đang tải danh sách phòng…')}</Text>
      ) : null}
      {status === 'error' ? (
        <View style={{ gap: 4 }}>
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
  label: { fontSize: 16, fontWeight: '700' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 48, minWidth: 48, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6, borderWidth: 2, borderRadius: 24 },
});
