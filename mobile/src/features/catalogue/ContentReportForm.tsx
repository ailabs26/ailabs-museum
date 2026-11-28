import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/feedback/ToastProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { ApiException } from '@/core/api/api-error';
import {
  REPORT_CATEGORIES,
  submitContentReport,
  type ReportCategory,
} from './content-report-api';

const MAX_LENGTH = 2000;

/**
 * Form báo cáo nội dung sai của một hiện vật (MOB-E5-04).
 * Chọn danh mục + nhập nội dung; gửi qua endpoint public rate-limited.
 */
export function ContentReportForm({
  exhibitId,
  reportedRevisionId,
  onSubmitted,
}: {
  exhibitId: string;
  reportedRevisionId?: string;
  onSubmitted?: () => void;
}) {
  const theme = useTheme();
  const toast = useToast();
  const [category, setCategory] = useState<ReportCategory>('wrong_info');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = message.trim().length > 0 && !submitting;

  const onSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await submitContentReport({ exhibitId, category, message, reportedRevisionId });
      toast.show('Đã gửi báo cáo. Cảm ơn bạn!', 'success');
      setMessage('');
      onSubmitted?.();
    } catch (error) {
      const msg =
        error instanceof ApiException && error.isNetworkError
          ? 'Không có kết nối mạng. Thử lại sau.'
          : 'Gửi báo cáo thất bại. Thử lại sau.';
      toast.show(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ gap: theme.spacing.md }}>
      <AppText variant="heading">Báo cáo nội dung sai</AppText>

      <View style={{ gap: theme.spacing.xs }}>
        <AppText variant="label" color="textMuted">
          Danh mục
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {REPORT_CATEGORIES.map((item) => {
            const selected = item.value === category;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={item.label}
                onPress={() => setCategory(item.value)}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingHorizontal: theme.spacing.md,
                  borderRadius: theme.radius.pill,
                  borderWidth: 1,
                  borderColor: selected ? theme.colors.primary : theme.colors.border,
                  backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
                }}
              >
                <AppText variant="label" color={selected ? 'primaryText' : 'text'}>
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: theme.spacing.xs }}>
        <AppText variant="label" color="textMuted">
          Nội dung
        </AppText>
        <TextInput
          accessibilityLabel="Nội dung báo cáo"
          multiline
          maxLength={MAX_LENGTH}
          value={message}
          onChangeText={setMessage}
          placeholder="Mô tả nội dung cần báo cáo…"
          placeholderTextColor={theme.colors.textMuted}
          style={{
            minHeight: 96,
            textAlignVertical: 'top',
            color: theme.colors.text,
            borderWidth: 1,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.md,
            padding: theme.spacing.sm,
          }}
        />
      </View>

      <Button
        label={submitting ? 'Đang gửi…' : 'Gửi báo cáo'}
        onPress={onSubmit}
        loading={submitting}
        disabled={!canSubmit}
        fullWidth
      />
    </View>
  );
}
