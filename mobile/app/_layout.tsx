import { useEffect } from 'react';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorFallback } from '@/components/feedback/AppErrorFallback';
import { OfflineAware } from '@/components/feedback/OfflineBanner';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import { hydratePreferences } from '@/core/preferences/preferencesStore';
import { nightHeader, pageHeader } from '@/components/layout/MuseumHeader';
import { AuthProvider } from '@/core/auth/AuthProvider';
import { I18nProvider, useT } from '@/core/i18n/I18nProvider';
import { initSentry } from '@/core/observability/sentry';
import { useStartupTiming } from '@/core/observability/startup-timing';
import { QueryProvider } from '@/core/query/QueryProvider';
import { GlobalAudioProvider } from '@/features/audio/GlobalAudioProvider';
import { CatalogueFontsProvider } from '@/features/catalogue/catalogueTheme';
import { SavedProvider } from '@/features/saved/SavedProvider';
import { GuidedTourProvider } from '@/features/tour/GuidedTourProvider';
import { useEditorialFonts } from '@/theme/editorialFonts';
import { ThemeProvider } from '@/theme/ThemeProvider';

// Give a direct link a Tabs entry underneath it so Back has an in-app destination.
export const unstable_settings = { initialRouteName: '(tabs)' };

// Trước khi render, để bắt được cả lỗi lúc khởi động (MOB-E13-01).
initSentry();

function RootStack() {
  const t = useT();
  return (
    <Stack screenOptions={{ headerShown: false, header: pageHeader }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="rooms" />
      <Stack.Screen name="saved" />
      <Stack.Screen name="room/[slug]" options={{ title: t('ui.nav.tour', 'Tham quan 3D') }} />
      <Stack.Screen
        name="catalogue/[slug]"
        options={{ headerShown: true, header: nightHeader, title: t('ui.collection.title', 'Bộ sưu tập') }}
      />
      <Stack.Screen
        name="exhibit/[exhibitId]"
        options={{ headerShown: true, header: nightHeader, title: t('ui.exhibit.page-title', 'Chi tiết hiện vật') }}
      />
      <Stack.Screen name="e/[exhibitId]" />
      <Stack.Screen
        name="posts/[slug]"
        options={{ headerShown: true, title: t('ui.nav.posts', 'Bài viết') }}
      />
      <Stack.Screen
        name="compare"
        options={{ headerShown: true, header: nightHeader, title: t('ui.compare.modal-title', 'So sánh hiện vật') }}
      />
      <Stack.Screen name="search" options={{ headerShown: true, title: t('ui.mobile.tabs.search', 'Tìm kiếm') }} />
      <Stack.Screen name="settings" options={{ headerShown: true, title: t('ui.mobile.tabs.settings', 'Cài đặt') }} />
      <Stack.Screen
        name="scan"
        options={{ headerShown: true, header: nightHeader, title: t('ui.mobile.scan.page-title', 'Quét mã QR') }}
      />
      <Stack.Screen
        name="report/[exhibitId]"
        options={{ headerShown: true, title: t('ui.report.title', 'Báo cáo nội dung') }}
      />
      <Stack.Screen
        name="ar-exhibit"
        options={{ headerShown: true, header: nightHeader, title: t('ui.mobile.ar.page-title', 'Xem trong không gian thực') }}
      />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

/** Lỗi render ở bất kỳ màn nào: hiện màn lỗi có nút thử lại thay vì crash app (MOB-E12-03). */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <AppErrorFallback {...props} />;
}

/**
 * Root layout: providers toàn cục + Stack gốc (MOB-E1-03).
 * Nhóm (tabs) là màn chính; các màn như room/[slug] đẩy lên stack.
 */
export default function RootLayout() {
  useStartupTiming();
  // Đọc sớm tùy chọn rung / chất lượng 3D để áp dụng ngay cả khi khách chưa mở Cài đặt.
  useEffect(() => {
    void hydratePreferences();
  }, []);
  // Không chặn render: dùng Georgia / system sans cho tới khi Newsreader + Plus Jakarta Sans sẵn sàng.
  const fontsLoaded = useEditorialFonts();
  return (
    <SafeAreaProvider>
      <QueryProvider>
        <I18nProvider>
          <AuthProvider>
            <ThemeProvider>
              <CatalogueFontsProvider loaded={fontsLoaded}>
                <StatusBar style="auto" />
                <ToastProvider>
                  {/* Một phiên thuyết minh chung toàn app: nghe tiếp khi chuyển trang (Phase 5). */}
                  <GlobalAudioProvider>
                    <SavedProvider>
                      {/* Hành trình 2D đi theo khách qua nhiều trang hiện vật. */}
                      <GuidedTourProvider>
                        <OfflineAware>
                          <RootStack />
                        </OfflineAware>
                      </GuidedTourProvider>
                    </SavedProvider>
                  </GlobalAudioProvider>
                </ToastProvider>
              </CatalogueFontsProvider>
            </ThemeProvider>
          </AuthProvider>
        </I18nProvider>
      </QueryProvider>
    </SafeAreaProvider>
  );
}
