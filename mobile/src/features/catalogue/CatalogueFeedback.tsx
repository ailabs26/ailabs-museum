import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueAction } from './CatalogueSurface';
import { useCatalogueTheme } from './catalogueTheme';

export function CatalogueFeedback({ kind, title, description, onRetry }: {
  kind: 'loading' | 'error' | 'empty' | 'offline';
  title: string;
  description?: string;
  onRetry?: () => void;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  return (
    <View
      accessible={kind === 'loading' ? true : undefined}
      accessibilityRole={kind === 'loading' ? 'progressbar' : undefined}
      accessibilityLabel={kind === 'loading' ? title : undefined}
      accessibilityLiveRegion={kind === 'loading' ? 'polite' : undefined}
      style={[styles.panel, { backgroundColor: theme.paper, borderColor: theme.border }]}
    >
      {kind === 'loading' ? (
        <ActivityIndicator color={theme.action} />
      ) : null}
      <Text
        accessibilityRole={kind === 'error' ? 'alert' : undefined}
        accessibilityLiveRegion={kind === 'offline' ? 'polite' : undefined}
        style={[styles.title, { color: kind === 'error' ? theme.error : theme.ink }]}
      >
        {title}
      </Text>
      {description ? <Text style={[styles.description, { color: theme.muted }]}>{description}</Text> : null}
      {kind === 'error' && onRetry ? <CatalogueAction label={t('ui.common.retry', 'Thử lại')} onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 8, borderWidth: 1, borderRadius: 16, padding: 20 },
  title: { fontSize: 16, lineHeight: 24, fontWeight: '700' },
  description: { fontSize: 16, lineHeight: 24 },
});
