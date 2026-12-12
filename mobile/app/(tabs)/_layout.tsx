
import { useIsFocused } from '@react-navigation/native';
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

export default function TabsLayout() {
  const focused = useIsFocused();
  const [hasOpened, setHasOpened] = useState(focused);
  const theme = useCatalogueTheme();
  const t = useT();
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  useEffect(() => {
    if (focused) setHasOpened(true);
  }, [focused]);

  // The cold-link Back anchor can mount before it is visited. Start tabs on first focus, then keep their state.
  if (!focused && !hasOpened) return null;

  function tabOptions(title: string, name: VisitorIconName, testID: string) {
    return {
      title,
      tabBarAccessibilityLabel: title,
      tabBarButtonTestID: testID,
      tabBarLabel: ({ color, focused }: { color: string; focused: boolean }) => (
        // Một dòng + co chữ: tab bar chỉ cao đủ 1 dòng nhãn, nhãn dài ("Paramètres") ở font scale 2 không bị cắt.
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ color, fontSize: 12, fontWeight: focused ? '700' : '500', textAlign: 'center', alignSelf: 'stretch' }}
        >
          {title}
        </Text>
      ),
      tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => (
        <View style={{
          minWidth: 42, paddingVertical: 2, alignItems: 'center', borderRadius: 20,
          backgroundColor: focused ? theme.sand : 'transparent',
        }}>
          <VisitorIcon name={name} focused={focused} color={color} size={24} />
        </View>
      ),
    };
  }

  return (
    // Visited-tab history avoids a browser Back to a Home route that was never visited.
    <Tabs backBehavior={Platform.OS === 'web' ? 'history' : undefined} screenOptions={{
      headerShown: false,
      // Android: tránh tab bar bị đẩy lên trên bàn phím ở tab Tìm kiếm.
      tabBarHideOnKeyboard: true,
      tabBarLabelPosition: 'below-icon',
      tabBarActiveTintColor: theme.action,
      tabBarInactiveTintColor: theme.muted,
      tabBarItemStyle: { minHeight: 48, paddingHorizontal: 2 },
      tabBarStyle: {
        backgroundColor: theme.paper,
        borderTopColor: theme.border,
        height: 35 + Math.ceil(32 * Math.max(1, fontScale)) + bottom,
      },
    }}>
      <Tabs.Screen name="index" options={tabOptions(t('ui.mobile.tabs.home', 'Trang chủ'), 'home', 'tab-home')} />
      <Tabs.Screen name="rooms" options={tabOptions(t('ui.mobile.tabs.rooms', 'Phòng'), 'easel', 'tab-rooms')} />
      <Tabs.Screen name="search" options={tabOptions(t('ui.mobile.tabs.search', 'Tìm kiếm'), 'search', 'tab-search')} />
      <Tabs.Screen name="settings" options={tabOptions(t('ui.mobile.tabs.settings', 'Cài đặt'), 'settings', 'tab-settings')} />
    </Tabs>
  );
}
