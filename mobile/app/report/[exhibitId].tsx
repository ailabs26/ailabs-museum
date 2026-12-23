import { useLocalSearchParams, useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { z } from 'zod';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { ContentReportForm } from '@/features/catalogue/ContentReportForm';

const revisionIdSchema = z.string().uuid();

export default function ReportScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const t = useT();
  const exhibitId = typeof params.exhibitId === 'string' ? params.exhibitId.trim() : '';
  const revision = revisionIdSchema.safeParse(params.reportedRevisionId);
  const reportedRevisionId = revision.success ? revision.data : undefined;

  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {exhibitId ? (
            <ContentReportForm
              key={`${exhibitId}:${reportedRevisionId ?? ''}`}
              exhibitId={exhibitId}
              reportedRevisionId={reportedRevisionId}
              onSubmitted={() => router.back()}
            />
          ) : <CatalogueFeedback kind="empty" title={t('ui.exhibit.not-found', 'Không tìm thấy hiện vật')} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </CatalogueSurface>
  );
}

const styles = StyleSheet.create({ keyboard: { flex: 1 }, content: { padding: 16 } });
