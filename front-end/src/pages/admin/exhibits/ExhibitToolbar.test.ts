import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import {
  buildExhibitRoomSelectOptions,
  ExhibitFilterBar,
  getExhibitToolbarVisibility,
} from './ExhibitToolbar';

describe('ExhibitToolbar helpers and filter bar', () => {
  it('hides export, import, and create buttons in trash mode while preserving tour order permission', () => {
    expect(
      getExhibitToolbarVisibility({ canCreate: true, canUpdate: true, canDelete: true, trash: false }),
    ).toEqual({
      showTourOrder: true,
      showExport: true,
      showImport: true,
      showCreate: true,
      showTrashToggle: true,
    });

    expect(
      getExhibitToolbarVisibility({ canCreate: true, canUpdate: true, canDelete: true, trash: true }),
    ).toEqual({
      showTourOrder: true,
      showExport: false,
      showImport: false,
      showCreate: false,
      showTrashToggle: true,
    });

    expect(
      getExhibitToolbarVisibility({ canCreate: false, canUpdate: false, canDelete: false, trash: false }),
    ).toEqual({
      showTourOrder: false,
      showExport: true,
      showImport: false,
      showCreate: false,
      showTrashToggle: false,
    });
  });

  it('builds room select options for both filter dropdown and exhibit form', () => {
    const result = buildExhibitRoomSelectOptions([
      { id: 'r1', name: 'Phòng Đông Sơn', slug: 'dong-son' },
      { id: 'r2', name: 'Phòng Gốm', slug: 'gom' },
    ]);
    expect(result.formOptions).toEqual([
      { value: 'r1', label: 'Phòng Đông Sơn (dong-son)' },
      { value: 'r2', label: 'Phòng Gốm (gom)' },
    ]);
    expect(result.filterOptions).toEqual([
      { value: 'all', label: 'Tất cả phòng trưng bày' },
      { value: 'r1', label: 'Phòng Đông Sơn (dong-son)' },
      { value: 'r2', label: 'Phòng Gốm (gom)' },
    ]);
  });

  it('renders search input, table/card segmented control, and optional trash toggle', () => {
    const htmlWithTrash = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(ExhibitFilterBar, {
          search: 'trống',
          onSearchChange: () => {},
          roomFilter: 'all',
          onRoomFilterChange: () => {},
          roomOptions: [{ value: 'all', label: 'Tất cả phòng trưng bày' }],
          statusFilter: 'all',
          onStatusFilterChange: () => {},
          canDelete: true,
          trash: false,
          onTrashChange: () => {},
          view: 'table',
          onViewChange: () => {},
        }),
      ),
    );
    expect(htmlWithTrash).toContain('Tìm kiếm hiện vật theo tên tiếng Việt / Anh...');
    expect(htmlWithTrash).toContain('Bảng');
    expect(htmlWithTrash).toContain('Thẻ');
    expect(htmlWithTrash).toContain('Đã xóa');

    const htmlNoDelete = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(ExhibitFilterBar, {
          search: '',
          onSearchChange: () => {},
          roomFilter: 'all',
          onRoomFilterChange: () => {},
          roomOptions: [{ value: 'all', label: 'Tất cả phòng trưng bày' }],
          statusFilter: 'all',
          onStatusFilterChange: () => {},
          canDelete: false,
          trash: false,
          onTrashChange: () => {},
          view: 'card',
          onViewChange: () => {},
        }),
      ),
    );
    expect(htmlNoDelete).not.toContain('Đã xóa');
  });
});
