import { Alert, Badge, Button, Group, Paper, Skeleton, Text } from '@mantine/core';
import { IconMail } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notify } from '@/shared/components/feedback/notify';
import { newsletterService } from '@/services/newsletter.service';

const STATS_KEY = ['newsletter', 'stats'] as const;

/** Thẻ "Bản tin email" trên Dashboard: số người đăng ký, hiện vật chờ gửi, nút gửi ngay (quyền revision:publish). */
export function NewsletterCard() {
  const queryClient = useQueryClient();
  const stats = useQuery({ queryKey: STATS_KEY, queryFn: newsletterService.stats });
  const send = useMutation({
    mutationFn: newsletterService.sendDigest,
    onSuccess: (result) => {
      notify.success(
        result.exhibits === 0
          ? 'Không có hiện vật mới để gửi'
          : `Đã gửi ${result.exhibits} hiện vật mới tới ${result.recipients} người${result.failed ? ` (${result.failed} lỗi)` : ''}`,
        'Bản tin',
      );
      void queryClient.invalidateQueries({ queryKey: STATS_KEY });
    },
  });
  const data = stats.data;

  return (
    <Paper withBorder radius="md" p="md" mt="md">
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
        <div>
          <Group gap={8} mb={4}>
            <IconMail size={18} aria-hidden="true" />
            <Text fw={600}>Bản tin email</Text>
            {data && !data.mailLive && <Badge color="yellow" variant="light">Chưa cấu hình SMTP · không gửi email thật</Badge>}
          </Group>
          {stats.isPending ? (
            <Skeleton height={18} width={280} />
          ) : stats.isError ? (
            <Text c="red" size="sm">Không tải được số liệu bản tin.</Text>
          ) : (
            <Text size="sm" c="dimmed">
              {data!.activeSubscribers} người đang nhận tin · {data!.pendingSubscribers} chờ xác nhận ·{' '}
              {data!.newExhibits} hiện vật mới chờ gửi (tự gửi lúc 8:00 hằng ngày)
            </Text>
          )}
        </div>
        <Button variant="light" loading={send.isPending} disabled={!data || data.newExhibits === 0} onClick={() => send.mutate()}>
          Gửi bản tin ngay
        </Button>
      </Group>
      {send.isError && <Alert color="red" mt="sm">{send.error.message}</Alert>}
    </Paper>
  );
}
