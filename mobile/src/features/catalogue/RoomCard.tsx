import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import { CatalogueAction } from './CatalogueSurface';
import { useCatalogueTheme } from './catalogueTheme';

export function RoomCard({ room, renderOfflineControl, show3d = true }: {
  room: PublicRoomSummary;
  renderOfflineControl?: (style: ViewStyle) => ReactNode;
  show3d?: boolean;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const catalogue = t('ui.mobile.rooms.open-catalogue', 'Xem danh sách hiện vật');
  const open3d = t('ui.mobile.catalogue.open-3d', 'Tham quan 3D');
  const params = { slug: room.slug };

  return (
    <View
      testID={`room-card-${room.id}`}
      style={[styles.card, { backgroundColor: theme.paper, borderColor: theme.border }]}
    >
      <View style={[styles.accent, { backgroundColor: theme.bronze }]} />
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: theme.ink, fontFamily: theme.headingFont }]}
      >
        {room.name}
      </Text>
      {room.description?.trim() ? (
        <Text numberOfLines={3} style={[styles.description, { color: theme.muted }]}>{room.description}</Text>
      ) : null}
      <View style={styles.actions}>
        <CatalogueAction label={catalogue} accessibilityLabel={`${catalogue} · ${room.name}`}
          href={{ pathname: '/catalogue/[slug]', params }} testID={`open-catalogue-${room.slug}`} />
        {show3d ? (
          <CatalogueAction label={open3d} accessibilityLabel={`${open3d} · ${room.name}`}
            href={{ pathname: '/room/[slug]', params }} variant="outline" />
        ) : null}
      </View>
      {renderOfflineControl?.({ ...styles.offline, borderColor: theme.border })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  accent: { width: 28, height: 2, borderRadius: 1 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  description: { fontSize: 16, lineHeight: 24 },
  actions: { paddingTop: 8, gap: 8 },
  offline: { borderTopWidth: 1, paddingTop: 8 },
});
