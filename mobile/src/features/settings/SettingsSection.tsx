import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

/**
 * Nhóm cài đặt kiểu inset grouped (Phase 7): thẻ nền paper, viền hairline, bóng mềm; tiêu đề kèm icon
 * trong ô vuông bo tròn màu đồng nhạt. Dùng `SettingsDivider` để kẻ mảnh giữa các dòng trong nhóm.
 */
export function SettingsSection({ title, icon, children }: {
  title: string;
  icon: VisitorIconName;
  children: ReactNode;
}) {
  const theme = useCatalogueTheme();
  return (
    <View style={[styles.card, theme.cardShadow, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
      <View style={styles.header}>
        <View style={[styles.iconTile, { backgroundColor: theme.bronzeSoft }]}>
          <VisitorIcon name={icon} color={theme.bronzeText} size={18} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, theme.type.heading, { color: theme.ink }]}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** Đường kẻ mảnh 1px giữa các dòng trong một nhóm cài đặt. */
export function SettingsDivider() {
  const theme = useCatalogueTheme();
  return <View style={[styles.divider, { backgroundColor: theme.hairline }]} />;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconTile: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 19, lineHeight: 25 },
  divider: { height: 1, marginVertical: 2 },
});
