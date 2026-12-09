import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueAction } from '@/features/catalogue/CatalogueSurface';
import { RoomCard } from '@/features/catalogue/RoomCard';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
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
  const theme = useCatalogueTheme();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.heading, { color: theme.ink, fontFamily: theme.headingFont }]}>
        {t('ui.mobile.home.rooms-title', 'Phòng trưng bày')}
      </Text>
      <HomeFeedback section="rooms" state={state} onRetry={onRetry} />
      {rooms.slice(0, 2).map((room) => (
        <RoomCard key={room.id} room={localizeRoom(room, locale)} show3d={canVisit3d} />
      ))}
      {rooms.length ? (
        <CatalogueAction label={t('ui.mobile.home.all-rooms', 'Xem tất cả phòng')} href="/rooms" variant="outline" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
});
