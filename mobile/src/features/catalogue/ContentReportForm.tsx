import { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/feedback/ToastProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { ApiException } from '@/core/api/api-error';
import { useT } from '@/core/i18n/I18nProvider';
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
  const t = useT();
  const latestT = useRef(t);
  useLayoutEffect(() => {
    latestT.current = t;
  }, [t]);
  const [category, setCategory] = useState<ReportCategory>('wrong_info');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = message.trim().length > 0 && !submitting;
  const categoryLabels: Record<ReportCategory, string> = {
    wrong_info: t('ui.report.category.wrong-info', 'Sai thông tin'),
    typo: t('ui.report.category.typo', 'Lỗi chính tả'),
    inappropriate_content: t('ui.report.category.inappropriate', 'Ảnh/nội dung không phù hợp'),
    other: t('ui.report.category.other', 'Khác'),
  };

  const onSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await submitContentReport({ exhibitId, category, message, reportedRevisionId });
      toast.show(latestT.current('ui.report.sent', 'Đã gửi báo cáo nội dung'), 'success');
      setMessage('');
      onSubmitted?.();
    } catch (error) {
      const msg =
        error instanceof ApiException && error.isNetworkError
          ? latestT.current('ui.mobile.report.network-error', 'Không có kết nối mạng. Thử lại sau.')
          : latestT.current('ui.report.send-failed', 'Không gửi được báo cáo. Vui lòng thử lại.');
      toast.show(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ gap: theme.spacing.md }}>
      <AppText variant="heading">{t('ui.report.title', 'Báo cáo nội dung')}</AppText>

      <View style={{ gap: theme.spacing.xs }}>
        <AppText variant="label" color="textMuted">
          {t('ui.report.category', 'Danh mục')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {REPORT_CATEGORIES.map((item) => {
            const selected = item.value === category;
            const label = categoryLabels[item.value];
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={label}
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
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: theme.spacing.xs }}>
        <AppText variant="label" color="textMuted">
          {t('ui.report.details', 'Nội dung bổ sung')}
        </AppText>
        <TextInput
          accessibilityLabel={t('ui.mobile.report.details-aria', 'Nội dung báo cáo')}
          multiline
          maxLength={MAX_LENGTH}
          value={message}
          onChangeText={setMessage}
          placeholder={t('ui.mobile.report.placeholder', 'Mô tả nội dung cần báo cáo…')}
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
        label={submitting
          ? t('ui.mobile.report.sending', 'Đang gửi…')
          : t('ui.report.send', 'Gửi báo cáo')}
        onPress={onSubmit}
        loading={submitting}
        disabled={!canSubmit}
        fullWidth
      />
    </View>
  );
}
