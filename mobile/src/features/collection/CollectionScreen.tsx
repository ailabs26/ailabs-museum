import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { NightTopBar, TopBarLink } from '@/components/layout/NightTopBar';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { isWaitingForNetwork, useRoomsQuery } from '@/features/catalogue/room-queries';
import { night } from '@/theme/tokens';
import { RoomCatalogue } from './RoomCatalogue';
import { RoomPickerSheet } from './RoomPickerSheet';

/** Tab Bộ sưu tập: chạm tên phòng để đổi phòng mà không rời màn. */
export function CollectionScreen() {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const query = useRoomsQuery();
  const [picked, setPicked] = useState<string>();
  const [picking, setPicking] = useState(false);
  const rooms = query.data ?? [];
  // Phòng đã chọn có thể vừa bị gỡ khỏi trang công khai: quay về phòng đầu.
  const room = rooms.find((item) => item.slug === picked) ?? rooms[0];
  const roomName = room && localizeRoom(room, locale).name;

  let feedback;
  if (isWaitingForNetwork(query)) {
    feedback = <CatalogueFeedback kind="offline"
      title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')} />;
  } else if (query.isPending) {
    feedback = <CatalogueFeedback kind="loading" skeleton="exhibit" title={t('ui.rooms.loading', 'Đang tải danh sách phòng…')} />;
  } else if (query.data === undefined) {
    feedback = <CatalogueFeedback kind="error" title={t('ui.rooms.load-error', 'Không tải được danh sách phòng')}
      description={t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.')}
      onRetry={() => void query.refetch()} />;
  } else if (!room) {
    feedback = <CatalogueFeedback kind="empty" title={t('ui.rooms.empty', 'Chưa có phòng trưng bày công khai.')} />;
  }

  return (
    <>
      <NightTopBar actions={(
        <>
          <TopBarLink testID="collection-search" icon="search-outline" href="/search" label={t('ui.mobile.tabs.search', 'Tìm kiếm')} />
          <TopBarLink testID="collection-scan" icon="qr-code-outline" href="/scan" label={t('ui.mobile.home.scan', 'Quét mã QR hiện vật')} />
        </>
      )}>
        {roomName ? (
          <Pressable testID="collection-room" accessibilityRole="button" onPress={() => setPicking(true)} style={styles.room}
            accessibilityLabel={`${t('ui.collection.pick-room-aria', 'Chọn phòng trưng bày')} · ${roomName}`}>
            <Text numberOfLines={1} style={[styles.name, theme.type.heading, { color: night.ink }]}>{roomName}</Text>
            <VisitorIcon name="chevron-down" color={night.gold} size={18} />
          </Pressable>
        ) : (
          <Text accessibilityRole="header" style={[styles.name, theme.type.heading, { color: night.ink }]}>
            {t('ui.collection.title', 'Bộ sưu tập')}
          </Text>
        )}
      </NightTopBar>
      <CatalogueSurface edges={['left', 'right']}>
        {feedback ? <ScrollView contentContainerStyle={styles.feedback}>{feedback}</ScrollView> : null}
        {room ? <RoomCatalogue key={room.slug} slug={room.slug} /> : null}
      </CatalogueSurface>
      <RoomPickerSheet visible={picking} rooms={rooms} selectedSlug={room?.slug} onSelect={setPicked} onClose={() => setPicking(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  room: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  name: { fontSize: 20, lineHeight: 26, flexShrink: 1 },
  feedback: { padding: 16 },
});
