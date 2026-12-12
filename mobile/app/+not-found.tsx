import { Stack } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueAction, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';

export default function NotFoundScreen() {
  const t = useT();
  const title = t('ui.not-found.title', 'Không tìm thấy trang');
  return (
    <>
      <Stack.Screen options={{ title }} />
      <CatalogueSurface>
        <ScrollView contentContainerStyle={styles.content}>
          <CatalogueFeedback
            kind="error"
            title={title}
            description={t('ui.not-found.message', 'Không tìm thấy trang bạn yêu cầu.')}
          />
          <CatalogueAction label={t('ui.not-found.home', 'Về trang chủ')} href="/" replace variant="outline" />
        </ScrollView>
      </CatalogueSurface>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
});
