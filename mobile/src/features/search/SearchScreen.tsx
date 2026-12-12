import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { ApiException } from '@/core/api/api-error';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useIsOnline } from '@/core/network/online-status';
import { formatNumber } from '@/core/i18n/format';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueAction, CataloguePageHeader, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { getExhibitCapabilities } from '@/features/catalogue/exhibitCapabilities';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { roomKeys, useRoomsQuery } from '@/features/catalogue/room-queries';
import type { PublicRoomPayload } from '@/features/scene3d/museumTypes';
import { useRecentSearches } from './recentSearchStore';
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
  const { raw, items, query, retryAt } = search;
  const status = getSearchStatus({ raw, committed: search.committed, isRestoring, online, query });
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
  const recent = useRecentSearches();
  const addRecent = recent.add;
  useEffect(() => {
    if (status === 'ready' && search.committed) addRecent(search.committed);
  }, [status, search.committed, addRecent]);
  const client = useQueryClient();
  // Badge Audio/3D chỉ khi dữ liệu phòng đã có sẵn trong cache (API tìm kiếm không trả năng lực hiện vật).
  const capabilitiesOf = (exhibitId: string, roomId: string) => {
    const slug = roomMap.get(roomId)?.slug;
    const room = slug ? client.getQueryData<PublicRoomPayload>(roomKeys.detail(slug)) : undefined;
    const exhibit = room?.exhibits.find((entry) => entry.id === exhibitId);
    return exhibit ? getExhibitCapabilities(exhibit) : undefined;
  };
  const label = t('ui.mobile.search.input', 'Tìm kiếm hiện vật');
  const total = status === 'ready' || status === 'empty' ? query.data?.pages[0]?.total : undefined;
  const errorTitle = rateLimited
    ? t('ui.mobile.search.rate-limit', 'Tìm kiếm quá nhanh. Vui lòng thử lại sau.')
    : t('ui.mobile.search.error', 'Không tải được kết quả tìm kiếm');

  const header = (
    <View style={styles.header}>
      <CataloguePageHeader testID="search-heading" eyebrow="Aura Museum" title={t('ui.mobile.search.title', 'Khám phá di sản')} />
      <View style={[styles.searchBar, {
        backgroundColor: theme.paper, borderColor: inputFocused ? theme.focus : theme.border, borderWidth: inputFocused ? 2 : 1,
      }]}>
        <VisitorIcon name="search" color={theme.muted} size={20} />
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
          style={[styles.input, theme.type.body, { color: theme.ink }]}
        />
        {raw.length ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('ui.mobile.search.clear', 'Xóa từ khóa')}
            onPress={search.clear} style={styles.barButton}>
            <VisitorIcon name="close-circle" color={theme.muted} size={20} />
          </Pressable>
        ) : null}
        <View style={[styles.barDivider, { backgroundColor: theme.hairline }]} />
        <Link href="/scan" asChild>
          <Pressable testID="search-scan" accessibilityRole="link"
            accessibilityLabel={t('ui.mobile.home.scan', 'Quét mã QR hiện vật')} style={styles.barButton}>
            <VisitorIcon name="qr-code-outline" color={theme.ink} size={20} />
          </Pressable>
        </Link>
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
          <Text style={[styles.hint, { color: theme.muted }]}>
            {t('ui.mobile.search.hint', 'Nhập tên hoặc mô tả để tìm hiện vật.')}
          </Text>
          {recent.terms.length ? (
            <View testID="search-recent" style={styles.group}>
              <Text accessibilityRole="header" style={[styles.groupTitle, theme.type.label, { color: theme.bronzeText }]}>
                {t('ui.mobile.search.recent', 'Tìm kiếm gần đây').toUpperCase()}
              </Text>
              <View style={styles.chips}>
                {recent.terms.map((term) => (
                  <View key={term} style={[styles.chip, { borderColor: theme.border, backgroundColor: theme.paper }]}>
                    <Pressable accessibilityRole="button" accessibilityLabel={term}
                      onPress={() => search.submit(term)} style={styles.chipBody}>
                      <VisitorIcon name="time-outline" color={theme.muted} size={16} />
                      <Text numberOfLines={1} style={[styles.chipText, theme.type.medium, { color: theme.ink }]}>{term}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button"
                      accessibilityLabel={t('ui.mobile.search.recent-remove', 'Xóa “{term}” khỏi tìm kiếm gần đây', { term })}
                      onPress={() => recent.remove(term)} style={styles.chipRemove}>
                      <VisitorIcon name="close" color={theme.muted} size={16} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {roomOptions.length ? (
            <View testID="search-rooms" style={styles.group}>
              <Text accessibilityRole="header" style={[styles.groupTitle, theme.type.label, { color: theme.bronzeText }]}>
                {t('ui.mobile.search.by-room', 'Khám phá theo phòng').toUpperCase()}
              </Text>
              <View style={styles.chips}>
                {roomOptions.map((room) => (
                  <Link key={room.id} href={{ pathname: '/catalogue/[slug]', params: { slug: room.slug } }} asChild>
                    <Pressable accessibilityRole="link" accessibilityLabel={room.name}
                      style={{ ...styles.chip, ...styles.chipBody, borderColor: theme.border, backgroundColor: theme.paper }}>
                      <VisitorIcon name="easel" color={theme.bronzeText} size={16} />
                      <Text numberOfLines={1} style={[styles.chipText, theme.type.medium, { color: theme.ink }]}>{room.name}</Text>
                    </Pressable>
                  </Link>
                ))}
              </View>
            </View>
          ) : null}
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
          ) : !mayRetry ? null : (
            <CatalogueAction variant="outline"
              label={t('ui.mobile.search.load-more', 'Tải thêm hiện vật')}
              onPress={() => { void search.loadMore(); }} />
          )
        ) : null}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        renderItem={({ item }) => (
          <SearchResultCard item={item} roomName={roomMap.get(item.roomId)?.name}
            capabilities={capabilitiesOf(item.id, item.roomId)}
            disabled={navigation.opening} onSelect={() => { void navigation.openExhibit(item); }} />
        )}
      />
    </CatalogueSurface>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 24 },
  header: { gap: 16 },
  searchBar: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: 999, paddingLeft: 16, paddingRight: 4, gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 10, fontSize: 16 },
  barButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  barDivider: { width: 1, height: 24 },
  hint: { fontSize: 15, lineHeight: 22 },
  group: { gap: 10 },
  groupTitle: { fontSize: 12, lineHeight: 16, letterSpacing: 1.2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 999, maxWidth: '100%' },
  chipBody: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingLeft: 14, paddingRight: 10, flexShrink: 1 },
  chipText: { fontSize: 14, lineHeight: 20, flexShrink: 1 },
  chipRemove: { width: 40, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingRight: 4 },
});
