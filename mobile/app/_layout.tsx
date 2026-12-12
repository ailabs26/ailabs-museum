import { useEffect } from 'react';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorFallback } from '@/components/feedback/AppErrorFallback';
import { OfflineAware } from '@/components/feedback/OfflineBanner';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import { hydratePreferences } from '@/core/preferences/preferencesStore';
import { AuthProvider } from '@/core/auth/AuthProvider';
import { I18nProvider, useT } from '@/core/i18n/I18nProvider';
import { initSentry } from '@/core/observability/sentry';
import { useStartupTiming } from '@/core/observability/startup-timing';
import { QueryProvider } from '@/core/query/QueryProvider';
import { GlobalAudioProvider } from '@/features/audio/GlobalAudioProvider';
import { CatalogueFontsProvider } from '@/features/catalogue/catalogueTheme';
import { SavedProvider } from '@/features/saved/SavedProvider';
import { useEditorialFonts } from '@/theme/editorialFonts';
import { ThemeProvider } from '@/theme/ThemeProvider';

// Give a direct link a Tabs entry underneath it so Back has an in-app destination.
export const unstable_settings = { initialRouteName: '(tabs)' };

// Trước khi render, để bắt được cả lỗi lúc khởi động (MOB-E13-01).
initSentry();

function RootStack() {
  const t = useT();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="room/[slug]"
        options={{ headerShown: true, title: t('ui.mobile.tabs.rooms', 'Phòng') }}
      />
      <Stack.Screen
        name="catalogue/[slug]"
        options={{ headerShown: true, title: t('ui.mobile.catalogue.title', 'Danh sách hiện vật') }}
      />
      <Stack.Screen
        name="exhibit/[exhibitId]"
        options={{ headerShown: true, title: t('ui.exhibit.page-title', 'Chi tiết hiện vật') }}
      />
      <Stack.Screen name="e/[exhibitId]" />
      <Stack.Screen
        name="scan"
        options={{ headerShown: true, title: t('ui.mobile.scan.page-title', 'Quét mã QR') }}
      />
      <Stack.Screen
        name="saved"
        options={{ headerShown: true, title: t('ui.mobile.saved.page-title', 'Hiện vật của tôi') }}
      />
      <Stack.Screen
        name="report/[exhibitId]"
        options={{ headerShown: true, title: t('ui.report.title', 'Báo cáo nội dung') }}
      />
      <Stack.Screen
        name="spike-3d"
        options={{ headerShown: true, title: 'Spike 3D (MOB-E6-01)' }}
      />
      <Stack.Screen
        name="glb-preview"
        options={{ headerShown: true, title: 'GLB Cache Preview (MOB-E6-02)' }}
      />
      <Stack.Screen
        name="spike-ar"
        options={{ headerShown: true, title: 'Spike AR (MOB-E9-01)' }}
      />
      <Stack.Screen
        name="ar-exhibit"
        options={{ headerShown: true, title: 'AR Hiện vật & Hotspot (MOB-E9)' }}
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
                      <OfflineAware>
                        <RootStack />
                      </OfflineAware>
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
