import { StyleSheet, Text, View } from 'react-native';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { VisitorIcon, type VisitorIconName } from './VisitorIcon';

export type MediaBadgeKind = '3d' | 'ar' | 'audio' | 'hotspots' | 'offline';

const icons: Record<MediaBadgeKind, VisitorIconName> = {
  '3d': 'cube-outline',
  ar: 'scan-outline',
  audio: 'headset-outline',
  hotspots: 'sparkles-outline',
  offline: 'cloud-done-outline',
};

/**
 * Pill badge năng lực nhỏ (3D / AR / Audio / Hotspots / Offline). `tone="overlay"` dùng nền kính
 * tối khi đặt chồng lên ảnh; mặc định nền đồng nhạt trên card sáng.
 */
export function MediaBadge({ kind, label, tone = 'soft' }: {
  kind: MediaBadgeKind;
  label: string;
  tone?: 'soft' | 'overlay';
}) {
  const theme = useCatalogueTheme();
  const overlay = tone === 'overlay';
  const color = overlay ? theme.onCharcoal : theme.bronzeText;
  return (
    <View
      testID={`media-badge-${kind}`}
      accessible
      accessibilityLabel={label}
      style={[styles.pill, {
        backgroundColor: overlay ? 'rgba(11, 18, 16, 0.72)' : theme.bronzeSoft,
        borderColor: overlay ? theme.glassOnDarkBorder : 'transparent',
      }]}
    >
      <VisitorIcon name={icons[kind]} color={color} size={13} />
      <Text numberOfLines={1} style={[styles.label, theme.type.label, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 1,
  },
  label: { fontSize: 11, lineHeight: 14, letterSpacing: 0.3 },
});
