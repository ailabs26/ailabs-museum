
import { useIsRestoring } from '@tanstack/react-query';
import { useIsFocused } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useIsOnline } from '@/core/network/online-status';
import { formatNumber } from '@/core/i18n/format';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueAction, CatalogueHero, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { useRoomsQuery } from '@/features/catalogue/room-queries';
import { SearchRoomFilter } from './SearchRoomFilter';
import { MAX_SEARCH_LENGTH, useExhibitSearch } from './useExhibitSearch';

export function SearchScreen() {
  const focused = useIsFocused();
  const router = useRouter();
  const theme = useCatalogueTheme();
  const { locale, t } = useI18n();
  const [inputFocused, setInputFocused] = useState(false);
  const [destinationError, setDestinationError] = useState(false);
  const rooms = useRoomsQuery();
  const isRestoring = useIsRestoring();
  const online = useIsOnline();
  const [roomId, setRoomId] = useState<string | null>(null);
  const roomOptions = useMemo(() => (rooms.data ?? []).map((room) => localizeRoom(room, locale)), [rooms.data, locale]);
  const roomMap = useMemo(() => new Map(roomOptions.map((room) => [room.id, room])), [roomOptions]);
  useEffect(() => {
    if (roomId && online && !isRestoring && rooms.isSuccess && !rooms.isFetching && !roomMap.has(roomId)) {
      setRoomId(null);
      setDestinationError(false);
    }
  }, [roomId, online, isRestoring, rooms.isSuccess, rooms.isFetching, roomMap]);

  const search = useExhibitSearch({ locale, roomId, focused });
  const { raw, items, query } = search;
  const label = t('ui.mobile.search.input', 'Tìm kiếm hiện vật');
  const total = raw.trim() && raw.trim() === search.committed ? query.data?.pages[0]?.total : undefined;

  const header = (
    <View style={styles.header}>
      <CatalogueHero eyebrow="Aura Museum" title={t('ui.mobile.search.title', 'Khám phá di sản')} />
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel={label}
          placeholder={label}
          placeholderTextColor={theme.muted}
          value={raw}
          onChangeText={(value) => { setDestinationError(false); search.setRaw(value); }}
          onSubmitEditing={search.commit}
          onFocus={() => setInputFocused(true)}
          onBlur={() => setInputFocused(false)}
          returnKeyType="search"
          autoCorrect={false}
          maxLength={MAX_SEARCH_LENGTH}
          style={[styles.input, {
            color: theme.ink, backgroundColor: theme.paper, borderColor: inputFocused ? theme.focus : theme.border,
          }]}
        />
        {raw.length ? (
          <CatalogueAction variant="outline" label={t('ui.mobile.search.clear', 'Xóa từ khóa')} onPress={() => {
            setDestinationError(false);
            search.clear();
          }} />
        ) : null}
      </View>
      <SearchRoomFilter
        rooms={roomOptions}
        selectedRoomId={roomId}
        onSelect={(id) => { setDestinationError(false); setRoomId(id); }}
        status={rooms.isError ? 'error' : rooms.isPending ? 'loading' : 'ready'}
        onRetry={online ? () => { void rooms.refetch(); } : undefined}
      />
      {!raw.trim() ? (
        <View style={styles.header}>
          <Text style={{ color: theme.muted, fontSize: 16 }}>
            {t('ui.mobile.search.hint', 'Nhập tên hoặc mô tả để tìm hiện vật.')}
          </Text>
          <CatalogueAction href="/(tabs)/rooms" variant="outline"
            label={t('ui.mobile.home.all-rooms', 'Xem tất cả phòng')} />
        </View>
      ) : null}
      {typeof total === 'number' ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.ink, fontSize: 16, fontWeight: '700' }}>
          {t('ui.mobile.catalogue.count', '{count} hiện vật', { count: formatNumber(total, locale) })}
        </Text>
      ) : null}
      {raw.trim() && !search.isDebouncing && query.isError ? (
        <CatalogueFeedback kind="error" title={t('ui.mobile.search.error', 'Không tải được kết quả tìm kiếm')}
          onRetry={() => { void query.refetch(); }} />
      ) : null}
      {destinationError ? (
        <CatalogueFeedback kind="error" title={t('ui.mobile.search.destination-error', 'Không mở được hiện vật này')} />
      ) : null}
    </View>
  );

  return (
    <CatalogueSurface edges={['top', 'left', 'right']}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => {
            const room = roomMap.get(item.roomId);
            if (!room) { setDestinationError(true); return; }
            router.push({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: item.id, slug: room.slug } });
          }} style={[styles.result, { backgroundColor: theme.paper, borderColor: theme.border }]}>
            <Text style={{ color: theme.ink, fontSize: 20, fontFamily: theme.headingFont }}>{item.name}</Text>
            {item.description ? <Text style={{ color: theme.muted }}>{item.description}</Text> : null}
          </Pressable>
        )}
      />
    </CatalogueSurface>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 24 },
  header: { gap: 16 },
  inputRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  input: { flexGrow: 1, flexBasis: 150, minWidth: 0, minHeight: 48, borderWidth: 2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  result: { borderWidth: 1, borderRadius: 16, padding: 16, minHeight: 48, gap: 6 },
});
