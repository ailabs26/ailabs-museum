import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import { formatNumber } from '@/core/i18n/format';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useOptionalSaved } from '@/features/saved/SavedProvider';
import { SettingsSection } from './SettingsSection';

/** Lối tắt từ Cài đặt tới "Hiện vật của tôi" kèm số mục đã lưu / đã xem. Ẩn khi không có SavedProvider. */
export function SavedShortcut() {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const saved = useOptionalSaved();
  if (!saved) return null;
  const title = t('ui.mobile.settings.saved', 'Hiện vật đã lưu & lịch sử');
  const summary = t('ui.mobile.settings.saved-summary', '{saved} đã lưu · {recent} đã xem gần đây', {
    saved: formatNumber(saved.saved.length, locale),
    recent: formatNumber(saved.recent.length, locale),
  });
  return (
    <SettingsSection title={t('ui.mobile.settings.library', 'Thư viện của bạn')} icon="heart-outline">
      <Link href="/saved" asChild>
        <Pressable testID="settings-saved" accessibilityRole="link" accessibilityLabel={`${title} · ${summary}`}
          style={styles.row}>
          <View style={styles.copy}>
            <Text style={[styles.label, theme.type.medium, { color: theme.ink }]}>{title}</Text>
            <Text style={[styles.caption, { color: theme.muted }]}>{summary}</Text>
          </View>
          <VisitorIcon name="chevron-forward" color={theme.muted} size={18} />
        </Pressable>
      </Link>
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  copy: { flex: 1, gap: 2 },
  label: { fontSize: 16, lineHeight: 22 },
  caption: { fontSize: 14, lineHeight: 20 },
});
