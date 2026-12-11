import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';

export type ToastType = 'info' | 'success' | 'error';

interface ToastState {
  message: string;
  type: ToastType;
}

interface ToastApi {
  /** Hiện toast; tự ẩn sau `durationMs` (mặc định 3000). */
  show: (message: string, type?: ToastType, durationMs?: number) => void;
  hide: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/**
 * Provider cho toast dùng chung toàn app — MOB-E2-03.
 * Toast phát accessibilityLiveRegion="assertive" để trình đọc màn hình đọc ngay.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clear();
    setToast(null);
  }, [clear]);

  const show = useCallback(
    (message: string, type: ToastType = 'info', durationMs = 3000) => {
      clear();
      setToast({ message, type });
      timer.current = setTimeout(() => setToast(null), durationMs);
    },
    [clear],
  );

  const api = useMemo<ToastApi>(() => ({ show, hide }), [show, hide]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? <ToastView toast={toast} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ toast }: { toast: ToastState }) {
  const theme = useTheme();
  const colors = {
    success: { backgroundColor: theme.colors.primary, color: theme.colors.primaryText },
    error: { backgroundColor: theme.colors.danger, color: palette.white },
    info: { backgroundColor: theme.colors.text, color: theme.colors.background },
  }[toast.type];
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={[styles.toast, { backgroundColor: colors.backgroundColor, borderRadius: theme.radius.md }]}
      >
        <AppText variant="label" style={{ color: colors.color, textAlign: 'center' }}>
          {toast.message}
        </AppText>
      </View>
    </View>
  );
}

/** Hook lấy API toast nếu đang nằm trong ToastProvider; trả null nếu ngoài provider. */
export function useOptionalToast(): ToastApi | null {
  return useContext(ToastContext);
}

/** Hook lấy API toast; ném lỗi nếu dùng ngoài ToastProvider. */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast phải nằm trong <ToastProvider>');
  }
  return ctx;
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 48,
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  toast: {
    maxWidth: 480,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
});
