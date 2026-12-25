import {
  ActionIcon,
  Badge,
  Box,
  Card,
  Checkbox,
  Code,
  Group,
  Pagination,
  SimpleGrid,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import { IconEdit, IconEye, IconEyeOff, IconQrcode, IconSend, IconTrash } from '@tabler/icons-react';
import { formatDeletedAt } from '@/helpers/bulkDelete';
import type { ExhibitRow } from '@/services/exhibits.service';
import {
  BulkActionBar,
  BulkDeleteFailures,
  Column,
  DataTable,
  RestoreRowButton,
} from '@/shared/components/data';
import {
  deletionBlock,
  EXHIBITS_PAGE_SIZE,
  getDisplayText,
  getExhibitPublishBadge,
  REVISION_STATE_COLOR,
  REVISION_STATE_LABEL,
  type ExhibitViewMode,
} from './exhibitHelpers';

export interface ExhibitRowPermissions {
  canUpdate: boolean;
  canDelete: boolean;
  canSubmit: boolean;
  canHide: boolean;
}

export interface ExhibitRowActions {
  onViewDetail: (exhibit: ExhibitRow) => void;
  onEdit: (exhibit: ExhibitRow) => void;
  onSubmitReview: (exhibit: ExhibitRow) => void;
  onDelete: (exhibit: ExhibitRow) => void;
  onHide: (exhibit: ExhibitRow) => void;
  onUnhide: (exhibit: ExhibitRow) => void;
  onOpenQr: (exhibit: ExhibitRow) => void;
  onRestoreSingle: (id: string) => void;
}

export function getExhibitListEmptyText(trash: boolean): string {
  return trash
    ? 'Không có hiện vật đã xóa phù hợp với bộ lọc.'
    : 'Không tìm thấy hiện vật nào phù hợp với bộ lọc.';
}

export function getExhibitEditTooltip(
  exhibit: Pick<ExhibitRow, 'status' | 'revisionState'>,
  compact = false,
): string {
  if (exhibit.revisionState === 'in_review') {
    return compact
      ? 'Đang chờ kiểm duyệt (BR-26)'
      : 'Chặn sửa: Hiện vật đang trong hàng chờ kiểm duyệt (BR-26)';
  }
  if (compact) return 'Chỉnh sửa';
  return exhibit.status === 'published'
    ? 'Chỉnh sửa (sẽ tự động phân nhánh revision mới theo BR-21)'
    : 'Chỉnh sửa bản nháp hiện vật';
}

export function buildExhibitColumns({
  trash,
  roomLabel,
  permissions,
  actions,
  isActionBusy,
  isRestorePending,
}: {
  trash: boolean;
  roomLabel: (roomId: string) => string;
  permissions: ExhibitRowPermissions;
  actions: ExhibitRowActions;
  isActionBusy: boolean;
  isRestorePending: boolean;
}): Column<ExhibitRow>[] {
  const { canUpdate, canDelete, canSubmit, canHide } = permissions;
  return [
    {
      key: 'name',
      header: 'Hiện vật',
      render: (r) => {
        const nameVi = getDisplayText(r.content.name, 'vi');
        const nameEn = getDisplayText(r.content.name, 'en');
        return (
          <Group gap="sm" wrap="nowrap">
            <Box
              style={{
                width: 14,
                height: 14,
                borderRadius: r.content.placeholderShape === 'sphere' ? '50%' : 2,
                backgroundColor: r.content.placeholderColor || '#8b7355',
                flexShrink: 0,
              }}
            />
            <Stack gap={2}>
              <Text fw={600} size="sm">
                {nameVi || 'Chưa đặt tên'}
              </Text>
              {nameEn && (
                <Text size="xs" c="dimmed">
                  {nameEn}
                </Text>
              )}
            </Stack>
          </Group>
        );
      },
    },
    {
      key: 'roomId',
      header: 'Phòng trưng bày',
      render: (r) => (
        <Badge variant="light" color="blue" size="sm">
          {roomLabel(r.roomId)}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Xuất bản',
      render: (r) => {
        const badge = getExhibitPublishBadge(r);
        return (
          <Badge color={badge.color} variant={badge.variant} size="sm">
            {badge.label}
          </Badge>
        );
      },
    },
    {
      key: 'revisionState',
      header: 'Kiểm duyệt',
      render: (r) => (
        <Badge color={REVISION_STATE_COLOR[r.revisionState] ?? 'gray'} variant="light" size="sm">
          {REVISION_STATE_LABEL[r.revisionState] ?? r.revisionState}
        </Badge>
      ),
    },
    {
      key: 'version',
      header: 'Phiên bản',
      render: (r) => (
        <Group gap={4}>
          <Badge size="xs" variant="outline" color="dark">
            Bản #{r.currentRevisionNo}
          </Badge>
          <Code fz="xs">v{r.version}</Code>
        </Group>
      ),
    },
    {
      key: 'hotspotsCount',
      header: 'Hotspots',
      render: (r) => (
        <Badge variant="subtle" color="indigo" size="sm">
          {r.hotspotsCount} điểm
        </Badge>
      ),
    },
    {
      key: 'displayOrder',
      header: 'Thứ tự',
      render: (r) => (
        <Text size="xs" fw={500} c="dimmed">
          #{r.displayOrder}
        </Text>
      ),
    },
    ...(trash
      ? [
          {
            key: 'deletedAt',
            header: 'Ngày xóa',
            render: (r: ExhibitRow) => <Text size="xs" c="dimmed">{formatDeletedAt(r.deletedAt)}</Text>,
          },
        ]
      : []),
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        if (trash) {
          return (
            <Group gap={6} justify="flex-end" wrap="nowrap">
              <RestoreRowButton
                label={`Khôi phục hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                disabled={isRestorePending}
                onClick={() => actions.onRestoreSingle(r.id)}
              />
            </Group>
          );
        }
        const isInReview = r.revisionState === 'in_review';
        const deleteReason = deletionBlock(r);

        return (
          <Group gap={6} justify="flex-end" wrap="nowrap">
            <Tooltip label="Xem chi tiết & lịch sử phiên bản">
              <ActionIcon variant="subtle" color="blue" onClick={() => actions.onViewDetail(r)}>
                <IconEye size={18} />
              </ActionIcon>
            </Tooltip>

            {canUpdate && (
              <Tooltip label={getExhibitEditTooltip(r)}>
                <ActionIcon
                  variant="subtle"
                  disabled={isInReview}
                  color={isInReview ? 'gray' : 'aura'}
                  onClick={() => actions.onEdit(r)}
                >
                  <IconEdit size={18} />
                </ActionIcon>
              </Tooltip>
            )}

            {canSubmit && (r.revisionState === 'draft' || r.revisionState === 'rejected') && (
              <Tooltip label="Gửi bản nháp này đi kiểm duyệt">
                <ActionIcon
                  variant="subtle"
                  color="yellow"
                  aria-label={`Gửi kiểm duyệt hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                  onClick={() => actions.onSubmitReview(r)}
                >
                  <IconSend size={18} />
                </ActionIcon>
              </Tooltip>
            )}

            {canDelete && (
              <Tooltip label={deleteReason ?? 'Xóa bản nháp hiện vật'}>
                <ActionIcon
                  variant="subtle"
                  aria-label={`Xóa hiện vật ${getDisplayText(r.content.name)}`}
                  color={deleteReason ? 'gray' : 'red'}
                  disabled={!!deleteReason || isActionBusy}
                  onClick={() => actions.onDelete(r)}
                >
                  <IconTrash size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            {canHide && r.visibility === 'visible' && r.publishedRevisionId && (
              <Tooltip label="Ẩn khỏi bảo tàng, giữ lịch sử và media">
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  disabled={isActionBusy}
                  aria-label={`Ẩn hiện vật ${getDisplayText(r.content.name)}`}
                  onClick={() => actions.onHide(r)}
                >
                  <IconEyeOff size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            {canHide && r.visibility === 'hidden' && r.publishedRevisionId && (
              <Tooltip label="Bỏ ẩn bản đã xuất bản, giữ bản nháp và lịch sử">
                <ActionIcon
                  variant="subtle"
                  color="teal"
                  disabled={isActionBusy}
                  aria-label={`Bỏ ẩn hiện vật ${getDisplayText(r.content.name)}`}
                  onClick={() => actions.onUnhide(r)}
                >
                  <IconEye size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            <Tooltip label="Mã QR dán cạnh hiện vật">
              <ActionIcon
                variant="subtle"
                color="dark"
                aria-label={`Mã QR hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                onClick={() => actions.onOpenQr(r)}
              >
                <IconQrcode size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        );
      },
    },
  ];
}

export interface ExhibitListSectionProps {
  view: ExhibitViewMode;
  trash: boolean;
  items: ExhibitRow[];
  total: number;
  page: number;
  loading: boolean;
  onPageChange: (page: number) => void;
  roomLabel: (roomId: string) => string;
  permissions: ExhibitRowPermissions;
  actions: ExhibitRowActions;
  isActionBusy: boolean;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  onClearSelection: () => void;
  bulkPending: boolean;
  bulkFailures: string[] | null;
  onDismissBulkFailures: () => void;
  onBulkAction: () => void;
  isRestorePending: boolean;
}

/** Danh sách hiện vật dạng bảng/thẻ kèm thanh hành động hàng loạt (xóa mềm / khôi phục) và phân trang. */
export function ExhibitListSection({
  view,
  trash,
  items,
  total,
  page,
  loading,
  onPageChange,
  roomLabel,
  permissions,
  actions,
  isActionBusy,
  selectedIds,
  onSelectedIdsChange,
  onClearSelection,
  bulkPending,
  bulkFailures,
  onDismissBulkFailures,
  onBulkAction,
  isRestorePending,
}: ExhibitListSectionProps) {
  const { canUpdate, canDelete, canSubmit, canHide } = permissions;

  /** Thùng rác: mọi dòng chọn được để khôi phục (back-end chặn nếu phòng đã xóa). */
  const selectBlock = (r: ExhibitRow) => (trash ? null : deletionBlock(r));
  const toggleSelected = (id: string) =>
    onSelectedIdsChange(
      selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id],
    );

  const columns = buildExhibitColumns({
    trash,
    roomLabel,
    permissions,
    actions,
    isActionBusy,
    isRestorePending,
  });
  const emptyText = getExhibitListEmptyText(trash);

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

      {view === 'table' ? (
        <Card withBorder p={0} radius="sm">
          <DataTable
            columns={columns}
            data={items}
            rowKey={(r) => r.id}
            selection={
              canDelete
                ? {
                    selectedIds,
                    onChange: onSelectedIdsChange,
                    disabledReason: selectBlock,
                    rowLabel: (r) => getDisplayText(r.content.name) || 'Chưa đặt tên',
                  }
                : undefined
            }
            total={total}
            page={page}
            pageSize={EXHIBITS_PAGE_SIZE}
            onPageChange={onPageChange}
            loading={loading}
            emptyText={emptyText}
          />
        </Card>
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
            {items.map((r) => {
              const deleteReason = selectBlock(r);
              const isInReview = r.revisionState === 'in_review';
              const badge = getExhibitPublishBadge(r, true);
              return (
                <Card key={r.id} withBorder radius="md" p="md">
                  <Group justify="space-between" wrap="nowrap" mb={6}>
                    <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                      {canDelete && (
                        <Checkbox
                          aria-label={`Chọn ${getDisplayText(r.content.name) || 'hiện vật'}`}
                          checked={selectedIds.includes(r.id)}
                          disabled={!!deleteReason}
                          title={deleteReason ?? undefined}
                          onChange={() => toggleSelected(r.id)}
                        />
                      )}
                      <Box
                        style={{
                          width: 16,
                          height: 16,
                          flexShrink: 0,
                          borderRadius: r.content.placeholderShape === 'sphere' ? '50%' : 3,
                          backgroundColor: r.content.placeholderColor || '#8b7355',
                        }}
                      />
                      <Text fw={700} size="sm" lineClamp={1}>
                        {getDisplayText(r.content.name) || 'Chưa đặt tên'}
                      </Text>
                    </Group>
                    <Badge color={REVISION_STATE_COLOR[r.revisionState] ?? 'gray'} variant="light" size="sm">
                      {REVISION_STATE_LABEL[r.revisionState] ?? r.revisionState}
                    </Badge>
                  </Group>
                  <Group gap={6} mb="xs">
                    <Badge variant="light" color="blue" size="xs">
                      {roomLabel(r.roomId)}
                    </Badge>
                    <Badge color={badge.color} variant={badge.variant} size="xs">
                      {badge.label}
                    </Badge>
                    <Badge variant="subtle" color="indigo" size="xs">
                      {r.hotspotsCount} hotspot
                    </Badge>
                    <Badge size="xs" variant="outline" color="dark">
                      #{r.displayOrder}
                    </Badge>
                  </Group>
                  {trash ? (
                    <Group gap={4} justify="space-between">
                      <Text size="xs" c="dimmed">
                        Xóa lúc {formatDeletedAt(r.deletedAt)}
                      </Text>
                      <RestoreRowButton
                        label={`Khôi phục hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                        disabled={isRestorePending}
                        onClick={() => actions.onRestoreSingle(r.id)}
                      />
                    </Group>
                  ) : (
                    <Group gap={4} justify="flex-end">
                      <Tooltip label="Xem chi tiết">
                        <ActionIcon variant="subtle" color="blue" onClick={() => actions.onViewDetail(r)}>
                          <IconEye size={18} />
                        </ActionIcon>
                      </Tooltip>
                      {canUpdate && (
                        <Tooltip label={getExhibitEditTooltip(r, true)}>
                          <ActionIcon
                            variant="subtle"
                            disabled={isInReview}
                            color={isInReview ? 'gray' : 'aura'}
                            onClick={() => actions.onEdit(r)}
                          >
                            <IconEdit size={18} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      {canSubmit && (r.revisionState === 'draft' || r.revisionState === 'rejected') && (
                        <Tooltip label="Gửi kiểm duyệt">
                          <ActionIcon
                            variant="subtle"
                            color="yellow"
                            aria-label={`Gửi kiểm duyệt hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                            onClick={() => actions.onSubmitReview(r)}
                          >
                            <IconSend size={18} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      {canHide && r.visibility === 'visible' && r.publishedRevisionId && (
                        <Tooltip label="Ẩn khỏi bảo tàng">
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            disabled={isActionBusy}
                            onClick={() => actions.onHide(r)}
                          >
                            <IconEyeOff size={18} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      {canHide && r.visibility === 'hidden' && r.publishedRevisionId && (
                        <Tooltip label="Bỏ ẩn">
                          <ActionIcon
                            variant="subtle"
                            color="teal"
                            disabled={isActionBusy}
                            onClick={() => actions.onUnhide(r)}
                          >
                            <IconEye size={18} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      {canDelete && (
                        <Tooltip label={deleteReason ?? 'Xóa bản nháp'}>
                          <ActionIcon
                            variant="subtle"
                            color={deleteReason ? 'gray' : 'red'}
                            disabled={!!deleteReason || isActionBusy}
                            onClick={() => actions.onDelete(r)}
                          >
                            <IconTrash size={18} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      <Tooltip label="Mã QR">
                        <ActionIcon
                          variant="subtle"
                          color="dark"
                          aria-label={`Mã QR hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                          onClick={() => actions.onOpenQr(r)}
                        >
                          <IconQrcode size={18} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  )}
                </Card>
              );
            })}
          </SimpleGrid>
          {!loading && items.length === 0 && (
            <Text c="dimmed" ta="center" py="xl">
              {emptyText}
            </Text>
          )}
          {total > EXHIBITS_PAGE_SIZE && (
            <Group justify="center" mt="md">
              <Pagination
                value={page}
                total={Math.ceil(total / EXHIBITS_PAGE_SIZE)}
                onChange={onPageChange}
              />
            </Group>
          )}
        </>
      )}
    </>
  );
}
