import { Tabs } from 'expo-router';
import { useT } from '@/core/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Thanh tab chính của app visitor (MOB-E1-03).
 * 4 tab: Trang chủ · Phòng · Tìm kiếm · Cài đặt.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const t = useT();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('ui.mobile.tabs.home', 'Trang chủ') }} />
      <Tabs.Screen name="rooms" options={{ title: t('ui.mobile.tabs.rooms', 'Phòng') }} />
      <Tabs.Screen name="search" options={{ title: t('ui.mobile.tabs.search', 'Tìm kiếm') }} />
      <Tabs.Screen name="settings" options={{ title: t('ui.mobile.tabs.settings', 'Cài đặt') }} />
    </Tabs>
  );
}
