import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import type { MediaItem } from '@/services/media.service';
import {
  buildMediaColumns,
  getMediaEmptyText,
  MediaListSection,
} from './MediaListSection';

const noop = () => {};

function makeMedia(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: 'm-1',
    kind: 'image',
    mimeType: 'image/webp',
    sizeBytes: 256_000,
    checksumSha256: 'abcdef1234567890',
    processingState: 'ready',
    url: 'https://cdn.example/drum.webp',
    originalName: 'drum.webp',
    altText: 'Trống đồng',
    source: 'Bảo tàng',
    author: 'AURA',
    license: 'CC BY 4.0',
    createdById: 'u-1',
    createdAt: '2026-01-10T08:00:00Z',
    variantWidths: [320, 640],
    ...overrides,
  };
}

describe('MediaListSection', () => {
  it('adds deletedAt column only in trash mode and returns exact empty texts', () => {
    const actions = { onPreview: noop, onEdit: noop, onDelete: noop, onRestoreSingle: noop };
    expect(buildMediaColumns({ trash: false, actions, isRestorePending: false }).map((c) => c.key)).toEqual([
      'preview',
      'name',
      'kind',
      'state',
      'rights',
      'createdAt',
      'actions',
    ]);
    expect(buildMediaColumns({ trash: true, actions, isRestorePending: false }).map((c) => c.key)).toEqual([
      'preview',
      'name',
      'kind',
      'state',
      'rights',
      'createdAt',
      'deletedAt',
      'actions',
    ]);
    expect(getMediaEmptyText(false)).toBe('Chưa có media nào phù hợp với bộ lọc.');
    expect(getMediaEmptyText(true)).toBe('Không có media đã xóa phù hợp với bộ lọc.');
  });

  it('renders rights badges, smallest variant thumbnail in active view, and suppresses image URL in trash view', () => {
    const commonProps = {
      search: '',
      onSearchChange: noop,
      kindFilter: null,
      onKindFilterChange: noop,
      stateFilter: null,
      onStateFilterChange: noop,
      onTrashChange: noop,
      total: 2,
      page: 1,
      loading: false,
      onPageChange: noop,
      actions: { onPreview: noop, onEdit: noop, onDelete: noop, onRestoreSingle: noop },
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
        MantineProvider,
        null,
        createElement(MediaListSection, {
          ...commonProps,
          trash: false,
          items: [
            makeMedia(),
            makeMedia({ id: 'm-2', originalName: 'missing-rights.glb', kind: 'model', license: null, url: null }),
          ],
        }),
      ),
    );
    expect(activeHtml).toContain('drum.webp');
    expect(activeHtml).toContain('https://cdn.example/drum.webp?w=320');
    expect(activeHtml).toContain('Đủ');
    expect(activeHtml).toContain('Thiếu');

    const trashHtml = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(MediaListSection, {
          ...commonProps,
          trash: true,
          items: [makeMedia({ deletedAt: '2026-02-01T10:00:00Z' })],
        }),
      ),
    );
    expect(trashHtml).toContain('Media đã xóa quá 30 ngày');
    expect(trashHtml).toContain('Khôi phục media drum.webp');
    expect(trashHtml).not.toContain('https://cdn.example/drum.webp');
  });
});
