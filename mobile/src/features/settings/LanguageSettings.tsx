
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import { toBcp47 } from '@/core/i18n/format';
import { LOCALES, type AppLocale } from '@/core/i18n/locales';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

export function LanguageSettings() {
  const theme = useCatalogueTheme();
  const { locale, setLocale } = useI18n();
  const [focused, setFocused] = useState<AppLocale | null>(null);

  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {LOCALES.map((item) => {
        const selected = item.code === locale;
        return (
          <Pressable
            key={item.code}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={item.label}
            accessibilityLanguage={toBcp47(item.code)}
            onPress={() => { if (!selected) setLocale(item.code); }}
            onFocus={() => setFocused(item.code)}
            onBlur={() => setFocused(null)}
            style={{
              minHeight: 48,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              borderWidth: 2,
              borderColor: focused === item.code ? theme.focus : selected ? theme.action : theme.border,
              backgroundColor: selected ? theme.sand : theme.paper,
            }}
          >
            <Text style={{ flex: 1, color: theme.ink, fontSize: 16, fontWeight: selected ? '700' : '400' }}>
              {item.label}
            </Text>
            {selected ? <VisitorIcon name="checkmark" color={theme.action} size={20} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
