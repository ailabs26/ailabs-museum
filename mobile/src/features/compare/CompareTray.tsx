import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MuseumImage } from '@/components/ui/MuseumImage';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { VitrineSurface } from '@/components/ui/VitrineSurface';
import { useI18n } from '@/core/i18n/I18nProvider';
import { formatNumber } from '@/core/i18n/format';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { clearCompare, COMPARE_MINIMUM, useCompareSelection } from './compareStore';

/** Khay so sánh phía trên thanh tab; tự ẩn khi khách chưa chọn hiện vật nào. */
export function CompareTray() {
  return useCompareSelection().length ? <VitrineSurface testID="compare-tray"><TrayContent /></VitrineSurface> : null;
}

function TrayContent() {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const selection = useCompareSelection();
  const ready = selection.length >= COMPARE_MINIMUM;
  const label = t('ui.compare.open', 'Mở so sánh ({count})', { count: formatNumber(selection.length, locale) });
  return (
    <View style={[styles.row, { borderTopColor: theme.hairline }]}>
      <View style={styles.thumbs}>
        {selection.map((item) => (
          <MuseumImage key={item.exhibitId} image={item.imageUrl ? { url: item.imageUrl } : null} layoutWidth={36} style={styles.thumb} />
        ))}
      </View>
      {ready ? (
        <Link href="/compare" asChild>
          <Pressable testID="compare-open" accessibilityRole="link" accessibilityLabel={label} style={styles.open}>
            <Text style={[styles.text, theme.type.label, { color: theme.action }]}>{label}</Text>
          </Pressable>
        </Link>
      ) : (
        <Text style={[styles.open, styles.text, theme.type.body, { color: theme.muted }]}>
          {t('ui.compare.hint', 'Chọn 2–3 hiện vật, có thể từ các phòng khác nhau.')}
        </Text>
      )}
      <Pressable testID="compare-clear" accessibilityRole="button"
        accessibilityLabel={t('ui.compare.clear', 'Xóa lựa chọn so sánh')} onPress={clearCompare} style={styles.close}>
        <VisitorIcon name="close" color={theme.ink} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, borderTopWidth: 1, minHeight: 56 },
  thumbs: { flexDirection: 'row', gap: 4 },
  thumb: { width: 36, height: 36, borderRadius: 2 },
  open: { flex: 1, minHeight: 48, justifyContent: 'center' },
  text: { fontSize: 14, lineHeight: 20, textAlignVertical: 'center' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
