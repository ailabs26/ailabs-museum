
import { BottomTabBar } from '@react-navigation/bottom-tabs';
import { useIsFocused } from '@react-navigation/native';
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { MiniAudioBar } from '@/features/audio/MiniAudioBar';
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
          style={[focused ? theme.type.bold : theme.type.medium,
            { color, fontSize: 11, letterSpacing: 0.2, textAlign: 'center', alignSelf: 'stretch' }]}
        >
          {title}
        </Text>
      ),
      tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => (
        <View style={{ minWidth: 44, alignItems: 'center', gap: 4 }}>
          {/* Indicator thanh mảnh màu đồng phía trên icon tab đang chọn. */}
          <View testID={focused ? `${testID}-indicator` : undefined}
            style={{ width: 18, height: 2, borderRadius: 1, backgroundColor: focused ? theme.bronze : 'transparent' }} />
          <VisitorIcon name={name} focused={focused} color={color} size={22} />
        </View>
      ),
    };
  }

  return (
    // Visited-tab history avoids a browser Back to a Home route that was never visited.
    <Tabs backBehavior={Platform.OS === 'web' ? 'history' : undefined}
      // Thanh nghe thuyết minh nổi ngay trên tab bar khi khách đang nghe dở (Phase 5).
      tabBar={(props) => (
        <View style={{ backgroundColor: theme.background }}>
          <MiniAudioBar />
          <BottomTabBar {...props} />
        </View>
      )}
      screenOptions={{
      headerShown: false,
      // Android: tránh tab bar bị đẩy lên trên bàn phím ở tab Tìm kiếm.
      tabBarHideOnKeyboard: true,
      tabBarLabelPosition: 'below-icon',
      tabBarActiveTintColor: theme.action,
      tabBarInactiveTintColor: theme.muted,
      tabBarItemStyle: { minHeight: 48, paddingHorizontal: 2 },
      tabBarStyle: {
        backgroundColor: theme.paper,
        // Đường kẻ tóc 1px + shadow mềm thay cho viền đặc.
        borderTopColor: theme.hairline,
        borderTopWidth: 1,
        ...theme.cardShadow,
        shadowOffset: { width: 0, height: -4 },
        height: 39 + Math.ceil(32 * Math.max(1, fontScale)) + bottom,
      },
    }}>
      <Tabs.Screen name="index" options={tabOptions(t('ui.mobile.tabs.home', 'Trang chủ'), 'home', 'tab-home')} />
      <Tabs.Screen name="rooms" options={tabOptions(t('ui.mobile.tabs.rooms', 'Phòng'), 'easel', 'tab-rooms')} />
      <Tabs.Screen name="search" options={tabOptions(t('ui.mobile.tabs.search', 'Tìm kiếm'), 'search', 'tab-search')} />
      <Tabs.Screen name="settings" options={tabOptions(t('ui.mobile.tabs.settings', 'Cài đặt'), 'settings', 'tab-settings')} />
    </Tabs>
  );
}
