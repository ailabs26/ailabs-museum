
import { useIsFocused } from '@react-navigation/native';
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { MiniAudioBar } from '@/features/audio/MiniAudioBar';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { FloatingTabBar } from '@/features/navigation/FloatingTabBar';

export default function TabsLayout() {
  const focused = useIsFocused();
  const [hasOpened, setHasOpened] = useState(focused);
  const theme = useCatalogueTheme();
  const t = useT();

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
      // FloatingTabBar tự vẽ nhãn; icon outline khi chưa chọn, đặc khi nổi trong vòng tròn.
      tabBarIcon: ({ color, focused, size }: { color: string; focused: boolean; size: number }) => (
        <VisitorIcon name={name} focused={focused} color={color} size={size} />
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
          <FloatingTabBar {...props} />
        </View>
      )}
      screenOptions={{
      headerShown: false,
      // Android: tránh tab bar bị đẩy lên trên bàn phím ở tab Tìm kiếm.
      tabBarHideOnKeyboard: true,
    }}>
      <Tabs.Screen name="index" options={tabOptions(t('ui.mobile.tabs.home', 'Trang chủ'), 'home', 'tab-home')} />
      <Tabs.Screen name="rooms" options={tabOptions(t('ui.mobile.tabs.rooms', 'Phòng'), 'easel', 'tab-rooms')} />
      <Tabs.Screen name="search" options={tabOptions(t('ui.mobile.tabs.search', 'Tìm kiếm'), 'search', 'tab-search')} />
      <Tabs.Screen name="saved" options={tabOptions(t('ui.mobile.tabs.saved', 'Đã lưu'), 'bookmark', 'tab-saved')} />
      <Tabs.Screen name="settings" options={tabOptions(t('ui.mobile.tabs.settings', 'Cài đặt'), 'settings', 'tab-settings')} />
    </Tabs>
  );
}
