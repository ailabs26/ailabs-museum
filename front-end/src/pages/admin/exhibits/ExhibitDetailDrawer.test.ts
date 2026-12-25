import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import type { ExhibitDetail } from '@/services/exhibits.service';
import { hasPreviewMedia } from './ExhibitDetailDrawer';
import { buildHotspotDisplayList, ExhibitHotspotsList } from './ExhibitHotspotsSection';

function makeDetail(overrides: Partial<ExhibitDetail> = {}): ExhibitDetail {
  return {
    id: 'ex-1',
    roomId: 'room-1',
    status: 'draft',
    visibility: 'hidden',
    version: 1,
    displayOrder: 1,
    publishedRevisionId: null,
    currentRevisionNo: 1,
    revisionState: 'draft',
    content: {
      name: { vi: 'Hiện vật A' },
      description: { vi: 'Mô tả' },
      position: { x: 0, y: 0, z: 0 },
    },
    hotspotsCount: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    media: null,
    room: null,
    hotspots: [],
    revisions: [],
    ...overrides,
  };
}

describe('ExhibitHotspotsSection & ExhibitDetailDrawer helpers', () => {
  it('orders hotspots by displayOrder and falls back from Vietnamese to English text', () => {
    const items = buildHotspotDisplayList([
      {
        id: 'hs-2',
        label: { vi: '', en: 'Handle Detail' },
        body: JSON.stringify({ vi: 'Chi tiết tay cầm', en: 'Handle body' }),
        position: { x: 0.5, y: 1.2, z: -0.3 },
        displayOrder: 2,
      },
      {
        id: 'hs-1',
        label: { vi: 'Mặt trống', en: 'Drum Face' },
        body: { en: 'Star motif in center' },
        position: { x: 0, y: 1, z: 0 },
        displayOrder: 1,
      },
    ]);

    expect(items).toEqual([
      {
        id: 'hs-1',
        orderNumber: 1,
        title: 'Mặt trống',
        body: 'Star motif in center',
        coords: 'x:0, y:1, z:0',
      },
      {
        id: 'hs-2',
        orderNumber: 2,
        title: 'Handle Detail',
        body: 'Chi tiết tay cầm',
        coords: 'x:0.5, y:1.2, z:-0.3',
      },
    ]);
  });

  it('renders empty state and ordered hotspot cards in ExhibitHotspotsList', () => {
    const emptyHtml = renderToStaticMarkup(
      createElement(MantineProvider, null, createElement(ExhibitHotspotsList, { hotspots: [] })),
    );
    expect(emptyHtml).toContain('Hiện vật chưa có điểm tương tác (hotspot) nào.');

    const listHtml = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(ExhibitHotspotsList, {
          hotspots: [
            { id: 'h2', label: { vi: 'Sau' }, body: { vi: 'Nội dung sau' }, position: { x: 2, y: 0, z: 0 }, displayOrder: 2 },
            { id: 'h1', label: { vi: 'Trước' }, body: { vi: 'Nội dung trước' }, position: { x: 1, y: 0, z: 0 }, displayOrder: 1 },
          ],
        }),
      ),
    );
    expect(listHtml).toContain('#1: Trước');
    expect(listHtml).toContain('#2: Sau');
    expect(listHtml.indexOf('#1: Trước')).toBeLessThan(listHtml.indexOf('#2: Sau'));
    expect(listHtml).toContain('x:1, y:0, z:0');
  });

  it('detects whether any of the six media preview slots is populated', () => {
    expect(hasPreviewMedia(null)).toBe(false);
    expect(hasPreviewMedia(makeDetail({ media: null }))).toBe(false);
    expect(
      hasPreviewMedia(
        makeDetail({
          media: {
            model: null,
            image: null,
            audioVi: null,
            audioEn: null,
            subtitleVi: null,
            subtitleEn: null,
          },
        }),
      ),
    ).toBe(false);
    expect(
      hasPreviewMedia(
        makeDetail({
          media: {
            model: null,
            image: null,
            audioVi: null,
            audioEn: null,
            subtitleVi: null,
            subtitleEn: {
              id: 'sub-en',
              kind: 'subtitle',
              mimeType: 'text/vtt',
              sizeBytes: 128,
              processingState: 'ready',
              isDeleted: false,
              url: 'https://cdn.example/en.vtt',
              originalName: 'en.vtt',
              altText: null,
              source: 'S',
              author: 'A',
              license: 'L',
            },
          },
        }),
      ),
    ).toBe(true);
  });
});
