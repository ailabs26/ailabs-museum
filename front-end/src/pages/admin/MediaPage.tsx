import { useRef, useState } from 'react';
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
import { useForm } from '@mantine/form';
import {
  IconBadgeCc,
  IconCube,
  IconEdit,
  IconEye,
  IconMusic,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { formatBytes, hasMediaRights, uploadSizeError } from '@/helpers/mediaLibrary';
import type { MediaItem, MediaKind, MediaProcessingState } from '@/services/media.service';
import { MEDIA_KIND_LABEL, MEDIA_STATE_LABEL, mediaService } from '@/services/media.service';
import {
  BulkActionBar, BulkDeleteFailures, Column, DataTable, RestoreRowButton, TrashToggle,
} from '@/shared/components/data';
import { formatDeletedAt } from '@/helpers/bulkDelete';
import { useBulkDelete, useBulkRestore } from '@/shared/hooks/useBulkDelete';
import { useRowSelection } from '@/shared/hooks/useRowSelection';
import { confirmAction, notify } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { StorageQuotaBar } from '@/components/cms/StorageQuotaBar';
import {
  buildMediaListParams,
  buildMediaUpdateInput,
  createInitialMediaMetadataValues,
  KIND_OPTIONS,
  MEDIA_METADATA_VALIDATORS,
  MEDIA_PAGE_SIZE,
  resolveMediaThumbnailUrl,
  STATE_COLOR,
  STATE_OPTIONS,
  toMediaMetadataValues,
  type MetadataFormValues,
} from './media/mediaHelpers';
import { MediaModals } from './media/MediaModals';
import { MediaUploadCard } from './media/MediaUploadCard';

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

function Thumbnail({ media }: { media: MediaItem }) {
  const thumbnail = resolveMediaThumbnailUrl(media);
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

/** Thư viện media CMS: upload qua pipeline kiểm định dạng, sửa quyền sử dụng, xem trước, xóa theo BR-21. */
export function MediaPage() {
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const resetUploadRef = useRef<() => void>(null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<MediaKind | null>(null);
  const [stateFilter, setStateFilter] = useState<MediaProcessingState | null>(null);
  // Mục Đã xóa (thùng rác): xem và khôi phục media đã xóa mềm (file vẫn được giữ).
  const [trash, setTrash] = useState(false);

  const [uploadKind, setUploadKind] = useState<MediaKind>('image');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [previewing, setPreviewing] = useState<MediaItem | null>(null);
  const [editing, setEditing] = useState<MediaItem | null>(null);

  const mediaQuery = useQuery({
    queryKey: ['admin-media', page, search, kindFilter, stateFilter, trash],
    queryFn: () =>
      mediaService.list(buildMediaListParams({ page, search, kindFilter, stateFilter, trash })),
    placeholderData: keepPreviousData,
  });

  const form = useForm<MetadataFormValues>({
    initialValues: createInitialMediaMetadataValues(),
    validate: MEDIA_METADATA_VALIDATORS,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-media'] });
  const selection = useRowSelection(`${page}|${search}|${kindFilter ?? ''}|${stateFilter ?? ''}|${trash}`);
  const nameOf = (id: string) => mediaQuery.data?.items.find((media) => media.id === id)?.originalName ?? undefined;
  // Media đang được dùng (BR-21) chỉ back-end biết: không khóa trước, lý do hiện trong danh sách bị chặn.
  const bulk = useBulkDelete({
    removeMany: mediaService.removeMany, noun: 'media', nameOf, onSuccess: selection.clear, onSettled: invalidate,
  });
  const restore = useBulkRestore({
    restoreMany: mediaService.restoreMany, noun: 'media', nameOf, onSuccess: selection.clear, onSettled: invalidate,
  });
  const bulkAction = trash ? restore : bulk;

  const openEdit = (media: MediaItem) => {
    setEditing(media);
    form.setValues(toMediaMetadataValues(media));
    form.resetDirty();
  };

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      mediaService.upload(file, { kind: uploadKind, onProgress: setUploadProgress }),
    onMutate: () => {
      setUploadError(null);
      setUploadProgress(0);
    },
    onSuccess: (media) => {
      notify.success(`Đã tải lên "${media.originalName ?? media.id}". Hãy bổ sung nguồn, tác giả và giấy phép.`);
      void invalidate();
      openEdit(media);
    },
    onError: (err) => {
      // 413 (quá dung lượng), 422 (sai định dạng / bị cách ly): back-end trả thông điệp cụ thể.
      setUploadError(err instanceof ApiException ? err.message : 'Tải lên thất bại, vui lòng thử lại');
    },
    onSettled: () => {
      setUploadProgress(null);
      resetUploadRef.current?.();
    },
  });

  const saveMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: MetadataFormValues }) =>
      mediaService.update(id, buildMediaUpdateInput(values)),
    onSuccess: () => {
      notify.success('Đã lưu thông tin media');
      setEditing(null);
      void invalidate();
    },
    onError: (err) => {
      if (err instanceof ApiException) form.setErrors(err.fieldErrors);
      notify.error(err instanceof Error ? err.message : 'Lưu thông tin media thất bại');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => mediaService.delete(id),
    onSuccess: async () => {
      notify.success('Đã xóa media');
      await invalidate();
      titleRef.current?.focus();
    },
    onError: (err) => {
      // 409 (BR-21): media đang được hiện vật đã xuất bản / bản chờ duyệt sử dụng.
      notify.error(err instanceof Error ? err.message : 'Xóa media thất bại');
    },
  });

  const handleFile = (file: File | null) => {
    if (!file) return;
    const sizeError = uploadSizeError(file.size, uploadKind);
    if (sizeError) {
      setUploadError(sizeError);
      resetUploadRef.current?.();
      return;
    }
    uploadMutation.mutate(file);
  };

  const handleDelete = (media: MediaItem) => {
    confirmAction({
      message: `Xóa "${media.originalName ?? media.id}"? Media đang được hiện vật đã xuất bản hoặc bản chờ duyệt sử dụng sẽ không xóa được.`,
      danger: true,
      confirmLabel: 'Xóa media',
      onConfirm: () => deleteMutation.mutate(media.id),
    });
  };

  const columns: Column<MediaItem>[] = [
    {
      key: 'preview',
      header: '',
      width: 64,
      // Media đã xóa không còn được phân phối: hiện biểu tượng loại thay cho ảnh.
      render: (m) => <Thumbnail media={trash ? { ...m, url: null } : m} />,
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
    ...(trash ? [{
      key: 'deletedAt',
      header: 'Ngày xóa',
      render: (m: MediaItem) => <Text size="xs" c="dimmed">{formatDeletedAt(m.deletedAt)}</Text>,
    }] : []),
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (m) => trash ? (
        <Group gap={6} justify="flex-end" wrap="nowrap">
          <RestoreRowButton label={`Khôi phục media ${m.originalName ?? m.id}`} disabled={restore.isPending}
            onClick={() => restore.confirmRestore([m.id])} />
        </Group>
      ) : (
        <Group gap={6} justify="flex-end" wrap="nowrap">
          <Tooltip label="Xem trước">
            <ActionIcon variant="subtle" color="blue" aria-label="Xem trước" onClick={() => setPreviewing(m)}>
              <IconEye size={18} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Sửa mô tả & quyền sử dụng">
            <ActionIcon variant="subtle" aria-label="Sửa thông tin" onClick={() => openEdit(m)}>
              <IconEdit size={18} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Xóa media">
            <ActionIcon variant="subtle" color="red" aria-label="Xóa" onClick={() => handleDelete(m)}>
              <IconTrash size={18} />
            </ActionIcon>
          </Tooltip>
        </Group>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titleRef={titleRef}
        title="Media"
        description="Thư viện model 3D, ảnh, audio thuyết minh và phụ đề dùng cho hiện vật"
      />

      <StorageQuotaBar />

      <MediaUploadCard
        uploadKind={uploadKind}
        onUploadKindChange={setUploadKind}
        onFile={handleFile}
        resetUploadRef={resetUploadRef}
        isUploading={uploadMutation.isPending}
        uploadProgress={uploadProgress}
        uploadError={uploadError}
        onDismissError={() => setUploadError(null)}
      />

      <Card withBorder p="md" mb="md" radius="sm">
        <Grid gutter="md" align="flex-end">
          <Grid.Col span={{ base: 12, sm: 6 }}>
            <TextInput
              leftSection={<IconSearch size={16} />}
              placeholder="Tìm theo tên tệp, mô tả, nguồn, tác giả..."
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setPage(1);
              }}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <Select
              placeholder="Tất cả loại"
              data={KIND_OPTIONS}
              value={kindFilter}
              clearable
              onChange={(value) => {
                setKindFilter(value as MediaKind | null);
                setPage(1);
              }}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <Select
              placeholder="Tất cả trạng thái"
              data={STATE_OPTIONS}
              value={stateFilter}
              clearable
              onChange={(value) => {
                setStateFilter(value as MediaProcessingState | null);
                setPage(1);
              }}
            />
          </Grid.Col>
        </Grid>
        <Group mt="sm">
          <TrashToggle trash={trash} onChange={(value) => { setTrash(value); setPage(1); }} />
          {trash && (
            <Text size="xs" c="dimmed">
              Media đã xóa quá 30 ngày và không còn hiện vật nào dùng sẽ bị xóa vĩnh viễn (kể cả file).
            </Text>
          )}
        </Group>
      </Card>

      <BulkActionBar count={selection.selectedIds.length} onClear={selection.clear}
        action={trash ? 'restore' : 'delete'} loading={bulkAction.isPending}
        onDelete={() => (trash ? restore.confirmRestore : bulk.confirmDelete)(selection.selectedIds)} />
      <BulkDeleteFailures failures={bulkAction.failures} onClose={bulkAction.dismissFailures}
        action={trash ? 'restore' : 'delete'} />
      <Card withBorder p={0} radius="sm">
        <DataTable
          columns={columns}
          data={mediaQuery.data?.items ?? []}
          rowKey={(m) => m.id}
          selection={{
            selectedIds: selection.selectedIds,
            onChange: selection.setSelectedIds,
            rowLabel: (m) => m.originalName ?? m.id,
          }}
          total={mediaQuery.data?.total ?? 0}
          page={page}
          pageSize={MEDIA_PAGE_SIZE}
          onPageChange={setPage}
          loading={mediaQuery.isLoading}
          emptyText={trash ? 'Không có media đã xóa phù hợp với bộ lọc.' : 'Chưa có media nào phù hợp với bộ lọc.'}
        />
      </Card>

      <MediaModals
        previewing={previewing}
        onClosePreview={() => setPreviewing(null)}
        editing={editing}
        onCloseEdit={() => setEditing(null)}
        form={form}
        isSaving={saveMutation.isPending}
        onSaveMetadata={(id, values) => saveMutation.mutate({ id, values })}
      />
    </>
  );
}
