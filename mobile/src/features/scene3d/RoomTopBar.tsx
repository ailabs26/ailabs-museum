import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

/**
 * Thanh kính nổi của phòng 3D, luôn một hàng kể cả ở màn hình rộng 320: Quay lại · tên phòng · sơ đồ ·
 * đổi 2D/3D · tùy chọn. Chất lượng và VR nằm trong bảng tùy chọn để không chiếm chỗ của khung cảnh.
 */
export function RoomTopBar({ roomName, count, mode, qualityName, onBack, onNavigator, onCycleQuality, onToggleMode, vr }: {
  roomName: string;
  count: number;
  mode: '3d' | '2d';
  qualityName: string;
  onBack?: () => void;
  onNavigator: () => void;
  onCycleQuality: () => void;
  onToggleMode: () => void;
  /** Chỉ có khi máy và chế độ xem dùng được VR. */
  vr?: { ready: boolean; onEnter: () => void };
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const [open, setOpen] = useState(false);
  const immersive = mode === '3d';

  const iconButton = (testID: string, icon: VisitorIconName, label: string, onPress: () => void) => (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <VisitorIcon name={icon} color={theme.ink} size={22} />
    </Pressable>
  );
  const row = (testID: string, icon: VisitorIconName, text: string, label: string, onPress: () => void, disabled = false) => (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress} style={[styles.row, { borderBottomColor: theme.hairline }]}>
      <VisitorIcon name={icon} color={disabled ? theme.muted : theme.ink} size={22} />
      <Text style={[theme.type.medium, styles.rowText, { color: disabled ? theme.muted : theme.ink }]}>{text}</Text>
    </Pressable>
  );

  return (
    <>
      <View testID="gallery-top-bar" style={[styles.bar, theme.cardShadow, { backgroundColor: theme.glass, borderColor: theme.hairline }]}>
        {onBack ? iconButton('gallery-back', 'arrow-back', t('ui.mobile.room.back', 'Quay lại'), onBack) : null}
        <View style={[styles.heading, !onBack && styles.headingOnly]}>
          <Text accessibilityRole="header" numberOfLines={1} style={[theme.type.title, styles.title, { color: theme.ink }]}>{roomName}</Text>
          <Text testID="gallery-count-badge" numberOfLines={1} style={[theme.type.label, styles.count, { color: theme.bronzeText }]}>
            {t('ui.mobile.room.exhibit-count', '{count} hiện vật', { count: String(count) })}
          </Text>
        </View>
        {iconButton('gallery-navigator', 'map-outline', t('ui.minimap.caption', 'Sơ đồ phòng'), onNavigator)}
        {iconButton(immersive ? 'gallery-show-list' : 'gallery-show-scene', immersive ? 'list-outline' : 'cube-outline',
          immersive ? t('ui.mobile.room.show-list', 'Chuyển sang danh sách hiện vật 2D') : t('ui.mobile.room.show-scene', 'Quay lại phòng trưng bày 3D'),
          onToggleMode)}
        {iconButton('gallery-options', 'ellipsis-horizontal', t('ui.mobile.room.options', 'Tùy chọn phòng 3D'), () => setOpen(true))}
      </View>
      <BottomSheet testID="gallery-options-sheet" visible={open} onClose={() => setOpen(false)} title={t('ui.mobile.room.options', 'Tùy chọn phòng 3D')}>
        <View style={styles.rows}>
          {row('gallery-quality-toggle', 'speedometer-outline', t('ui.mobile.room.quality', 'Chất lượng: {quality}', { quality: qualityName }),
            t('ui.mobile.room.quality-label', 'Đổi chất lượng 3D, hiện tại {quality}', { quality: qualityName }), onCycleQuality)}
          {vr ? row('gallery-enter-vr', 'phone-portrait-outline', t('ui.mobile.vr.enter', 'Xem VR'), t('ui.mobile.vr.enter-label', 'Xem phòng bằng kính VR'),
            () => { setOpen(false); vr.onEnter(); }, !vr.ready) : null}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: 28 },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0 },
  headingOnly: { paddingLeft: 14 },
  title: { fontSize: 16, lineHeight: 21 },
  count: { fontSize: 11, lineHeight: 15, letterSpacing: 0.4 },
  rows: { paddingHorizontal: 20, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, fontSize: 16, lineHeight: 22 },
});
