import { useRef, useState } from 'react';
import { Button, Flex, Select, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDisclosure } from '@mantine/hooks';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { useAuth } from '@/core/auth/use-auth';
import { PERMISSIONS } from '@/core/auth/permissions';
import { confirmAction, notify } from '@/shared/components/feedback';
import { TrashToggle } from '@/shared/components/data';
import { useBulkDelete, useBulkRestore } from '@/shared/hooks/useBulkDelete';
import { useRowSelection } from '@/shared/hooks/useRowSelection';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { RoomRow, roomsService } from '@/services/rooms.service';
import {
  buildCreateRoomInput,
  buildRoomsListParams,
  buildUpdateRoomInput,
  createInitialRoomFormValues,
  STATUS_FILTER_OPTIONS,
  toKebabCase,
  toRoomFormValues,
  validateRoomName,
  validateRoomSlug,
  type RoomFormValues,
} from './rooms/roomHelpers';
import { RoomFormDrawer } from './rooms/RoomFormDrawer';
import { RoomsListSection } from './rooms/RoomsListSection';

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

  const data = roomsQuery.data;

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

      <RoomsListSection
        trash={trash}
        items={data?.items ?? []}
        loading={roomsQuery.isLoading}
        page={data?.page}
        pageSize={data?.pageSize}
        total={data?.total}
        onPageChange={setPage}
        permissions={{ canUpdate, canDelete, canPrintQr }}
        actions={{
          onEdit: openEdit,
          onDelete: handleDelete,
          onRestoreSingle: (id) => restore.confirmRestore([id]),
        }}
        selectedIds={selection.selectedIds}
        onSelectedIdsChange={selection.setSelectedIds}
        onClearSelection={selection.clear}
        bulkPending={bulkAction.isPending}
        bulkFailures={bulkAction.failures}
        onDismissBulkFailures={bulkAction.dismissFailures}
        onBulkAction={() => (trash ? restore.confirmRestore : bulk.confirmDelete)(selection.selectedIds)}
        isRestorePending={restore.isPending}
      />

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

