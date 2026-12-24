import { useId, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

/** Ô nhập có nhãn luôn hiện; lỗi đọc ngay cho trình đọc màn hình. */
export function FormField({ label, error, multiline, style, onFocus, onBlur, ...input }: TextInputProps & { label: string; error?: string | null }) {
  const theme = useCatalogueTheme();
  const [focused, setFocused] = useState(false);
  const id = useId();
  return (
    <View style={styles.field}>
      <Text nativeID={id} style={[theme.type.label, styles.label, { color: theme.ink }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={id}
        placeholderTextColor={theme.muted}
        selectionColor={theme.bronze}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        {...input}
        onFocus={(event) => { setFocused(true); onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); onBlur?.(event); }}
        style={[theme.type.body, styles.input, multiline && styles.multiline, {
          color: theme.ink, backgroundColor: theme.paper,
          borderColor: error ? theme.error : focused ? theme.focus : theme.controlBorder, borderWidth: focused ? 2 : 1,
        }, style]}
      />
      {error ? <Text accessibilityRole="alert" style={[theme.type.body, styles.error, { color: theme.error }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 14, lineHeight: 20 },
  input: { minHeight: 48, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  multiline: { minHeight: 120 },
  error: { fontSize: 14, lineHeight: 20 },
});
