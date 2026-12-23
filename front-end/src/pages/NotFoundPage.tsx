import { Button, Stack, Text, Title } from '@mantine/core';
import { Link } from 'react-router-dom';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { usePageTitle } from '@/hooks/usePageTitle';
import classes from './NotFoundPage.module.css';

export function NotFoundPage() {
  const { t } = usePublicLocale();
  usePageTitle(t('ui.not-found.title', 'Không tìm thấy trang'));
  return (
    <main className={classes.page}>
      <Stack align="center" gap="lg">
        <Title order={1} className={classes.title}>404</Title>
        <Text c="dimmed">{t('ui.not-found.message', 'Không tìm thấy trang bạn yêu cầu.')}</Text>
        <Button component={Link} to="/" variant="light">
          {t('ui.not-found.home', 'Về trang chủ')}
        </Button>
      </Stack>
    </main>
  );
}
