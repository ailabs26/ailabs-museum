import { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/feedback/ToastProvider';
import { ApiException } from '@/core/api/api-error';
import { useT } from '@/core/i18n/I18nProvider';
import { useIsOnline } from '@/core/network/online-status';
import { useCatalogueTheme } from './catalogueTheme';
import {
  REPORT_CATEGORIES,
  submitContentReport,
  type ReportCategory,
} from './content-report-api';

const MAX_LENGTH = 2000;

export function ContentReportForm({ exhibitId, reportedRevisionId, onSubmitted }: {
  exhibitId: string;
  reportedRevisionId?: string;
  onSubmitted?: () => void;
}) {
  const theme = useCatalogueTheme();
  const toast = useToast();
  const t = useT();
  const online = useIsOnline();
  const latestT = useRef(t);
  const mounted = useRef(false);
  const pending = useRef(false);
  useLayoutEffect(() => { latestT.current = t; }, [t]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const [category, setCategory] = useState<ReportCategory>('wrong_info');
  const [focusedCategory, setFocusedCategory] = useState<ReportCategory | null>(null);
  const [message, setMessage] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const canSubmit = online && message.trim().length > 0 && message.length <= MAX_LENGTH && !submitting;
  const categoryLabels: Record<ReportCategory, string> = {
    wrong_info: t('ui.report.category.wrong-info', 'Sai thông tin'),
    typo: t('ui.report.category.typo', 'Lỗi chính tả'),
    inappropriate_content: t('ui.report.category.inappropriate', 'Ảnh/nội dung không phù hợp'),
    other: t('ui.report.category.other', 'Khác'),
  };

  const onSubmit = async () => {
    if (!canSubmit || pending.current) return;
    pending.current = true;
    setSubmitting(true);
    try {
      await submitContentReport({ exhibitId, category, message, reportedRevisionId });
      if (!mounted.current) return;
      toast.show(latestT.current('ui.report.sent', 'Đã gửi báo cáo nội dung'), 'success');
      setMessage('');
      onSubmitted?.();
    } catch (error) {
      if (!mounted.current) return;
      const msg =
        error instanceof ApiException && error.isNetworkError
          ? latestT.current('ui.mobile.report.network-error', 'Không có kết nối mạng. Thử lại sau.')
          : latestT.current('ui.report.send-failed', 'Không gửi được báo cáo. Vui lòng thử lại.');
      toast.show(msg, 'error');
    } finally {
      pending.current = false;
      if (mounted.current) setSubmitting(false);
    }
  };

  const labelStyle = [styles.label, { color: theme.ink }];
  return (
    <View style={[styles.panel, { backgroundColor: theme.paper, borderColor: theme.border }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: theme.ink, fontFamily: theme.headingFont }]}>
        {t('ui.report.title', 'Báo cáo nội dung')}
      </Text>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('ui.report.category', 'Danh mục')}</Text>
        <View accessibilityRole="radiogroup" style={styles.group}>
          {REPORT_CATEGORIES.map(({ value }) => {
            const selected = value === category;
            const focused = focusedCategory === value;
            const label = categoryLabels[value];
            return (
              <Pressable key={value}
                accessibilityRole="radio" accessibilityState={{ selected, disabled: submitting }}
                accessibilityLabel={label}
                disabled={submitting}
                onPress={() => setCategory(value)}
                onFocus={() => setFocusedCategory(value)} onBlur={() => setFocusedCategory(null)}
                style={[styles.radio, {
                  borderColor: focused ? theme.focus : theme.action,
                  borderWidth: focused ? 2 : 1,
                  backgroundColor: selected ? theme.action : theme.paper,
                }]}
              >
                <Text style={[styles.label, { color: selected ? theme.onAction : theme.action }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <Text style={labelStyle}>{t('ui.report.details', 'Nội dung bổ sung')}</Text>
        <TextInput
          accessibilityLabel={t('ui.mobile.report.details-aria', 'Nội dung báo cáo')}
          multiline
          maxLength={MAX_LENGTH}
          editable={!submitting}
          value={message}
          onChangeText={setMessage}
          onFocus={() => setInputFocused(true)} onBlur={() => setInputFocused(false)}
          placeholder={t('ui.mobile.report.placeholder', 'Mô tả nội dung cần báo cáo…')}
          placeholderTextColor={theme.muted}
          style={[styles.input, {
            color: theme.ink,
            borderColor: inputFocused ? theme.focus : theme.action,
            borderWidth: inputFocused ? 2 : 1,
          }]}
        />
      </View>

      {!online ? (
        <Text accessibilityLiveRegion="polite" style={labelStyle}>
          {t('ui.mobile.report.network-error', 'Không có kết nối mạng. Thử lại sau.')}
        </Text>
      ) : null}
      <Button
        label={submitting ? t('ui.mobile.report.sending', 'Đang gửi…') : t('ui.report.send', 'Gửi báo cáo')}
        onPress={() => void onSubmit()}
        loading={submitting} disabled={!canSubmit} fullWidth
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 16 },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  label: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  group: { gap: 8 },
  radio: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  input: { minHeight: 120, textAlignVertical: 'top', borderRadius: 10, padding: 12, fontSize: 16, lineHeight: 24 },
});
