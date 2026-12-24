import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { night } from '@/theme/tokens';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { READING_SCALES, setReadingEnabled, stepReadingScale, useReading } from './readingStore';

/** Bật chế độ đọc (chữ serif lớn, dòng thoáng) và chỉnh cỡ chữ; nhớ cho lần mở sau. */
export function ReadingControls() {
  const t = useT();
  const theme = useCatalogueTheme();
  const { enabled, fontScale } = useReading();
  const label = t('ui.reading.mode', 'Chế độ đọc');
  return (
    <View testID="reading-controls" style={[styles.row, { borderColor: theme.hairline }]}>
      <VisitorIcon name="text-outline" color={theme.bronzeText} size={20} />
      <Text style={[theme.type.label, styles.label, { color: theme.ink }]}>{label}</Text>
      {enabled ? (
        <>
          <Step icon="remove" label={t('ui.reading.smaller', 'Giảm cỡ chữ')} disabled={fontScale === READING_SCALES[0]} onPress={() => void stepReadingScale(-1)} />
          <Text accessibilityLiveRegion="polite" accessibilityLabel={t('ui.reading.size', 'Cỡ chữ {percent}%', { percent: Math.round(fontScale * 100) })}
            style={[theme.type.label, styles.size, { color: theme.ink }]}>{Math.round(fontScale * 100)}%</Text>
          <Step icon="add" label={t('ui.reading.larger', 'Tăng cỡ chữ')} disabled={fontScale === READING_SCALES[READING_SCALES.length - 1]} onPress={() => void stepReadingScale(1)} />
        </>
      ) : null}
      <Switch testID="reading-switch" accessibilityLabel={label} value={enabled} onValueChange={(value) => void setReadingEnabled(value)}
        trackColor={{ false: theme.border, true: theme.bronze }} thumbColor={night.ink} />
    </View>
  );
}

function Step({ icon, label, disabled, onPress }: { icon: VisitorIconName; label: string; disabled: boolean; onPress: () => void }) {
  const theme = useCatalogueTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[styles.step, { opacity: disabled ? 0.4 : 1 }]}>
      <VisitorIcon name={icon} color={theme.ink} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderBottomWidth: 1, minHeight: 60 },
  label: { flex: 1, fontSize: 15, lineHeight: 21 },
  size: { fontSize: 14, lineHeight: 20, minWidth: 40, textAlign: 'center' },
  step: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
