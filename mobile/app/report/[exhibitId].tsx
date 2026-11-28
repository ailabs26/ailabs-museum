import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { Screen } from '@/components/layout/Screen';
import { ContentReportForm } from '@/features/catalogue/ContentReportForm';
import { useTheme } from '@/theme/ThemeProvider';

/** Route form báo cáo nội dung sai cho một hiện vật (MOB-E5-04). */
export default function ReportScreen() {
  const { exhibitId } = useLocalSearchParams<{ exhibitId: string }>();
  const router = useRouter();
  const theme = useTheme();

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md }}>
        <ContentReportForm
          exhibitId={exhibitId}
          onSubmitted={() => router.back()}
        />
      </ScrollView>
    </Screen>
  );
}
