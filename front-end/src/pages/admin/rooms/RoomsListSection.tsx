import {
  ActionIcon,
  Badge,
  Box,
  Card,
  Center,
  Checkbox,
  Code,
  Divider,
  Group,
  Loader,
  Pagination,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import { IconEdit, IconPrinter, IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { formatDeletedAt } from '@/helpers/bulkDelete';
import type { RoomRow } from '@/services/rooms.service';
import {
  BulkActionBar,
  BulkDeleteFailures,
  Column,
  DataTable,
  EmptyState,
  RestoreRowButton,
} from '@/shared/components/data';
import { roomDeleteBlock } from './roomHelpers';

export interface RoomRowPermissions {
  canUpdate: boolean;
  canDelete: boolean;
  canPrintQr: boolean;
}

export interface RoomRowActions {
  onEdit: (room: RoomRow) => void;
  onDelete: (room: RoomRow) => void;
  onRestoreSingle: (id: string) => void;
}

export function getRoomsEmptyText(trash: boolean): string {
  return trash ? 'Không có phòng đã xóa' : 'Chưa có phòng trưng bày nào';
}

export function getRoomsTotalPages(total?: number, pageSize?: number): number {
  return total && pageSize ? Math.max(1, Math.ceil(total / pageSize)) : 0;
}

export function buildRoomColumns({
  trash,
  permissions,
  actions,
  isRestorePending,
}: {
  trash: boolean;
  permissions: RoomRowPermissions;
  actions: RoomRowActions;
  isRestorePending: boolean;
}): Column<RoomRow>[] {
  const { canUpdate, canDelete, canPrintQr } = permissions;
  return [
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
        <Badge variant="light" color={r.exhibitsCount > 0 ? 'blue' : 'gray'} size="sm">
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
    ...(trash
      ? [
          {
            key: 'deletedAt',
            header: 'Ngày xóa',
            render: (r: RoomRow) => <Text size="xs" c="dimmed">{formatDeletedAt(r.deletedAt)}</Text>,
          },
        ]
      : []),
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        trash ? (
          <Group gap={6} justify="flex-end" wrap="nowrap">
            <RestoreRowButton
              label={`Khôi phục phòng ${r.name}`}
              disabled={isRestorePending}
              onClick={() => actions.onRestoreSingle(r.id)}
            />
          </Group>
        ) : (
          <Group gap={6} justify="flex-end" wrap="nowrap">
            {canPrintQr && (
              <Tooltip label="In mã QR các hiện vật của phòng">
                <ActionIcon
                  variant="subtle"
                  color="dark"
                  component={Link}
                  to={`/admin/rooms/${r.id}/qr`}
                  aria-label={`In mã QR phòng ${r.name}`}
                >
                  <IconPrinter size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            {canUpdate && (
              <Tooltip label="Chỉnh sửa thông tin phòng">
                <ActionIcon variant="subtle" aria-label="Sửa" onClick={() => actions.onEdit(r)}>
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
                  onClick={() => actions.onDelete(r)}
                >
                  <IconTrash size={18} />
                </ActionIcon>
              </Tooltip>
            )}
          </Group>
        ),
    },
  ];
}

export interface RoomsListSectionProps {
  trash: boolean;
  items: RoomRow[];
  loading: boolean;
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange: (page: number) => void;
  permissions: RoomRowPermissions;
  actions: RoomRowActions;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  onClearSelection: () => void;
  bulkPending: boolean;
  bulkFailures: string[] | null;
  onDismissBulkFailures: () => void;
  onBulkAction: () => void;
  isRestorePending: boolean;
}

/** Danh sách phòng trưng bày (bảng desktop + thẻ di động) kèm thanh chọn xóa mềm / khôi phục hàng loạt. */
export function RoomsListSection({
  trash,
  items,
  loading,
  page,
  pageSize,
  total,
  onPageChange,
  permissions,
  actions,
  selectedIds,
  onSelectedIdsChange,
  onClearSelection,
  bulkPending,
  bulkFailures,
  onDismissBulkFailures,
  onBulkAction,
  isRestorePending,
}: RoomsListSectionProps) {
  const { canUpdate, canDelete, canPrintQr } = permissions;
  const deleteBlock = (room: RoomRow) => roomDeleteBlock(room, trash);
  const toggleSelected = (id: string) =>
    onSelectedIdsChange(
      selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id],
    );

  const columns = buildRoomColumns({ trash, permissions, actions, isRestorePending });
  const emptyText = getRoomsEmptyText(trash);
  const totalPages = getRoomsTotalPages(total, pageSize);

  return (
    <>
      {canDelete && (
        <>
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
        </>
      )}

      {/* Giao diện Desktop (Table) */}
      <Box visibleFrom="sm">
        <DataTable
          columns={columns}
          data={items}
          rowKey={(r) => r.id}
          selection={
            canDelete
              ? {
                  selectedIds,
                  onChange: onSelectedIdsChange,
                  disabledReason: deleteBlock,
                  rowLabel: (r) => r.name,
                }
              : undefined
          }
          loading={loading}
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={onPageChange}
          emptyText={emptyText}
          minWidth={720}
        />
      </Box>

      {/* Giao diện Mobile (Card List) */}
      <Stack hiddenFrom="sm" gap="sm">
        {loading ? (
          <Center py="xl">
            <Loader size="sm" />
          </Center>
        ) : items.length === 0 ? (
          <EmptyState text={emptyText} />
        ) : (
          items.map((room) => (
            <Card key={room.id} withBorder radius="md" p="sm" shadow="xs">
              <Group justify="space-between" align="flex-start" wrap="nowrap" mb="xs">
                {canDelete && (
                  <Checkbox
                    mt={2}
                    aria-label={`Chọn ${room.name}`}
                    checked={selectedIds.includes(room.id)}
                    disabled={!!deleteBlock(room)}
                    onChange={() => toggleSelected(room.id)}
                  />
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
                  <Badge variant="light" color={room.exhibitsCount > 0 ? 'blue' : 'gray'} size="xs">
                    {room.exhibitsCount} hiện vật
                  </Badge>
                  <Text size="xs" c="dimmed">
                    {trash
                      ? `Xóa lúc ${formatDeletedAt(room.deletedAt)}`
                      : new Date(room.createdAt).toLocaleDateString('vi-VN')}
                  </Text>
                </Group>

                {trash ? (
                  <RestoreRowButton
                    label={`Khôi phục phòng ${room.name}`}
                    disabled={isRestorePending}
                    onClick={() => actions.onRestoreSingle(room.id)}
                  />
                ) : (
                  <Group gap={6} wrap="nowrap">
                    {canPrintQr && (
                      <ActionIcon
                        variant="subtle"
                        color="dark"
                        component={Link}
                        to={`/admin/rooms/${room.id}/qr`}
                        aria-label={`In mã QR phòng ${room.name}`}
                      >
                        <IconPrinter size={18} />
                      </ActionIcon>
                    )}
                    {canUpdate && (
                      <ActionIcon variant="subtle" aria-label="Sửa" onClick={() => actions.onEdit(room)}>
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
                          onClick={() => actions.onDelete(room)}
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

        {totalPages > 1 && page && (
          <Group justify="space-between" mt="md" wrap="wrap">
            <Text size="xs" c="dimmed">
              Tổng {total} bản ghi
            </Text>
            <Pagination value={page} total={totalPages} onChange={onPageChange} size="sm" />
          </Group>
        )}
      </Stack>
    </>
  );
}
