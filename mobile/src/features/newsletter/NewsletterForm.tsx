import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { FormField } from '@/components/ui/FormField';
import { ApiException } from '@/core/api/api-error';
import { http } from '@/core/api/http-client';
import { useI18n } from '@/core/i18n/I18nProvider';
import { night } from '@/theme/tokens';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Đăng ký nhận tin: cần đồng ý rõ ràng, chỉ có hiệu lực sau khi khách bấm link xác nhận trong email. */
export function NewsletterForm() {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subscribe = useMutation({
    networkMode: 'always',
    mutationFn: () => http.post('/public/newsletter/subscribe', {
      email: email.trim(), locale: locale === 'vi' ? 'vi' : 'en', consent: true, website: '',
    }),
    onError: (failure) => setError(failure instanceof ApiException && failure.status === 429
      ? t('ui.newsletter.too-many', 'Bạn thao tác hơi nhanh, vui lòng thử lại sau ít phút.')
      : t('ui.newsletter.failed', 'Chưa đăng ký được, vui lòng thử lại sau.')),
  });
  const consentLabel = t('ui.newsletter.consent', 'Tôi đồng ý nhận email về hiện vật mới. Email chỉ dùng để gửi bản tin và được xóa khi tôi hủy đăng ký.');

  if (subscribe.isSuccess) {
    return (
      <View testID="newsletter-sent" accessibilityLiveRegion="polite" style={styles.form}>
        <Text accessibilityRole="header" style={[theme.type.heading, styles.title, { color: theme.ink }]}>{t('ui.newsletter.check-inbox', 'Kiểm tra hộp thư của bạn')}</Text>
        <Text style={[theme.type.body, styles.text, { color: theme.muted }]}>
          {t('ui.newsletter.check-inbox-detail', 'Nếu email hợp lệ, chúng tôi đã gửi một link xác nhận. Bấm vào link đó để bắt đầu nhận tin.')}
        </Text>
      </View>
    );
  }
  const submit = () => {
    if (!EMAIL.test(email.trim())) setError(t('ui.newsletter.email-invalid', 'Vui lòng nhập email hợp lệ.'));
    else if (!consent) setError(t('ui.newsletter.consent-required', 'Vui lòng đồng ý nhận tin trước khi đăng ký.'));
    else { setError(null); subscribe.mutate(); }
  };
  return (
    <View testID="newsletter-form" style={styles.form}>
      <Text accessibilityRole="header" style={[theme.type.heading, styles.title, { color: theme.ink }]}>{t('ui.newsletter.title', 'Nhận tin khi có hiện vật mới')}</Text>
      <Text style={[theme.type.body, styles.text, { color: theme.muted }]}>
        {t('ui.newsletter.subtitle', 'Một email ngắn mỗi khi bộ sưu tập có hiện vật mới. Hủy bất cứ lúc nào.')}
      </Text>
      <FormField testID="newsletter-email" label={t('ui.newsletter.email-label', 'Email của bạn')} value={email} onChangeText={setEmail}
        placeholder={t('ui.newsletter.email-placeholder', 'email@cua-ban.vn')} keyboardType="email-address" autoCapitalize="none"
        autoCorrect={false} autoComplete="email" textContentType="emailAddress" maxLength={254} error={error} />
      <View style={styles.consent}>
        <Switch testID="newsletter-consent" accessibilityLabel={consentLabel} value={consent} onValueChange={setConsent}
          trackColor={{ false: theme.border, true: theme.bronze }} thumbColor={night.ink} />
        <Text style={[theme.type.body, styles.small, { color: theme.muted }]}>{consentLabel}</Text>
      </View>
      <EditorialButton testID="newsletter-submit" disabled={subscribe.isPending} onPress={submit}
        label={subscribe.isPending ? t('ui.newsletter.sending', 'Đang gửi…') : t('ui.newsletter.submit', 'Đăng ký')} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  title: { fontSize: 24, lineHeight: 30, letterSpacing: -0.3 },
  text: { fontSize: 15, lineHeight: 23 },
  consent: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  small: { flex: 1, fontSize: 13, lineHeight: 19 },
});
