import { StyleSheet, View } from 'react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useI18n } from '@/core/i18n/I18nProvider';
import { RoomCard } from '@/features/catalogue/RoomCard';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import { HomeFeedback } from './HomeFeedback';
import type { HomeLoadState } from './useHomeContent';

export function HomeRoomsSection({ rooms, state, onRetry, canVisit3d }: {
  rooms: readonly PublicRoomSummary[];
  state: HomeLoadState;
  onRetry: () => void;
  canVisit3d: boolean;
}) {
  const { locale, t } = useI18n();
  return (
    <View style={styles.section}>
      <SectionHeader index={1}
        eyebrow={t('ui.mobile.home.rooms-eyebrow', 'Không gian trưng bày')}
        title={t('ui.mobile.home.rooms-title', 'Phòng trưng bày')}
        actionLabel={rooms.length ? t('ui.mobile.common.see-all', 'Xem tất cả') : undefined}
        actionAccessibilityLabel={t('ui.mobile.home.all-rooms', 'Xem tất cả phòng')}
        actionHref="/tour"
      />
      <HomeFeedback section="rooms" state={state} onRetry={onRetry} />
      {rooms.slice(0, 2).map((room) => (
        <RoomCard key={room.id} room={localizeRoom(room, locale)} show3d={canVisit3d} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14 },
});
