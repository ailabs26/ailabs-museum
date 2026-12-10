import { useIsRestoring } from '@tanstack/react-query';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiException } from '@/core/api/api-error';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useIsOnline } from '@/core/network/online-status';
import { formatNumber } from '@/core/i18n/format';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueAction, CatalogueHero, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { useRoomsQuery } from '@/features/catalogue/room-queries';
import { SearchResultCard } from './SearchResultCard';
import { useSearchNavigation } from './useSearchNavigation';
import { SearchRoomFilter } from './SearchRoomFilter';
import { getSearchStatus } from './searchStatus';
import { MAX_SEARCH_LENGTH, useExhibitSearch } from './useExhibitSearch';

export function SearchScreen() {
  const focused = useIsFocused();
  const theme = useCatalogueTheme();
  const { locale, t } = useI18n();
  const [inputFocused, setInputFocused] = useState(false);
  const rooms = useRoomsQuery();
  const isRestoring = useIsRestoring();
  const online = useIsOnline();
  const [roomId, setRoomId] = useState<string | null>(null);
  const roomOptions = useMemo(() => (rooms.data ?? []).map((room) => localizeRoom(room, locale)), [rooms.data, locale]);
  const roomMap = useMemo(() => new Map(roomOptions.map((room) => [room.id, room])), [roomOptions]);
  useEffect(() => {
    if (roomId && online && !isRestoring && rooms.isSuccess && !rooms.isFetching && !roomMap.has(roomId)) {
      setRoomId(null);
    }
  }, [roomId, online, isRestoring, rooms.isSuccess, rooms.isFetching, roomMap]);

  const search = useExhibitSearch({ locale, roomId, focused });
  const { raw, items, query } = search;
  const status = getSearchStatus({ raw, committed: search.committed, isRestoring, online, query });
  const retryAt = query.error instanceof ApiException && query.error.retryAfterMs !== null
    ? query.errorUpdatedAt + query.error.retryAfterMs : 0;
  const [, setRetryClock] = useState(0);
  useEffect(() => {
    const remaining = retryAt - Date.now();
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRetryClock(Date.now()), Math.min(remaining, 2147483647));
    return () => clearTimeout(timer);
  }, [retryAt]);

  const mayRetry = online && retryAt <= Date.now() && !query.isFetching;
  const rateLimited = query.error instanceof ApiException && query.error.status === 429;
  const retrySearch = () => {
    if (retryAt <= Date.now()) void query.refetch({ cancelRefetch: false });
  };
  const navigation = useSearchNavigation({
    rooms: roomMap, identity: JSON.stringify([locale, roomId, raw.trim()]), focused, online,
  });
  const label = t('ui.mobile.search.input', 'Tìm kiếm hiện vật');
  const total = status === 'ready' || status === 'empty' ? query.data?.pages[0]?.total : undefined;
  const errorTitle = rateLimited
    ? t('ui.mobile.search.rate-limit', 'Tìm kiếm quá nhanh. Vui lòng thử lại sau.')
    : t('ui.mobile.search.error', 'Không tải được kết quả tìm kiếm');

  const header = (
    <View style={styles.header}>
      <CatalogueHero eyebrow="Aura Museum" title={t('ui.mobile.search.title', 'Khám phá di sản')} />
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel={label}
          placeholder={label}
          placeholderTextColor={theme.muted}
          value={raw}
          onChangeText={search.setRaw}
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
          <CatalogueAction variant="outline" label={t('ui.mobile.search.clear', 'Xóa từ khóa')} onPress={search.clear} />
        ) : null}
      </View>
      <SearchRoomFilter
        rooms={roomOptions}
        selectedRoomId={roomId}
        onSelect={setRoomId}
        status={rooms.isError ? 'error' : rooms.isPending && online && rooms.fetchStatus !== 'paused' ? 'loading' : 'ready'}
        onRetry={online ? () => { void rooms.refetch(); } : undefined}
      />
      {status === 'idle' ? (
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
      {status === 'loading' ? (
        <CatalogueFeedback kind="loading" title={t('ui.mobile.search.loading', 'Đang tìm hiện vật…')} />
      ) : null}
      {status === 'offline' ? (
        <CatalogueFeedback kind="offline"
          title={t('ui.mobile.search.offline', 'Cần kết nối mạng để tìm hiện vật.')} />
      ) : null}
      {status === 'empty' ? (
        <View style={styles.header}>
          <CatalogueFeedback kind="empty"
            title={t('ui.mobile.search.empty', 'Không có kết quả cho “{query}”', { query: search.committed })} />
          {roomId ? <CatalogueAction variant="outline" onPress={() => setRoomId(null)}
            label={t('ui.mobile.search.all-rooms', 'Tất cả phòng')} /> : null}
        </View>
      ) : null}
      {status === 'error' ? (
        <CatalogueFeedback kind="error" title={errorTitle} onRetry={mayRetry ? retrySearch : undefined} />
      ) : null}
      {total !== undefined && !online ? (
        <CatalogueFeedback kind="offline"
          title={t('ui.mobile.search.offline-cached', 'Đang xem kết quả đã tải trong phiên này.')} />
      ) : null}
      {total !== undefined && online && query.isRefetchError ? (
        <CatalogueFeedback kind="error"
          title={rateLimited ? errorTitle : t('ui.mobile.search.refresh-error', 'Chưa cập nhật được kết quả đã tải.')}
          onRetry={mayRetry ? retrySearch : undefined} />
      ) : null}
      {navigation.failedItem ? (
        <CatalogueFeedback kind="error" title={t('ui.mobile.search.destination-error', 'Không mở được hiện vật này')}
          onRetry={online ? navigation.retry : undefined} />
      ) : null}
    </View>
  );

  return (
    <CatalogueSurface edges={['top', 'left', 'right']}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListFooterComponent={total !== undefined && query.hasNextPage && online ? (
          query.isFetchingNextPage ? (
            <CatalogueFeedback kind="loading" title={t('ui.mobile.search.loading-more', 'Đang tải thêm hiện vật…')} />
          ) : query.isFetchNextPageError ? (
            <CatalogueFeedback kind="error"
              title={rateLimited ? errorTitle : t('ui.mobile.search.page-error', 'Không tải được thêm hiện vật.')}
              onRetry={mayRetry ? () => { if (retryAt <= Date.now()) void search.loadMore(); } : undefined} />
          ) : (
            <CatalogueAction variant="outline"
              label={t('ui.mobile.search.load-more', 'Tải thêm hiện vật')}
              onPress={() => { void search.loadMore(); }} />
          )
        ) : null}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        renderItem={({ item }) => (
          <SearchResultCard item={item} roomName={roomMap.get(item.roomId)?.name}
            disabled={navigation.opening} onSelect={() => { void navigation.openExhibit(item); }} />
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
});
