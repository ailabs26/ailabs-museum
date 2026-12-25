import { Pressable, StyleSheet, Text } from 'react-native';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

/** Nút viên thuốc trên nền kính của phòng 3D, vùng chạm tối thiểu 48dp. */
export function GalleryPill({ label, onPress, primary = false, accessibilityLabel, testID }: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const theme = useCatalogueTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.pill, primary
        ? { backgroundColor: theme.action, borderColor: theme.action }
        : { backgroundColor: 'transparent', borderColor: theme.hairline }]}
    >
      <Text style={[theme.type.label, styles.text, { color: primary ? theme.onAction : theme.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontSize: 13 },
});
