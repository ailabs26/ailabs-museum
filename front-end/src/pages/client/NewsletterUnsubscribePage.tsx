import { Alert, Button, Container, Text, Title } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { usePageTitle } from '@/hooks/usePageTitle';
import { newsletterService } from '@/services/newsletter.service';

/**
 * Đích của link hủy trong mỗi bản tin. Cần bấm nút xác nhận (không tự hủy khi mở trang) để trình
 * quét link của hộp thư không vô tình hủy đăng ký thay khách.
 */
export function NewsletterUnsubscribePage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { t } = usePublicLocale();
  usePageTitle(t('ui.newsletter.unsubscribe-title', 'Hủy nhận tin'));
  const mutation = useMutation({ mutationFn: newsletterService.unsubscribe });

  return (
    <Container size="sm" py="xl">
      <Title order={1} size="h2" mb="md">{t('ui.newsletter.unsubscribe-title', 'Hủy nhận tin')}</Title>
      {mutation.isSuccess ? (
        <Alert color="green" role="status" title={t('ui.newsletter.unsubscribed', 'Đã hủy đăng ký')}>
          <Text>{t('ui.newsletter.unsubscribed-detail', 'Email của bạn đã được xóa khỏi danh sách nhận tin.')}</Text>
        </Alert>
      ) : !token ? (
        <Alert color="gray" role="alert" title={t('ui.newsletter.link-invalid', 'Link không còn hiệu lực')}>
          <Text>{t('ui.newsletter.unsubscribe-missing', 'Hãy mở link hủy đăng ký trong email bản tin.')}</Text>
        </Alert>
      ) : (
        <>
          <Text mb="md">{t('ui.newsletter.unsubscribe-ask', 'Bạn sẽ không nhận email về hiện vật mới nữa và email của bạn sẽ bị xóa.')}</Text>
          {mutation.isError && (
            <Alert color="red" role="alert" mb="md">{t('ui.newsletter.unsubscribe-failed', 'Chưa hủy được, vui lòng thử lại sau.')}</Alert>
          )}
          <Button color="red" loading={mutation.isPending} onClick={() => mutation.mutate(token)}>
            {t('ui.newsletter.unsubscribe-confirm', 'Hủy đăng ký')}
          </Button>
        </>
      )}
      <p><Link to="/">{t('ui.nav.home', 'Trang chủ')}</Link></p>
    </Container>
  );
}
