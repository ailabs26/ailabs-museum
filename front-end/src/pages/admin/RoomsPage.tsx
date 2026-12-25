import { useRef, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Center,
  Code,
  Divider,
  Flex,
  Group,
  Loader,
  Pagination,
  Select,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDisclosure } from '@mantine/hooks';
import { IconEdit, IconPlus, IconPrinter, IconSearch, IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { useAuth } from '@/core/auth/use-auth';
import { PERMISSIONS } from '@/core/auth/permissions';
import { confirmAction, notify } from '@/shared/components/feedback';
import {
  BulkActionBar, BulkDeleteFailures, Column, DataTable, EmptyState, RestoreRowButton, TrashToggle,
} from '@/shared/components/data';
import { formatDeletedAt } from '@/helpers/bulkDelete';
import { useBulkDelete, useBulkRestore } from '@/shared/hooks/useBulkDelete';
import { useRowSelection } from '@/shared/hooks/useRowSelection';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { RoomRow, roomsService } from '@/services/rooms.service';
import {
  buildCreateRoomInput,
  buildRoomsListParams,
  buildUpdateRoomInput,
  createInitialRoomFormValues,
  roomDeleteBlock,
  STATUS_FILTER_OPTIONS,
  toKebabCase,
  toRoomFormValues,
  validateRoomName,
  validateRoomSlug,
  type RoomFormValues,
} from './rooms/roomHelpers';
import { RoomFormDrawer } from './rooms/RoomFormDrawer';

export function RoomsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [editing, setEditing] = useState<RoomRow | null>(null);
  const [opened, drawer] = useDisclosure(false);
  const [autoSlug, setAutoSlug] = useState(true);
  // Mục Đã xóa (thùng rác): xem và khôi phục phòng đã xóa mềm.
  const [trash, setTrash] = useState(false);

  const canCreate = hasPermission(PERMISSIONS.ROOM_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.ROOM_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.ROOM_DELETE);
  const canPrintQr = hasPermission(PERMISSIONS.EXHIBIT_READ);

  const listParams = buildRoomsListParams({ page, search, statusFilter, trash });

  const roomsQuery = useQuery({
    queryKey: ['rooms', page, search, listParams.status, trash],
    queryFn: () => roomsService.list(listParams),
    placeholderData: keepPreviousData,
  });

  const form = useForm<RoomFormValues>({
    initialValues: createInitialRoomFormValues(),
    validate: {
      name: validateRoomName,
      slug: (v) => validateRoomSlug(v, Boolean(editing)),
    },
  });

  const invalidate = () => Promise.all([
    ['rooms'], ['rooms-all-select'], ['stats', 'overview'], ['stats', 'charts'],
    ['museum-tour'], ['museum-footer'], ['public-room'], ['public-exhibit-search'], ['exhibit-location'],
  ].map(queryKey => queryClient.invalidateQueries({ queryKey })));
  const selection = useRowSelection(`${page}|${search}|${statusFilter}|${trash}`);
  const nameOf = (id: string) => roomsQuery.data?.items.find((room) => room.id === id)?.name;
  const bulk = useBulkDelete({
    removeMany: roomsService.removeMany, noun: 'phòng', nameOf, onSuccess: selection.clear, onSettled: invalidate,
  });
  const restore = useBulkRestore({
    restoreMany: roomsService.restoreMany, noun: 'phòng', nameOf, onSuccess: selection.clear, onSettled: invalidate,
  });
  const bulkAction = trash ? restore : bulk;
  /** BR-20: phòng còn hiện vật (đã bỏ qua hiện vật xóa mềm) thì không chọn để xóa được. Thùng rác: chọn được hết. */
  const deleteBlock = (room: RoomRow) => roomDeleteBlock(room, trash);
  const toggleSelected = (id: string) => selection.setSelectedIds(
    selection.selectedIds.includes(id)
      ? selection.selectedIds.filter((item) => item !== id)
      : [...selection.selectedIds, id],
  );

  const saveMutation = useMutation({
    mutationFn: (values: RoomFormValues) =>
      editing
        ? roomsService.update(editing.id, buildUpdateRoomInput(values))
        : roomsService.create(buildCreateRoomInput(values)),
    onSuccess: (saved) => {
      notify.success(
        editing
          ? `Đã cập nhật phòng "${saved.name}"`
          : `Đã tạo phòng mới "${saved.name}"`,
      );
      drawer.close();
      invalidate();
    },
    onError: (err) => {
      if (err instanceof ApiException) {
        if (err.status === 409) {
          form.setFieldError('slug', err.message);
          notify.error(err.message);
          return;
        }
        notify.error(err.message);
      } else {
        notify.error('Có lỗi xảy ra khi lưu phòng trưng bày');
      }
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => roomsService.remove(id),
    onSuccess: async () => {
      notify.success('Đã xóa mềm phòng trưng bày thành công');
      await invalidate();
      titleRef.current?.focus();
    },
    onError: (err) => {
      if (err instanceof ApiException) {
        notify.error(err.message);
      } else {
        notify.error('Không thể xóa phòng trưng bày');
      }
    },
  });

  const openCreate = () => {
    setEditing(null);
    setAutoSlug(true);
    form.reset();
    form.setValues(createInitialRoomFormValues());
    drawer.open();
  };

  const openEdit = (room: RoomRow) => {
    setEditing(room);
    setAutoSlug(false);
    form.clearErrors();
    form.setValues(toRoomFormValues(room));
    drawer.open();
  };

  const handleNameChange = (name: string) => {
    form.setFieldValue('name', name);
    if (!editing && autoSlug) {
      form.setFieldValue('slug', toKebabCase(name));
    }
  };

  const handleDelete = (room: RoomRow) => {
    if (room.exhibitsCount > 0) {
      notify.error(
        `Không thể xóa phòng "${room.name}" vì đang chứa ${room.exhibitsCount} hiện vật (quy tắc BR-20). Vui lòng gỡ hoặc chuyển hiện vật trước.`,
      );
      return;
    }

    confirmAction({
      message: `Bạn có chắc chắn muốn xóa mềm phòng "${room.name}" (${room.slug})?`,
      danger: true,
      onConfirm: () => removeMutation.mutate(room.id),
    });
  };

  const columns: Column<RoomRow>[] = [
    {
      key: 'name',
      header: 'Phòng trưng bày',
      render: (r) => (
        <Stack gap={2}>
          <Text fw={600} size="sm">
            {r.name}
          </Text>
          {r.description ? (
            <Text size="xs" c="dimmed" lineClamp={1}>
              {r.description}
            </Text>
          ) : (
            <Text size="xs" c="dimmed" fs="italic">
              Chưa có mô tả
            </Text>
          )}
        </Stack>
      ),
    },
    {
      key: 'slug',
      header: 'Slug (Định danh URL)',
      render: (r) => (
        <Code fz="xs" fw={500}>
          {r.slug}
        </Code>
      ),
    },
    {
      key: 'exhibitsCount',
      header: 'Hiện vật',
      render: (r) => (
        <Badge
          variant="light"
          color={r.exhibitsCount > 0 ? 'blue' : 'gray'}
          size="sm"
        >
          {r.exhibitsCount} hiện vật
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <Badge
          color={r.status === 'active' ? 'teal' : 'gray'}
          variant={r.status === 'active' ? 'filled' : 'light'}
          size="sm"
        >
          {r.status === 'active' ? 'Hoạt động' : 'Đã lưu trữ'}
        </Badge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Ngày tạo',
      render: (r) => (
        <Text size="xs" c="dimmed">
          {new Date(r.createdAt).toLocaleDateString('vi-VN')}
        </Text>
      ),
    },
    ...(trash ? [{
      key: 'deletedAt',
      header: 'Ngày xóa',
      render: (r: RoomRow) => <Text size="xs" c="dimmed">{formatDeletedAt(r.deletedAt)}</Text>,
    }] : []),
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => trash ? (
        <Group gap={6} justify="flex-end" wrap="nowrap">
          <RestoreRowButton label={`Khôi phục phòng ${r.name}`} disabled={restore.isPending}
            onClick={() => restore.confirmRestore([r.id])} />
        </Group>
      ) : (
        <Group gap={6} justify="flex-end" wrap="nowrap">
          {canPrintQr && (
            <Tooltip label="In mã QR các hiện vật của phòng">
              <ActionIcon variant="subtle" color="dark" component={Link} to={`/admin/rooms/${r.id}/qr`} aria-label={`In mã QR phòng ${r.name}`}>
                <IconPrinter size={18} />
              </ActionIcon>
            </Tooltip>
          )}
          {canUpdate && (
            <Tooltip label="Chỉnh sửa thông tin phòng">
              <ActionIcon
                variant="subtle"
                aria-label="Sửa"
                onClick={() => openEdit(r)}
              >
                <IconEdit size={18} />
              </ActionIcon>
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip
              label={
                r.exhibitsCount > 0
                  ? `Chặn xóa: Phòng chứa ${r.exhibitsCount} hiện vật (BR-20)`
                  : 'Xóa mềm phòng trưng bày'
              }
            >
              <ActionIcon
                variant="subtle"
                color={r.exhibitsCount > 0 ? 'gray' : 'red'}
                disabled={r.exhibitsCount > 0}
                aria-label="Xóa"
                onClick={() => handleDelete(r)}
              >
                <IconTrash size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      ),
    },
  ];

  const data = roomsQuery.data;
  const totalPages =
    data?.total && data?.pageSize ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 0;

  return (
    <>
      <PageHeader
        titleRef={titleRef}
        title="Quản lý Phòng trưng bày"
        description="Quản lý thông tin các phòng, kiểm soát trạng thái hiển thị 3D và hiện vật liên kết"
        actions={
          canCreate && !trash ? (
            <Button
              leftSection={<IconPlus size={16} />}
              onClick={openCreate}
              w={{ base: '100%', sm: 'auto' }}
            >
              Tạo phòng mới
            </Button>
          ) : undefined
        }
      />

      <Flex direction={{ base: 'column', sm: 'row' }} gap="sm" mb="md">
        <TextInput
          placeholder="Tìm theo tên phòng hoặc slug..."
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.currentTarget.value);
          }}
          style={{ flex: 1 }}
        />
        <Select
          data={STATUS_FILTER_OPTIONS}
          value={statusFilter}
          onChange={(val) => {
            setPage(1);
            setStatusFilter(val ?? 'all');
          }}
          w={{ base: '100%', sm: 220 }}
          clearable={false}
        />
        {canDelete && <TrashToggle trash={trash} onChange={(value) => { setPage(1); setTrash(value); }} />}
      </Flex>

      {canDelete && (
        <>
          <BulkActionBar count={selection.selectedIds.length} onClear={selection.clear}
            action={trash ? 'restore' : 'delete'} loading={bulkAction.isPending}
            onDelete={() => (trash ? restore.confirmRestore : bulk.confirmDelete)(selection.selectedIds)} />
          <BulkDeleteFailures failures={bulkAction.failures} onClose={bulkAction.dismissFailures}
            action={trash ? 'restore' : 'delete'} />
        </>
      )}

      {/* Giao diện Desktop (Table) */}
      <Box visibleFrom="sm">
        <DataTable
          columns={columns}
          data={data?.items ?? []}
          rowKey={(r) => r.id}
          selection={canDelete ? {
            selectedIds: selection.selectedIds,
            onChange: selection.setSelectedIds,
            disabledReason: deleteBlock,
            rowLabel: (r) => r.name,
          } : undefined}
          loading={roomsQuery.isLoading}
          page={data?.page}
          pageSize={data?.pageSize}
          total={data?.total}
          onPageChange={setPage}
          emptyText={trash ? 'Không có phòng đã xóa' : 'Chưa có phòng trưng bày nào'}
          minWidth={720}
        />
      </Box>

      {/* Giao diện Mobile (Card List) */}
      <Stack hiddenFrom="sm" gap="sm">
        {roomsQuery.isLoading ? (
          <Center py="xl">
            <Loader size="sm" />
          </Center>
        ) : (data?.items ?? []).length === 0 ? (
          <EmptyState text={trash ? 'Không có phòng đã xóa' : 'Chưa có phòng trưng bày nào'} />
        ) : (
          (data?.items ?? []).map((room) => (
            <Card key={room.id} withBorder radius="md" p="sm" shadow="xs">
              <Group justify="space-between" align="flex-start" wrap="nowrap" mb="xs">
                {canDelete && (
                  <Checkbox mt={2} aria-label={`Chọn ${room.name}`}
                    checked={selection.selectedIds.includes(room.id)}
                    disabled={!!deleteBlock(room)}
                    onChange={() => toggleSelected(room.id)} />
                )}
                <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                  <Text fw={600} size="sm" lineClamp={1}>
                    {room.name}
                  </Text>
                  <Code fz="xs" fw={500} style={{ alignSelf: 'flex-start' }}>
                    {room.slug}
                  </Code>
                </Stack>
                <Badge
                  color={room.status === 'active' ? 'teal' : 'gray'}
                  variant={room.status === 'active' ? 'filled' : 'light'}
                  size="sm"
                >
                  {room.status === 'active' ? 'Hoạt động' : 'Đã lưu trữ'}
                </Badge>
              </Group>

              {room.description ? (
                <Text size="xs" c="dimmed" lineClamp={2} mb="xs">
                  {room.description}
                </Text>
              ) : (
                <Text size="xs" c="dimmed" fs="italic" mb="xs">
                  Chưa có mô tả
                </Text>
              )}

              <Divider my="xs" />

              <Group justify="space-between" align="center">
                <Group gap={6}>
                  <Badge
                    variant="light"
                    color={room.exhibitsCount > 0 ? 'blue' : 'gray'}
                    size="xs"
                  >
                    {room.exhibitsCount} hiện vật
                  </Badge>
                  <Text size="xs" c="dimmed">
                    {trash ? `Xóa lúc ${formatDeletedAt(room.deletedAt)}` : new Date(room.createdAt).toLocaleDateString('vi-VN')}
                  </Text>
                </Group>

                {trash ? (
                  <RestoreRowButton label={`Khôi phục phòng ${room.name}`} disabled={restore.isPending}
                    onClick={() => restore.confirmRestore([room.id])} />
                ) : (
                <Group gap={6} wrap="nowrap">
                  {canPrintQr && (
                    <ActionIcon variant="subtle" color="dark" component={Link} to={`/admin/rooms/${room.id}/qr`} aria-label={`In mã QR phòng ${room.name}`}>
                      <IconPrinter size={18} />
                    </ActionIcon>
                  )}
                  {canUpdate && (
                    <ActionIcon
                      variant="subtle"
                      aria-label="Sửa"
                      onClick={() => openEdit(room)}
                    >
                      <IconEdit size={18} />
                    </ActionIcon>
                  )}
                  {canDelete && (
                    <Tooltip
                      label={
                        room.exhibitsCount > 0
                          ? `Chặn xóa: Phòng chứa ${room.exhibitsCount} hiện vật (BR-20)`
                          : 'Xóa mềm phòng trưng bày'
                      }
                    >
                      <ActionIcon
                        variant="subtle"
                        color={room.exhibitsCount > 0 ? 'gray' : 'red'}
                        disabled={room.exhibitsCount > 0}
                        aria-label="Xóa"
                        onClick={() => handleDelete(room)}
                      >
                        <IconTrash size={18} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                </Group>
                )}
              </Group>
            </Card>
          ))
        )}

        {totalPages > 1 && data?.page && (
          <Group justify="space-between" mt="md" wrap="wrap">
            <Text size="xs" c="dimmed">
              Tổng {data.total} bản ghi
            </Text>
            <Pagination
              value={data.page}
              total={totalPages}
              onChange={setPage}
              size="sm"
            />
          </Group>
        )}
      </Stack>

      <RoomFormDrawer
        opened={opened}
        onClose={drawer.close}
        editing={editing}
        form={form}
        isSaving={saveMutation.isPending}
        onNameChange={handleNameChange}
        onSlugChange={(slug) => {
          setAutoSlug(false);
          form.setFieldValue('slug', slug);
        }}
        onSubmit={(values) => saveMutation.mutate(values)}
      />
    </>
  );
}

