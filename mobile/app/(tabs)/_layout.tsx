
import { useIsFocused } from '@react-navigation/native';
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { MiniAudioBar } from '@/features/audio/MiniAudioBar';
import { CompareTray } from '@/features/compare/CompareTray';
import { FloatingTabBar } from '@/features/navigation/FloatingTabBar';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

export default function TabsLayout() {
  const focused = useIsFocused();
  const [hasOpened, setHasOpened] = useState(focused);
  const t = useT();
  const theme = useCatalogueTheme();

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
      // FloatingTabBar tự vẽ nhãn; icon viền khi chưa chọn, đặc khi đang mở.
      tabBarIcon: ({ color, focused, size }: { color: string; focused: boolean; size: number }) => (
        <VisitorIcon name={name} focused={focused} color={color} size={size} />
      ),
    };
  }

  return (
    // Visited-tab history avoids a browser Back to a Home route that was never visited.
    <Tabs backBehavior={Platform.OS === 'web' ? 'history' : undefined}
      // Thanh nghe thuyết minh nổi ngay trên tab bar khi khách đang nghe dở.
      tabBar={(props) => (
        <View style={{ backgroundColor: theme.background }}>
          <CompareTray />
          <MiniAudioBar />
          <FloatingTabBar {...props} />
        </View>
      )}
      screenOptions={{
      headerShown: false,
      // Android: tránh tab bar bị đẩy lên trên bàn phím khi nhập liệu.
      tabBarHideOnKeyboard: true,
    }}>
      <Tabs.Screen name="index" options={tabOptions(t('ui.mobile.tabs.home', 'Trang chủ'), 'home', 'tab-home')} />
      <Tabs.Screen name="collection" options={tabOptions(t('ui.collection.title', 'Bộ sưu tập'), 'albums', 'tab-collection')} />
      <Tabs.Screen name="tour" options={tabOptions(t('ui.mobile.tabs.tour', 'Tham quan'), 'compass', 'tab-tour')} />
      <Tabs.Screen name="posts" options={tabOptions(t('ui.nav.posts', 'Bài viết'), 'newspaper', 'tab-posts')} />
      <Tabs.Screen name="me" options={tabOptions(t('ui.mobile.tabs.me', 'Của tôi'), 'person', 'tab-me')} />
    </Tabs>
  );
}
