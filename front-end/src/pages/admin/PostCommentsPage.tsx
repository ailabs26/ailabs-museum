import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Anchor, Badge, Button, Group, Paper, Pagination, SegmentedControl, Skeleton, Stack, Text } from '@mantine/core';
import { IconCheck, IconEyeOff, IconTrash } from '@tabler/icons-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { handleCmsError } from '@/core/api/cms-error';
import { confirmAction, notify } from '@/shared/components/feedback';
import { EmptyState } from '@/shared/components/data';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { postsService, type AdminComment, type CommentStatus } from '@/services/posts.service';

const STATUS: Record<CommentStatus, { label: string; color: string }> = {
  pending: { label: 'Chờ duyệt', color: 'yellow' },
  approved: { label: 'Đã hiển thị', color: 'teal' },
  rejected: { label: 'Đã ẩn', color: 'gray' },
};
const PAGE_SIZE = 20;

/** Duyệt bình luận của khách: mọi bình luận vào hàng chờ, chỉ bình luận được duyệt mới hiện trên bài. */
export function PostCommentsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<CommentStatus>('pending');
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ['post-comments', status, page],
    queryFn: () => postsService.comments({ status, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' | 'remove' }) =>
      action === 'approve' ? postsService.approveComment(id) : action === 'reject' ? postsService.rejectComment(id) : postsService.removeComment(id),
    onSuccess: (_data, { action }) => {
      notify.success(action === 'approve' ? 'Bình luận đã hiển thị trên bài' : action === 'reject' ? 'Đã ẩn bình luận' : 'Đã xóa bình luận');
      void queryClient.invalidateQueries({ queryKey: ['post-comments'] });
      void queryClient.invalidateQueries({ queryKey: ['posts', 'counts'] });
    },
    onError: (error) => handleCmsError(error),
  });
  const pending = (id: string) => act.isPending && act.variables?.id === id;

  const card = (c: AdminComment) => (
    <Paper key={c.id} withBorder radius="md" p="md">
      <Group justify="space-between" align="flex-start" gap="sm" wrap="nowrap">
        <Stack gap={4} miw={0}>
          <Group gap={8}>
            <Text fw={600} size="sm">{c.authorName}</Text>
            <Text size="xs" c="dimmed">{new Date(c.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</Text>
            {status !== 'pending' && <Badge size="xs" variant="light" color={STATUS[c.status].color}>{STATUS[c.status].label}</Badge>}
          </Group>
          {c.post && (
            <Text size="xs" c="dimmed">
              Trên bài <Anchor component={Link} to={`/admin/posts/${c.post.id}`} size="xs">{c.post.title}</Anchor>
            </Text>
          )}
          <Text size="sm" mt={6} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.body}</Text>
        </Stack>
        <Group gap={4} wrap="nowrap">
          {c.status !== 'approved' && (
            <Button size="xs" variant="light" color="teal" leftSection={<IconCheck size={14} />} loading={pending(c.id)}
              onClick={() => act.mutate({ id: c.id, action: 'approve' })}>Duyệt</Button>
          )}
          {c.status !== 'rejected' && (
            <Button size="xs" variant="subtle" color="gray" leftSection={<IconEyeOff size={14} />} disabled={pending(c.id)}
              onClick={() => act.mutate({ id: c.id, action: 'reject' })}>Ẩn</Button>
          )}
          <Button size="xs" variant="subtle" color="red" px={8} aria-label="Xóa bình luận" title="Xóa hẳn" disabled={pending(c.id)}
            onClick={() => confirmAction({
              title: 'Xóa bình luận?', message: 'Bình luận sẽ bị xóa vĩnh viễn.', confirmLabel: 'Xóa', danger: true,
              onConfirm: () => act.mutate({ id: c.id, action: 'remove' }),
            })}><IconTrash size={14} /></Button>
        </Group>
      </Group>
    </Paper>
  );

  const total = list.data?.total ?? 0;
  return (
    <Stack gap="lg">
      <PageHeader title="Bình luận bài viết" description="Khách bình luận không cần tài khoản; bình luận chỉ hiện sau khi được duyệt." />
      <SegmentedControl w="fit-content" value={status} onChange={(v) => { setStatus(v as CommentStatus); setPage(1); }}
        data={(Object.keys(STATUS) as CommentStatus[]).map((value) => ({ value, label: STATUS[value].label }))} />
      {list.isLoading ? (
        <Stack gap="sm">{[0, 1, 2].map((i) => <Skeleton key={i} h={96} radius="md" />)}</Stack>
      ) : list.data?.items.length ? (
        <Stack gap="sm">{list.data.items.map(card)}</Stack>
      ) : (
        <EmptyState text={status === 'pending' ? 'Không có bình luận nào chờ duyệt' : 'Chưa có bình luận'} />
      )}
      {total > PAGE_SIZE && <Pagination value={page} onChange={setPage} total={Math.ceil(total / PAGE_SIZE)} />}
    </Stack>
  );
}
