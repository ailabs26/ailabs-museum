import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from './catalogueTheme';

export type SkeletonLayout = 'room' | 'exhibit' | 'carousel';

const skeletonRatios: Record<SkeletonLayout, number> = { room: 16 / 9, exhibit: 4 / 3, carousel: 4 / 5 };

export function CatalogueFeedback({ kind, title, description, onRetry, skeleton, skeletonCount = 2 }: {
  kind: 'loading' | 'error' | 'empty' | 'offline';
  title: string;
  description?: string;
  onRetry?: () => void;
  /** Khi đang tải: vẽ khung card skeleton đồng bộ bố cục thay cho spinner. */
  skeleton?: SkeletonLayout;
  skeletonCount?: number;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  if (kind === 'loading' && skeleton) {
    return (
      <View
        testID={`catalogue-skeleton-${skeleton}`}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={title}
        accessibilityLiveRegion="polite"
        style={skeleton === 'carousel' ? styles.skeletonRow : styles.skeletonColumn}
      >
        {Array.from({ length: skeletonCount }, (_, index) => (
          <View key={index} style={skeleton === 'carousel' ? styles.skeletonSlide : undefined}>
            <SkeletonCard imageRatio={skeletonRatios[skeleton]} />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View
      accessible={kind === 'loading' ? true : undefined}
      accessibilityRole={kind === 'loading' ? 'progressbar' : undefined}
      accessibilityLabel={kind === 'loading' ? title : undefined}
      accessibilityLiveRegion={kind === 'loading' ? 'polite' : undefined}
      style={[styles.panel, { backgroundColor: theme.paper, borderColor: theme.hairline }]}
    >
      {kind === 'loading' ? (
        <ActivityIndicator color={theme.action} />
      ) : null}
      <Text
        accessibilityRole={kind === 'error' ? 'alert' : undefined}
        accessibilityLiveRegion={kind === 'offline' ? 'polite' : undefined}
        style={[styles.title, theme.type.label, { color: kind === 'error' ? theme.error : theme.ink }]}
      >
        {title}
      </Text>
      {description ? <Text style={[styles.description, { color: theme.muted }]}>{description}</Text> : null}
      {kind === 'error' && onRetry ? (
        <EditorialButton label={t('ui.common.retry', 'Thử lại')} iconLeft="refresh" variant="outline" size="compact"
          onPress={onRetry} style={{ alignSelf: 'flex-start' }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 8, borderWidth: 1, borderRadius: 16, padding: 20 },
  title: { fontSize: 16, lineHeight: 24 },
  description: { fontSize: 16, lineHeight: 24 },
  skeletonColumn: { gap: 16 },
  skeletonRow: { flexDirection: 'row', gap: 12, overflow: 'hidden' },
  skeletonSlide: { width: '76%' },
});
