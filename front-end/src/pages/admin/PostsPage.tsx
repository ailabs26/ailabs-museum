import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Group, SegmentedControl, Stack, Text, TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconEye, IconHeart, IconMessageCircle, IconPencilPlus, IconSearch } from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/use-auth';
import { PERMISSIONS } from '@/core/auth/permissions';
import { type Column, DataTable } from '@/shared/components/data';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { POST_STATE_LABEL, postsService, type AdminPostSummary, type PostState } from '@/services/posts.service';
import classes from './PostsPage.module.css';

export const POST_STATE_COLOR: Record<PostState, string> = {
  draft: 'gray',
  in_review: 'yellow',
  rejected: 'red',
  published: 'teal',
};

type Filter = 'all' | PostState | 'live';

const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

export function PostStateBadge({ post }: { post: Pick<AdminPostSummary, 'state' | 'live' | 'hasUnpublishedChanges'> }) {
  return (
    <Group gap={6} wrap="nowrap">
      <Badge variant="light" color={POST_STATE_COLOR[post.state]} radius="sm">{POST_STATE_LABEL[post.state]}</Badge>
      {post.live && post.state !== 'published' && (
        <Badge variant="dot" color="teal" radius="sm" title="Khách vẫn đọc bản đã đăng trước đó">Đang hiển thị</Badge>
      )}
    </Group>
  );
}

export function PostsPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q] = useDebouncedValue(search.trim(), 300);

  const counts = useQuery({ queryKey: ['posts', 'counts'], queryFn: postsService.counts });
  const list = useQuery({
    queryKey: ['posts', 'list', filter, page, q],
    queryFn: () => postsService.list({
      page, pageSize: 20, q: q || undefined,
      state: filter === 'all' || filter === 'live' ? undefined : filter,
      live: filter === 'live' ? true : undefined,
    }),
    placeholderData: keepPreviousData,
  });

  const c = counts.data;
  const total = c ? c.draft + c.in_review + c.rejected + c.published : undefined;
  const label = (text: string, n?: number) => (n === undefined ? text : `${text} · ${n}`);
  const tabs: { value: Filter; label: string }[] = [
    { value: 'all', label: label('Tất cả', total) },
    { value: 'draft', label: label('Nháp', c?.draft) },
    { value: 'in_review', label: label('Chờ duyệt', c?.in_review) },
    { value: 'rejected', label: label('Bị từ chối', c?.rejected) },
    { value: 'live', label: label('Đang hiển thị', c?.live) },
  ];

  const columns: Column<AdminPostSummary>[] = [
    {
      key: 'title',
      header: 'Bài viết',
      render: (post) => (
        <Group gap="sm" wrap="nowrap" className={classes.titleCell}>
          <span className={classes.thumb} aria-hidden="true">
            {post.coverUrl && <img src={post.coverUrl} alt="" loading="lazy" />}
          </span>
          <Stack gap={1} miw={0}>
            <Text fw={500} lineClamp={1}>{post.title || 'Chưa có tiêu đề'}</Text>
            <Text size="xs" c="dimmed" lineClamp={1}>/posts/{post.slug}{post.author ? ` · ${post.author.displayName}` : ''}</Text>
          </Stack>
        </Group>
      ),
    },
    { key: 'state', header: 'Trạng thái', width: 220, render: (post) => <PostStateBadge post={post} /> },
    {
      key: 'stats',
      header: 'Tương tác',
      width: 170,
      render: (post) => (
        <Group gap={12} wrap="nowrap" className={classes.stats}>
          <span title="Lượt đọc"><IconEye size={14} stroke={1.6} />{post.viewCount}</span>
          <span title="Lượt tim"><IconHeart size={14} stroke={1.6} />{post.likeCount}</span>
          <span title="Bình luận đã duyệt"><IconMessageCircle size={14} stroke={1.6} />{post.commentCount}</span>
        </Group>
      ),
    },
    { key: 'updated', header: 'Cập nhật', width: 150, render: (post) => <Text size="sm" c="dimmed">{when(post.updatedAt)}</Text> },
  ];

  return (
    <Stack gap="lg">
      <PageHeader
        title="Bài viết"
        description="Soạn bài như trên WordPress: lưu nháp, gửi duyệt; người duyệt xuất bản lên trang khách."
        actions={hasPermission(PERMISSIONS.POST_CREATE) && (
          <Button leftSection={<IconPencilPlus size={16} />} onClick={() => navigate('/admin/posts/new')}>Viết bài mới</Button>
        )}
      />
      <Group justify="space-between" gap="sm">
        <SegmentedControl value={filter} data={tabs} onChange={(value) => { setFilter(value as Filter); setPage(1); }} />
        <TextInput w={260} leftSection={<IconSearch size={15} />} placeholder="Tìm theo tiêu đề, đường dẫn"
          value={search} onChange={(event) => { setSearch(event.currentTarget.value); setPage(1); }} aria-label="Tìm bài viết" />
      </Group>
      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        rowKey={(post) => post.id}
        loading={list.isLoading}
        onRowClick={(post) => navigate(`/admin/posts/${post.id}`)}
        emptyText={q ? 'Không có bài nào khớp' : 'Chưa có bài viết nào'}
        page={page}
        pageSize={20}
        total={list.data?.total}
        onPageChange={setPage}
      />
    </Stack>
  );
}
