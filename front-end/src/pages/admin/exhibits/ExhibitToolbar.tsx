import type { RefObject } from 'react';
import {
  Button,
  Card,
  Center,
  Grid,
  Group,
  Menu,
  SegmentedControl,
  Select,
  TextInput,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconDownload,
  IconFileImport,
  IconLayoutGrid,
  IconListNumbers,
  IconPlus,
  IconSearch,
  IconTable,
} from '@tabler/icons-react';
import { ExhibitImportModal } from '@/components/cms/ExhibitImportModal';
import { ExhibitQrModal, type ExhibitQrTarget } from '@/components/cms/ExhibitQrModal';
import { TourOrderModal } from '@/components/cms/TourOrderModal';
import { TrashToggle } from '@/shared/components/data';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { STATUS_FILTER_OPTIONS, type ExhibitViewMode } from './exhibitHelpers';

export interface SelectOption {
  value: string;
  label: string;
}

export interface ExhibitToolbarVisibility {
  showTourOrder: boolean;
  showExport: boolean;
  showImport: boolean;
  showCreate: boolean;
  showTrashToggle: boolean;
}

/** Quy tắc hiển thị nút hành động trên thanh công cụ hiện vật theo quyền và chế độ thùng rác. */
export function getExhibitToolbarVisibility({
  canCreate,
  canUpdate,
  canDelete,
  trash,
}: {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  trash: boolean;
}): ExhibitToolbarVisibility {
  return {
    showTourOrder: canUpdate,
    showExport: !trash,
    showImport: canCreate && !trash,
    showCreate: canCreate && !trash,
    showTrashToggle: canDelete,
  };
}

export function buildExhibitRoomSelectOptions(
  rooms: ReadonlyArray<{ id: string; name: string; slug: string }> = [],
): { filterOptions: SelectOption[]; formOptions: SelectOption[] } {
  const formOptions = rooms.map((r) => ({ value: r.id, label: `${r.name} (${r.slug})` }));
  return {
    formOptions,
    filterOptions: [{ value: 'all', label: 'Tất cả phòng trưng bày' }, ...formOptions],
  };
}

export interface ExhibitFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  roomFilter: string;
  onRoomFilterChange: (value: string) => void;
  roomOptions: SelectOption[];
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  canDelete: boolean;
  trash: boolean;
  onTrashChange: (value: boolean) => void;
  view: ExhibitViewMode;
  onViewChange: (value: ExhibitViewMode) => void;
}

/** Khối lọc tìm kiếm/phòng/trạng thái cùng thanh chuyển thùng rác và kiểu hiển thị bảng/thẻ. */
export function ExhibitFilterBar({
  search,
  onSearchChange,
  roomFilter,
  onRoomFilterChange,
  roomOptions,
  statusFilter,
  onStatusFilterChange,
  canDelete,
  trash,
  onTrashChange,
  view,
  onViewChange,
}: ExhibitFilterBarProps) {
  return (
    <>
      <Card withBorder p="md" mb="md" radius="sm">
        <Grid gutter="md" align="flex-end">
          <Grid.Col span={{ base: 12, sm: 5 }}>
            <TextInput
              leftSection={<IconSearch size={16} />}
              placeholder="Tìm kiếm hiện vật theo tên tiếng Việt / Anh..."
              value={search}
              onChange={(e) => onSearchChange(e.currentTarget.value)}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 4 }}>
            <Select
              data={roomOptions}
              value={roomFilter}
              onChange={(val) => onRoomFilterChange(val || 'all')}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 3 }}>
            <Select
              data={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(val) => onStatusFilterChange(val || 'all')}
            />
          </Grid.Col>
        </Grid>
      </Card>

      <Group justify={canDelete ? 'space-between' : 'flex-end'} mb="sm">
        {canDelete && <TrashToggle trash={trash} onChange={onTrashChange} />}
        <SegmentedControl
          size="xs"
          value={view}
          onChange={(v) => onViewChange(v as ExhibitViewMode)}
          data={[
            { value: 'table', label: <Center style={{ gap: 6 }}><IconTable size={14} /> Bảng</Center> },
            { value: 'card', label: <Center style={{ gap: 6 }}><IconLayoutGrid size={14} /> Thẻ</Center> },
          ]}
        />
      </Group>
    </>
  );
}

export interface ExhibitToolbarProps extends ExhibitFilterBarProps {
  titleRef: RefObject<HTMLHeadingElement>;
  canCreate: boolean;
  canUpdate: boolean;
  exporting: boolean;
  onExport: (format: 'csv' | 'json') => void;
  onCreate: () => void;
  qrTarget: ExhibitQrTarget | null;
  onCloseQr: () => void;
  formRoomOptions: SelectOption[];
  initialTourRoomId?: string;
}

/** Thanh tiêu đề, nhập/xuất CSV/JSON, thứ tự tour, modal QR và bộ lọc của trang Hiện vật. */
export function ExhibitToolbar({
  titleRef,
  canCreate,
  canUpdate,
  canDelete,
  trash,
  exporting,
  onExport,
  onCreate,
  qrTarget,
  onCloseQr,
  formRoomOptions,
  initialTourRoomId,
  ...filterProps
}: ExhibitToolbarProps) {
  const [tourOrderOpened, tourOrder] = useDisclosure(false);
  const [importOpened, importModal] = useDisclosure(false);
  const visibility = getExhibitToolbarVisibility({ canCreate, canUpdate, canDelete, trash });

  return (
    <>
      <PageHeader
        titleRef={titleRef}
        title="Hiện vật"
        description="Quản lý hiện vật 3D, tọa độ không gian, phiên bản nội dung song ngữ và điểm tương tác"
        actions={
          <Group gap="xs">
            {visibility.showTourOrder && (
              <Button variant="default" leftSection={<IconListNumbers size={16} />} onClick={tourOrder.open}>
                Thứ tự tour
              </Button>
            )}
            {visibility.showExport && (
              <Menu position="bottom-end" withinPortal>
                <Menu.Target>
                  <Button variant="default" leftSection={<IconDownload size={16} />} loading={exporting}>
                    Xuất
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Label>Theo bộ lọc đang xem</Menu.Label>
                  <Menu.Item onClick={() => onExport('csv')}>CSV (mở bằng Excel)</Menu.Item>
                  <Menu.Item onClick={() => onExport('json')}>JSON</Menu.Item>
                </Menu.Dropdown>
              </Menu>
            )}
            {visibility.showImport && (
              <Button variant="default" leftSection={<IconFileImport size={16} />} onClick={importModal.open}>
                Nhập
              </Button>
            )}
            {visibility.showCreate && (
              <Button leftSection={<IconPlus size={16} />} onClick={onCreate}>
                Thêm hiện vật
              </Button>
            )}
          </Group>
        }
      />

      <ExhibitQrModal target={qrTarget} onClose={onCloseQr} />

      <ExhibitImportModal opened={importOpened} onClose={importModal.close} />

      <TourOrderModal
        opened={tourOrderOpened}
        onClose={tourOrder.close}
        rooms={formRoomOptions}
        initialRoomId={initialTourRoomId}
      />

      <ExhibitFilterBar {...filterProps} canDelete={canDelete} trash={trash} />
    </>
  );
}
