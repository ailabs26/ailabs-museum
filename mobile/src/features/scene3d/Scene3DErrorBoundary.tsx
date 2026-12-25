import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { night, radius, spacing, fontSize } from '@/theme/tokens';

export interface Scene3DErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
  onError?: (error: Error, info: ErrorInfo) => void;
  onFallback2D?: () => void;
}

interface Scene3DErrorBoundaryState {
  hasError: boolean;
}

/**
 * ErrorBoundary bảo vệ khung cảnh 3D/GL — MOB-E6-01.
 * Nếu `expo-gl` hoặc renderer gặp lỗi thiết bị, hiển thị giao diện 2D an toàn kèm nút thử lại.
 */
export class Scene3DErrorBoundary extends Component<
  Scene3DErrorBoundaryProps,
  Scene3DErrorBoundaryState
> {
  override state: Scene3DErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): Scene3DErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn('[scene3d:boundary]', error.message);
    this.props.onError?.(error, info);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { fallbackTitle, fallbackMessage, onFallback2D } = this.props;
    return <SceneErrorFallback title={fallbackTitle} message={fallbackMessage} onRetry={this.handleRetry} onFallback2D={onFallback2D} />;
  }
}

/** Lỗi gốc của WebGL chỉ ghi log; khách đọc lời giải thích bằng ngôn ngữ của mình. */
function SceneErrorFallback({ title, message, onRetry, onFallback2D }: {
  title?: string; message?: string; onRetry: () => void; onFallback2D?: () => void;
}) {
  const t = useT();
  return (
    <View testID="scene3d-error-fallback" style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        {title ?? t('ui.mobile.scene.error-title', 'Không thể hiển thị khung cảnh 3D')}
      </Text>
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.message}>
        {message ?? t('ui.mobile.scene.error-body', 'Thiết bị gặp lỗi khi vẽ 3D. Bạn có thể thử lại hoặc xem danh sách 2D.')}
      </Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.primaryButton}>
          <Text style={styles.primaryLabel}>{t('ui.mobile.scene.retry', 'Thử lại 3D')}</Text>
        </Pressable>
        {onFallback2D ? (
          <Pressable accessibilityRole="button" onPress={onFallback2D} style={styles.secondaryButton}>
            <Text style={styles.secondaryLabel}>{t('ui.mobile.scene.use-2d', 'Xem chế độ 2D')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: night.bg,
    borderRadius: radius.lg,
  },
  title: {
    color: night.ink,
    fontSize: fontSize.lg,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    color: night.muted,
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryButton: {
    backgroundColor: night.gold,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    minHeight: 48,
    justifyContent: 'center',
  },
  primaryLabel: {
    color: night.bg,
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: night.lineStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    minHeight: 48,
    justifyContent: 'center',
  },
  secondaryLabel: {
    color: night.ink,
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
});
