import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorFallback } from '@/components/feedback/AppErrorFallback';
import { OfflineAware } from '@/components/feedback/OfflineBanner';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import { AuthProvider } from '@/core/auth/AuthProvider';
import { I18nProvider } from '@/core/i18n/I18nProvider';
import { initSentry } from '@/core/observability/sentry';
import { useStartupTiming } from '@/core/observability/startup-timing';
import { QueryProvider } from '@/core/query/QueryProvider';
import { ThemeProvider } from '@/theme/ThemeProvider';

// Trước khi render, để bắt được cả lỗi lúc khởi động (MOB-E13-01).
initSentry();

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
  return (
    <SafeAreaProvider>
      <QueryProvider>
        <I18nProvider>
          <AuthProvider>
            <ThemeProvider>
              <StatusBar style="light" />
              <ToastProvider>
                <OfflineAware>
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen
                      name="room/[slug]"
                      options={{ headerShown: true, title: 'Phòng' }}
                    />
                    <Stack.Screen
                      name="catalogue/[slug]"
                      options={{ headerShown: true, title: 'Danh sách hiện vật' }}
                    />
                    <Stack.Screen
                      name="exhibit/[exhibitId]"
                      options={{ headerShown: true, title: 'Chi tiết hiện vật' }}
                    />
                    <Stack.Screen
                      name="report/[exhibitId]"
                      options={{ headerShown: true, title: 'Báo cáo nội dung' }}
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
                </OfflineAware>
              </ToastProvider>
            </ThemeProvider>
          </AuthProvider>
        </I18nProvider>
      </QueryProvider>
    </SafeAreaProvider>
  );
}
