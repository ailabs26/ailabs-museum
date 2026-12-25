import { StyleSheet, Text, View } from 'react-native';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

/** Số mục "01" kèm vạch mảnh và nhãn, như web. Số chỉ để trang trí nên không đọc cho trình đọc màn hình. */
export function SectionIndex({ index, label }: { index: number; label: string }) {
  const theme = useCatalogueTheme();
  return (
    <View style={styles.row}>
      <Text accessible={false} importantForAccessibility="no" aria-hidden
        style={[styles.number, theme.type.italic, { color: theme.bronzeText }]}>
        {String(index).padStart(2, '0')}
      </Text>
      <View style={[styles.rule, { backgroundColor: theme.bronze }]} />
      <Text style={[styles.label, theme.type.label, { color: theme.bronzeText }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  number: { fontSize: 17, lineHeight: 22 },
  rule: { width: 28, height: 1 },
  label: { fontSize: 11, lineHeight: 16, letterSpacing: 2.2, flexShrink: 1 },
});
