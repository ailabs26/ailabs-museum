import { StyleSheet, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { useCatalogueTheme } from './catalogueTheme';
import { collectMediaCredits } from './mediaCredits';

export function MediaCreditList({ exhibit }: { exhibit: PublicRoomExhibitPayload }) {
  const t = useT();
  const theme = useCatalogueTheme();
  const line = [styles.line, theme.type.body, { color: theme.muted }];
  return (
    <View style={styles.list}>
      {collectMediaCredits(exhibit, t).map(({ label, author, source, license }) => (
        <View key={label} style={styles.credit}>
          <Text style={[styles.line, theme.type.label, { color: theme.ink }]}>{label}</Text>
          {author ? <Text style={line}>{t('ui.credits.author', 'Tác giả: {value}', { value: author })}</Text> : null}
          {source ? <Text style={line}>{t('ui.credits.source', 'Nguồn: {value}', { value: source })}</Text> : null}
          {license ? <Text style={line}>{t('ui.credits.license', 'Giấy phép: {value}', { value: license })}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  credit: { gap: 2 },
  line: { fontSize: 14, lineHeight: 21 },
});
