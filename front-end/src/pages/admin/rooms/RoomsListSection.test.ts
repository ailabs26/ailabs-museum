import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { RoomRow } from '@/services/rooms.service';
import {
  buildRoomColumns,
  getRoomsEmptyText,
  getRoomsTotalPages,
  RoomsListSection,
} from './RoomsListSection';

const noop = () => {};

function makeRoom(overrides: Partial<RoomRow> = {}): RoomRow {
  return {
    id: 'room-1',
    slug: 'dong-son',
    name: 'Phòng Đông Sơn',
    description: 'Bộ sưu tập đồ đồng',
    status: 'active',
    exhibitsCount: 5,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

describe('RoomsListSection', () => {
  it('adds deletedAt column only in trash mode and calculates pagination pages', () => {
    const perms = { canUpdate: true, canDelete: true, canPrintQr: true };
    const actions = { onEdit: noop, onDelete: noop, onRestoreSingle: noop };

    expect(
      buildRoomColumns({ trash: false, permissions: perms, actions, isRestorePending: false }).map((c) => c.key),
    ).toEqual(['name', 'slug', 'exhibitsCount', 'status', 'createdAt', 'actions']);

    expect(
      buildRoomColumns({ trash: true, permissions: perms, actions, isRestorePending: false }).map((c) => c.key),
    ).toEqual(['name', 'slug', 'exhibitsCount', 'status', 'createdAt', 'deletedAt', 'actions']);

    expect(getRoomsTotalPages(undefined, 20)).toBe(0);
    expect(getRoomsTotalPages(0, 20)).toBe(0);
    expect(getRoomsTotalPages(21, 20)).toBe(2);
    expect(getRoomsEmptyText(false)).toBe('Chưa có phòng trưng bày nào');
    expect(getRoomsEmptyText(true)).toBe('Không có phòng đã xóa');
  });

  it('renders active room rows, QR print links, and trash restore actions', () => {
    const commonProps = {
      loading: false,
      page: 1,
      pageSize: 20,
      total: 1,
      onPageChange: noop,
      permissions: { canUpdate: true, canDelete: true, canPrintQr: true },
      actions: { onEdit: noop, onDelete: noop, onRestoreSingle: noop },
      selectedIds: [],
      onSelectedIdsChange: noop,
      onClearSelection: noop,
      bulkPending: false,
      bulkFailures: null,
      onDismissBulkFailures: noop,
      onBulkAction: noop,
      isRestorePending: false,
    };

    const activeHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          MantineProvider,
          null,
          createElement(RoomsListSection, { ...commonProps, trash: false, items: [makeRoom()] }),
        ),
      ),
    );
    expect(activeHtml).toContain('Phòng Đông Sơn');
    expect(activeHtml).toContain('dong-son');
    expect(activeHtml).toContain('5 hiện vật');
    expect(activeHtml).toContain('/admin/rooms/room-1/qr');

    const trashHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          MantineProvider,
          null,
          createElement(RoomsListSection, {
            ...commonProps,
            trash: true,
            items: [makeRoom({ deletedAt: '2026-02-01T00:00:00Z' })],
          }),
        ),
      ),
    );
    expect(trashHtml).toContain('Khôi phục phòng Phòng Đông Sơn');
  });
});
