import { StyleSheet, Text, View } from 'react-native';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { LOCALES } from '@/core/i18n/locales';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';

/** Dải số liệu thật của bảo tàng ngay dưới hero; mục chưa có dữ liệu thì không hiện. */
export function HomeStats({ rooms }: { rooms?: readonly PublicRoomSummary[] }) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const exhibits = rooms?.reduce((sum, room) => sum + (room.exhibitCount ?? 0), 0) ?? 0;
  const stats = [
    { value: rooms?.length ?? 0, label: t('ui.home.stats.rooms', 'Phòng trưng bày ảo') },
    { value: exhibits, label: t('ui.mobile.home.stats-exhibits', 'Hiện vật') },
    { value: LOCALES.length, label: t('ui.home.stats.languages', 'Ngôn ngữ') },
  ].filter(({ value }) => value > 0);
  return (
    <View testID="home-stats" style={[styles.row, { borderColor: theme.hairline }]}>
      {stats.map(({ value, label }) => (
        <View key={label} accessible accessibilityLabel={`${formatNumber(value, locale)} ${label}`} style={styles.item}>
          <Text style={[theme.type.display, styles.value, { color: theme.ink }]}>{formatNumber(value, locale)}</Text>
          <Text style={[theme.type.body, styles.label, { color: theme.muted }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16, borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 20 },
  item: { flex: 1, gap: 2 },
  value: { fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  label: { fontSize: 13, lineHeight: 18 },
});
