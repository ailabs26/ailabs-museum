import { useId, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { newsletterLocaleOf, newsletterService } from '@/services/newsletter.service';
import classes from './NewsletterSignup.module.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Ô đăng ký nhận bản tin hiện vật mới ở chân trang khách. Gửi xong luôn báo "kiểm tra hộp thư"
 * (server không cho biết email đã đăng ký hay chưa). Ô `website` ẩn là bẫy bot.
 */
export function NewsletterSignup() {
  const { locale, t } = usePublicLocale();
  const id = useId();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const mutation = useMutation({ mutationFn: newsletterService.subscribe });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setValidationError(t('ui.newsletter.email-invalid', 'Vui lòng nhập email hợp lệ.'));
      return;
    }
    if (!consent) {
      setValidationError(t('ui.newsletter.consent-required', 'Vui lòng đồng ý nhận tin trước khi đăng ký.'));
      return;
    }
    setValidationError(null);
    mutation.mutate({ email: trimmed, consent, website, locale: newsletterLocaleOf(locale) });
  };

  if (mutation.isSuccess) {
    return (
      <section className={classes.signup} aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`} className={classes.title}>{t('ui.newsletter.check-inbox', 'Kiểm tra hộp thư của bạn')}</h2>
        <p className={classes.note} role="status">
          {t('ui.newsletter.check-inbox-detail', 'Nếu email hợp lệ, chúng tôi đã gửi một link xác nhận. Bấm vào link đó để bắt đầu nhận tin.')}
        </p>
      </section>
    );
  }

  const error = validationError ?? (mutation.error
    ? (mutation.error instanceof ApiException && mutation.error.status === 429
      ? t('ui.newsletter.too-many', 'Bạn thao tác hơi nhanh, vui lòng thử lại sau ít phút.')
      : t('ui.newsletter.failed', 'Chưa đăng ký được, vui lòng thử lại sau.'))
    : null);

  return (
    <section className={classes.signup} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={classes.title}>{t('ui.newsletter.title', 'Nhận tin khi có hiện vật mới')}</h2>
      <p className={classes.note}>{t('ui.newsletter.subtitle', 'Một email ngắn mỗi khi bộ sưu tập có hiện vật mới. Hủy bất cứ lúc nào.')}</p>
      <form className={classes.form} onSubmit={handleSubmit} noValidate>
        <div className={classes.row}>
          <label htmlFor={`${id}-email`} className={classes.srOnly}>{t('ui.newsletter.email-label', 'Email của bạn')}</label>
          <input id={`${id}-email`} className={classes.input} type="email" inputMode="email" autoComplete="email" maxLength={254}
            placeholder={t('ui.newsletter.email-placeholder', 'email@cua-ban.vn')} value={email} disabled={mutation.isPending}
            aria-invalid={validationError ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => { setEmail(event.currentTarget.value); setValidationError(null); mutation.reset(); }} />
          <button type="submit" className={classes.button} disabled={mutation.isPending}>
            {mutation.isPending ? t('ui.newsletter.sending', 'Đang gửi…') : t('ui.newsletter.submit', 'Đăng ký')}
          </button>
        </div>
        {/* Bẫy bot: ẩn với người thật và trình đọc màn hình, không nhận focus. */}
        <input className={classes.honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"
          value={website} onChange={(event) => setWebsite(event.currentTarget.value)} />
        <label className={classes.consent}>
          <input type="checkbox" checked={consent} disabled={mutation.isPending}
            onChange={(event) => { setConsent(event.currentTarget.checked); setValidationError(null); }} />
          <span>{t('ui.newsletter.consent', 'Tôi đồng ý nhận email về hiện vật mới. Email chỉ dùng để gửi bản tin và được xóa khi tôi hủy đăng ký.')}</span>
        </label>
        {error && <p id={`${id}-error`} className={classes.error} role="alert">{error}</p>}
      </form>
    </section>
  );
}
