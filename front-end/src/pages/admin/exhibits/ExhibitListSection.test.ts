import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import type { ExhibitRow } from '@/services/exhibits.service';
import {
  buildExhibitColumns,
  ExhibitListSection,
  getExhibitEditTooltip,
  getExhibitListEmptyText,
  type ExhibitRowActions,
  type ExhibitRowPermissions,
} from './ExhibitListSection';

const noop = () => {};

const baseActions: ExhibitRowActions = {
  onViewDetail: noop,
  onEdit: noop,
  onSubmitReview: noop,
  onDelete: noop,
  onHide: noop,
  onUnhide: noop,
  onOpenQr: noop,
  onRestoreSingle: noop,
};

const fullPerms: ExhibitRowPermissions = {
  canUpdate: true,
  canDelete: true,
  canSubmit: true,
  canHide: true,
};

function makeRow(overrides: Partial<ExhibitRow> = {}): ExhibitRow {
  return {
    id: 'ex-1',
    roomId: 'room-1',
    status: 'draft',
    visibility: 'hidden',
    version: 3,
    displayOrder: 2,
    publishedRevisionId: null,
    currentRevisionNo: 2,
    revisionState: 'draft',
    content: {
      name: { vi: 'Trống đồng Đông Sơn', en: 'Dong Son Drum' },
      description: { vi: 'Mô tả' },
      position: { x: 0, y: 0, z: 0 },
      placeholderShape: 'sphere',
      placeholderColor: '#8b7355',
    },
    hotspotsCount: 4,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

describe('ExhibitListSection', () => {
  it('adds the deletedAt column only in trash mode', () => {
    const activeCols = buildExhibitColumns({
      trash: false,
      roomLabel: () => 'Phòng 1',
      permissions: fullPerms,
      actions: baseActions,
      isActionBusy: false,
      isRestorePending: false,
    });
    expect(activeCols.map((c) => c.key)).toEqual([
      'name',
      'roomId',
      'status',
      'revisionState',
      'version',
      'hotspotsCount',
      'displayOrder',
      'actions',
    ]);

    const trashCols = buildExhibitColumns({
      trash: true,
      roomLabel: () => 'Phòng đã xóa',
      permissions: fullPerms,
      actions: baseActions,
      isActionBusy: false,
      isRestorePending: false,
    });
    expect(trashCols.map((c) => c.key)).toEqual([
      'name',
      'roomId',
      'status',
      'revisionState',
      'version',
      'hotspotsCount',
      'displayOrder',
      'deletedAt',
      'actions',
    ]);
  });

  it('produces exact edit tooltips for BR-26 in_review, BR-21 published, and draft states', () => {
    expect(getExhibitEditTooltip({ status: 'draft', revisionState: 'in_review' })).toContain('BR-26');
    expect(getExhibitEditTooltip({ status: 'draft', revisionState: 'in_review' }, true)).toBe(
      'Đang chờ kiểm duyệt (BR-26)',
    );
    expect(getExhibitEditTooltip({ status: 'published', revisionState: 'approved' })).toContain('BR-21');
    expect(getExhibitEditTooltip({ status: 'draft', revisionState: 'draft' })).toBe('Chỉnh sửa bản nháp hiện vật');
    expect(getExhibitEditTooltip({ status: 'published', revisionState: 'approved' }, true)).toBe('Chỉnh sửa');
  });

  it('renders table view and card view with exhibit metadata, empty messages, and trash restore', () => {
    const row = makeRow();
    const commonProps = {
      items: [row],
      total: 1,
      page: 1,
      loading: false,
      onPageChange: noop,
      roomLabel: () => 'Phòng Đông Sơn',
      permissions: fullPerms,
      actions: baseActions,
      isActionBusy: false,
      selectedIds: [],
      onSelectedIdsChange: noop,
      onClearSelection: noop,
      bulkPending: false,
      bulkFailures: null,
      onDismissBulkFailures: noop,
      onBulkAction: noop,
      isRestorePending: false,
    };

    const tableHtml = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(ExhibitListSection, { ...commonProps, view: 'table', trash: false }),
      ),
    );
    expect(tableHtml).toContain('Trống đồng Đông Sơn');
    expect(tableHtml).toContain('Dong Son Drum');
    expect(tableHtml).toContain('Phòng Đông Sơn');
    expect(tableHtml).toContain('Bản #2');
    expect(tableHtml).toContain('v3');
    expect(tableHtml).toContain('4 điểm');

    const cardTrashHtml = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(ExhibitListSection, {
          ...commonProps,
          items: [makeRow({ deletedAt: '2026-02-01T10:00:00Z' })],
          view: 'card',
          trash: true,
        }),
      ),
    );
    expect(cardTrashHtml).toContain('Trống đồng Đông Sơn');
    expect(cardTrashHtml).toContain('Khôi phục hiện vật Trống đồng Đông Sơn');

    const emptyCardHtml = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(ExhibitListSection, { ...commonProps, items: [], total: 0, view: 'card', trash: false }),
      ),
    );
    expect(emptyCardHtml).toContain(getExhibitListEmptyText(false));
  });
});
