import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { setPreference, usePreferences, type QualityPreference } from '@/core/preferences/preferencesStore';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { SettingsDivider, SettingsSection } from './SettingsSection';

/**
 * Tùy chọn trải nghiệm (Phase 7): bật/tắt phản hồi rung và chất lượng 3D mặc định khi mở phòng.
 * Lưu trên máy; rung vẫn tự tắt khi hệ thống bật Giảm chuyển động.
 */
export function PreferencesSettings() {
  const t = useT();
  const theme = useCatalogueTheme();
  const { haptics, quality } = usePreferences();
  const hapticsLabel = t('ui.mobile.settings.haptics', 'Phản hồi rung');
  const qualityLabel = t('ui.mobile.settings.quality', 'Chất lượng 3D mặc định');
  const options: { value: QualityPreference; label: string }[] = [
    { value: 'auto', label: t('ui.mobile.settings.quality-auto', 'Tự động') },
    { value: 'high', label: t('ui.mobile.settings.quality-high', 'Cao') },
    { value: 'balanced', label: t('ui.mobile.settings.quality-balanced', 'Trung bình') },
    { value: 'low', label: t('ui.mobile.settings.quality-low', 'Thấp') },
  ];

  return (
    <SettingsSection title={t('ui.mobile.settings.preferences', 'Trải nghiệm')} icon="sparkles-outline">
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={[styles.label, theme.type.medium, { color: theme.ink }]}>{hapticsLabel}</Text>
          <Text style={[styles.caption, { color: theme.muted }]}>
            {t('ui.mobile.settings.haptics-caption', 'Rung nhẹ khi chọn hiện vật và điểm khám phá.')}
          </Text>
        </View>
        <Switch
          testID="settings-haptics"
          accessibilityLabel={hapticsLabel}
          value={haptics}
          onValueChange={(value) => setPreference('haptics', value)}
          trackColor={{ true: theme.action, false: theme.border }}
          thumbColor={theme.paper}
          ios_backgroundColor={theme.border}
        />
      </View>
      <SettingsDivider />
      <View style={styles.block}>
        <Text style={[styles.label, theme.type.medium, { color: theme.ink }]}>{qualityLabel}</Text>
        <Text style={[styles.caption, { color: theme.muted }]}>
          {t('ui.mobile.settings.quality-caption', 'Tự động chọn theo máy; chọn Thấp để tiết kiệm pin.')}
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={qualityLabel}
          style={[styles.segment, { borderColor: theme.border, backgroundColor: theme.background }]}>
          {options.map(({ value, label }) => {
            const selected = value === quality;
            return (
              <Pressable
                key={value}
                testID={`settings-quality-${value}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={label}
                onPress={() => setPreference('quality', value)}
                style={[styles.option, selected && { backgroundColor: theme.action }]}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                  style={[styles.optionText, theme.type.bold, { color: selected ? theme.onAction : theme.ink }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  copy: { flex: 1, gap: 2 },
  block: { gap: 8 },
  label: { fontSize: 16, lineHeight: 22 },
  caption: { fontSize: 14, lineHeight: 20 },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 999, padding: 3, gap: 2, marginTop: 4 },
  option: { flex: 1, minHeight: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  optionText: { fontSize: 14, lineHeight: 20 },
});
