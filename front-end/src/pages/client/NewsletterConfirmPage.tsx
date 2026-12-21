import { useEffect, useRef } from 'react';
import { Alert, Container, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { usePageTitle } from '@/hooks/usePageTitle';
import { newsletterService } from '@/services/newsletter.service';

/** Đích của link trong mail xác nhận: tự gửi token lên server một lần rồi báo kết quả. */
export function NewsletterConfirmPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { t } = usePublicLocale();
  usePageTitle(t('ui.newsletter.confirm-title', 'Xác nhận đăng ký nhận tin'));
  const mutation = useMutation({ mutationFn: newsletterService.confirm });
  const sent = useRef(false);

  useEffect(() => {
    // StrictMode chạy effect hai lần ở dev: token chỉ dùng được một lần nên chỉ gửi một lần.
    if (!token || sent.current) return;
    sent.current = true;
    mutation.mutate(token);
  }, [token, mutation]);

  if (token && (mutation.isIdle || mutation.isPending)) {
    return <Container size="sm" py="xl"><p role="status">{t('ui.newsletter.confirming', 'Đang xác nhận…')}</p></Container>;
  }

  return (
    <Container size="sm" py="xl">
      {mutation.isSuccess ? (
        <Alert color="green" role="status" title={t('ui.newsletter.confirmed', 'Đã xác nhận đăng ký')}>
          <Text>{t('ui.newsletter.confirmed-detail', 'Bạn sẽ nhận email khi bộ sưu tập có hiện vật mới. Mỗi email đều có link hủy đăng ký.')}</Text>
        </Alert>
      ) : (
        <Alert color="gray" role="alert" title={t('ui.newsletter.link-invalid', 'Link không còn hiệu lực')}>
          <Text>{t('ui.newsletter.link-invalid-detail', 'Link đã được dùng hoặc đã quá 48 giờ. Bạn có thể đăng ký lại ở cuối trang.')}</Text>
        </Alert>
      )}
      <p><Link to="/collection">{t('ui.exhibit.back-to-collection', 'Về bộ sưu tập')}</Link></p>
    </Container>
  );
}
