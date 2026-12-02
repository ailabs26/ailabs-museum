import { Pressable, Text, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import { LOCALES } from '@/core/i18n/locales';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Mục "Ngôn ngữ" trong Cài đặt (MOB-E10-02): chọn 1 trong 6 ngôn ngữ, áp dụng ngay không cần
 * khởi động lại. Nhóm radio để VoiceOver/TalkBack đọc "đã chọn".
 */
export function LanguageSettings() {
  const theme = useTheme();
  const { locale, setLocale, t } = useI18n();
  return (
    <View style={{ gap: theme.spacing.xs }} accessibilityRole="radiogroup">
      <Text
        accessibilityRole="header"
        style={{ color: theme.colors.text, fontSize: theme.fontSize.md, fontWeight: '700' }}
      >
        {t('ui.mobile.settings.language', 'Ngôn ngữ')}
      </Text>
      {LOCALES.map((item) => {
        const selected = item.code === locale;
        return (
          <Pressable
            key={item.code}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={item.label}
            onPress={() => setLocale(item.code)}
            style={{
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radius.md,
              borderWidth: 1,
              borderColor: selected ? theme.colors.primary : theme.colors.border,
              backgroundColor: theme.colors.surface,
            }}
          >
            <Text style={{ color: theme.colors.text, fontWeight: selected ? '700' : '400' }}>
              {selected ? '✓ ' : ''}
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
