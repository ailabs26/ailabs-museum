
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

export function SettingsSection({ title, icon, children }: {
  title: string;
  icon: VisitorIconName;
  children: ReactNode;
}) {
  const theme = useCatalogueTheme();
  return (
    <View style={{
      backgroundColor: theme.paper,
      borderColor: theme.border,
      borderWidth: 1,
      borderRadius: 16,
      padding: 16,
      gap: 12,
    }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <VisitorIcon name={icon} color={theme.action} size={22} />
        <Text accessibilityRole="header" style={{
          color: theme.ink, fontFamily: theme.headingFont, fontSize: 20, fontWeight: '700', flex: 1,
        }}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}
