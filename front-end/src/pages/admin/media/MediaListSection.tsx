import {
  ActionIcon,
  Badge,
  Card,
  Center,
  Grid,
  Group,
  Image,
  Select,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import {
  IconBadgeCc,
  IconCube,
  IconEdit,
  IconEye,
  IconMusic,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { formatDeletedAt } from '@/helpers/bulkDelete';
import { formatBytes, hasMediaRights } from '@/helpers/mediaLibrary';
import {
  MEDIA_KIND_LABEL,
  MEDIA_STATE_LABEL,
  type MediaItem,
  type MediaKind,
  type MediaProcessingState,
} from '@/services/media.service';
import {
  BulkActionBar,
  BulkDeleteFailures,
  Column,
  DataTable,
  RestoreRowButton,
  TrashToggle,
} from '@/shared/components/data';
import {
  KIND_OPTIONS,
  MEDIA_PAGE_SIZE,
  resolveMediaThumbnailUrl,
  STATE_COLOR,
  STATE_OPTIONS,
} from './mediaHelpers';

function KindIcon({ kind }: { kind: MediaKind }) {
  switch (kind) {
    case 'model':
      return <IconCube size={22} />;
    case 'audio':
      return <IconMusic size={22} />;
    case 'subtitle':
      return <IconBadgeCc size={22} />;
    default:
      return null;
  }
}

function Thumbnail({ media, trash }: { media: MediaItem; trash: boolean }) {
  const thumbnail = resolveMediaThumbnailUrl(media, trash);
  if (thumbnail) {
    // Bản thu nhỏ nhỏ nhất (≥ 48 px × mật độ màn hình) thay vì ảnh gốc; lazy + async decode: bảng 20–100 dòng không
    // tải/giải mã mọi ảnh ngay khi mở trang.
    return <Image loading="lazy" decoding="async" src={thumbnail} alt="" w={48} h={48} fit="cover" radius="xs" />;
  }
  return (
    <Center w={48} h={48} bg="gray.1" c="gray.7" style={{ borderRadius: 4 }} aria-hidden>
      <KindIcon kind={media.kind} />
    </Center>
  );
}

export interface MediaRowActions {
  onPreview: (media: MediaItem) => void;
  onEdit: (media: MediaItem) => void;
  onDelete: (media: MediaItem) => void;
  onRestoreSingle: (id: string) => void;
}

export function getMediaEmptyText(trash: boolean): string {
  return trash
    ? 'Không có media đã xóa phù hợp với bộ lọc.'
    : 'Chưa có media nào phù hợp với bộ lọc.';
}

export function buildMediaColumns({
  trash,
  actions,
  isRestorePending,
}: {
  trash: boolean;
  actions: MediaRowActions;
  isRestorePending: boolean;
}): Column<MediaItem>[] {
  return [
    {
      key: 'preview',
      header: '',
      width: 64,
      // Media đã xóa không còn được phân phối: hiện biểu tượng loại thay cho ảnh.
      render: (m) => <Thumbnail media={m} trash={trash} />,
    },
    {
      key: 'name',
      header: 'Tệp',
      render: (m) => (
        <Stack gap={2}>
          <Text size="sm" fw={600} lineClamp={1}>
            {m.originalName ?? 'Không rõ tên'}
          </Text>
          <Text size="xs" c="dimmed">
            {m.mimeType} · {formatBytes(m.sizeBytes)}
          </Text>
        </Stack>
      ),
    },
    {
      key: 'kind',
      header: 'Loại',
      render: (m) => (
        <Badge variant="light" size="sm">
          {MEDIA_KIND_LABEL[m.kind]}
        </Badge>
      ),
    },
    {
      key: 'state',
      header: 'Trạng thái',
      render: (m) => (
        <Badge color={STATE_COLOR[m.processingState]} variant="light" size="sm">
          {MEDIA_STATE_LABEL[m.processingState]}
        </Badge>
      ),
    },
    {
      key: 'rights',
      header: 'Quyền sử dụng',
      render: (m) =>
        hasMediaRights(m) ? (
          <Badge color="teal" variant="dot" size="sm">Đủ</Badge>
        ) : (
          <Tooltip label="Cần nguồn, tác giả và giấy phép trước khi gửi duyệt hiện vật dùng media này">
            <Badge color="orange" variant="dot" size="sm">Thiếu</Badge>
          </Tooltip>
        ),
    },
    {
      key: 'createdAt',
      header: 'Ngày tải lên',
      render: (m) => (
        <Text size="xs" c="dimmed">
          {new Date(m.createdAt).toLocaleString('vi-VN')}
        </Text>
      ),
    },
    ...(trash
      ? [
          {
            key: 'deletedAt',
            header: 'Ngày xóa',
            render: (m: MediaItem) => <Text size="xs" c="dimmed">{formatDeletedAt(m.deletedAt)}</Text>,
          },
        ]
      : []),
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (m) =>
        trash ? (
          <Group gap={6} justify="flex-end" wrap="nowrap">
            <RestoreRowButton
              label={`Khôi phục media ${m.originalName ?? m.id}`}
              disabled={isRestorePending}
              onClick={() => actions.onRestoreSingle(m.id)}
            />
          </Group>
        ) : (
          <Group gap={6} justify="flex-end" wrap="nowrap">
            <Tooltip label="Xem trước">
              <ActionIcon variant="subtle" color="blue" aria-label="Xem trước" onClick={() => actions.onPreview(m)}>
                <IconEye size={18} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Sửa mô tả & quyền sử dụng">
              <ActionIcon variant="subtle" aria-label="Sửa thông tin" onClick={() => actions.onEdit(m)}>
                <IconEdit size={18} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Xóa media">
              <ActionIcon variant="subtle" color="red" aria-label="Xóa" onClick={() => actions.onDelete(m)}>
                <IconTrash size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        ),
    },
  ];
}

export interface MediaListSectionProps {
  search: string;
  onSearchChange: (value: string) => void;
  kindFilter: MediaKind | null;
  onKindFilterChange: (value: MediaKind | null) => void;
  stateFilter: MediaProcessingState | null;
  onStateFilterChange: (value: MediaProcessingState | null) => void;
  trash: boolean;
  onTrashChange: (value: boolean) => void;
  items: MediaItem[];
  total: number;
  page: number;
  loading: boolean;
  onPageChange: (page: number) => void;
  actions: MediaRowActions;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  onClearSelection: () => void;
  bulkPending: boolean;
  bulkFailures: string[] | null;
  onDismissBulkFailures: () => void;
  onBulkAction: () => void;
  isRestorePending: boolean;
}

/** Bộ lọc tìm kiếm/loại/trạng thái, chuyển thùng rác và bảng thư viện media. */
export function MediaListSection({
  search,
  onSearchChange,
  kindFilter,
  onKindFilterChange,
  stateFilter,
  onStateFilterChange,
  trash,
  onTrashChange,
  items,
  total,
  page,
  loading,
  onPageChange,
  actions,
  selectedIds,
  onSelectedIdsChange,
  onClearSelection,
  bulkPending,
  bulkFailures,
  onDismissBulkFailures,
  onBulkAction,
  isRestorePending,
}: MediaListSectionProps) {
  const columns = buildMediaColumns({ trash, actions, isRestorePending });

  return (
    <>
      <Card withBorder p="md" mb="md" radius="sm">
        <Grid gutter="md" align="flex-end">
          <Grid.Col span={{ base: 12, sm: 6 }}>
            <TextInput
              leftSection={<IconSearch size={16} />}
              placeholder="Tìm theo tên tệp, mô tả, nguồn, tác giả..."
              value={search}
              onChange={(e) => onSearchChange(e.currentTarget.value)}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <Select
              placeholder="Tất cả loại"
              data={KIND_OPTIONS}
              value={kindFilter}
              clearable
              onChange={(value) => onKindFilterChange(value as MediaKind | null)}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <Select
              placeholder="Tất cả trạng thái"
              data={STATE_OPTIONS}
              value={stateFilter}
              clearable
              onChange={(value) => onStateFilterChange(value as MediaProcessingState | null)}
            />
          </Grid.Col>
        </Grid>
        <Group mt="sm">
          <TrashToggle trash={trash} onChange={onTrashChange} />
          {trash && (
            <Text size="xs" c="dimmed">
              Media đã xóa quá 30 ngày và không còn hiện vật nào dùng sẽ bị xóa vĩnh viễn (kể cả file).
            </Text>
          )}
        </Group>
      </Card>

      <BulkActionBar
        count={selectedIds.length}
        onClear={onClearSelection}
        action={trash ? 'restore' : 'delete'}
        loading={bulkPending}
        onDelete={onBulkAction}
      />
      <BulkDeleteFailures
        failures={bulkFailures}
        onClose={onDismissBulkFailures}
        action={trash ? 'restore' : 'delete'}
      />

      <Card withBorder p={0} radius="sm">
        <DataTable
          columns={columns}
          data={items}
          rowKey={(m) => m.id}
          selection={{
            selectedIds,
            onChange: onSelectedIdsChange,
            rowLabel: (m) => m.originalName ?? m.id,
          }}
          total={total}
          page={page}
          pageSize={MEDIA_PAGE_SIZE}
          onPageChange={onPageChange}
          loading={loading}
          emptyText={getMediaEmptyText(trash)}
        />
      </Card>
    </>
  );
}
