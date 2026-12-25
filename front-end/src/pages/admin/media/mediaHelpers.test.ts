import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import {
  buildMediaListParams,
  buildMediaUpdateInput,
  MEDIA_METADATA_VALIDATORS,
  MEDIA_PAGE_SIZE,
  orNull,
  resolveMediaThumbnailUrl,
  toMediaMetadataValues,
} from './mediaHelpers';
import { MediaUploadCard } from './MediaUploadCard';

describe('mediaHelpers & MediaUploadCard', () => {
  it('trims strings and converts empty/whitespace metadata fields to null', () => {
    expect(orNull('   ')).toBeNull();
    expect(orNull('  CC BY 4.0  ')).toBe('CC BY 4.0');
    expect(
      buildMediaUpdateInput({
        altText: '  Ảnh trống đồng  ',
        source: '   ',
        author: 'AURA',
        license: '',
      }),
    ).toEqual({
      altText: 'Ảnh trống đồng',
      source: null,
      author: 'AURA',
      license: null,
    });
  });

  it('hydrates metadata form values and validates maximum field lengths', () => {
    expect(
      toMediaMetadataValues({ altText: null, source: 'Bảo tàng', author: null, license: 'CC0' }),
    ).toEqual({ altText: '', source: 'Bảo tàng', author: '', license: 'CC0' });

    expect(MEDIA_METADATA_VALIDATORS.altText('a'.repeat(240))).toBeNull();
    expect(MEDIA_METADATA_VALIDATORS.altText('a'.repeat(241))).toBe('Tối đa 240 ký tự');
    expect(MEDIA_METADATA_VALIDATORS.source('a'.repeat(501))).toBe('Tối đa 500 ký tự');
    expect(MEDIA_METADATA_VALIDATORS.author('a'.repeat(201))).toBe('Tối đa 200 ký tự');
    expect(MEDIA_METADATA_VALIDATORS.license('a'.repeat(1001))).toBe('Tối đa 1000 ký tự');
  });

  it('resolves thumbnail URL using smallest variant only for non-trashed images', () => {
    expect(
      resolveMediaThumbnailUrl({
        kind: 'image',
        url: 'https://cdn.example/img.webp?sig=abc',
        variantWidths: [320, 640],
      }),
    ).toBe('https://cdn.example/img.webp?sig=abc&w=320');

    expect(
      resolveMediaThumbnailUrl({
        kind: 'image',
        url: 'https://cdn.example/img.webp',
        variantWidths: [],
      }),
    ).toBe('https://cdn.example/img.webp');

    expect(
      resolveMediaThumbnailUrl(
        { kind: 'image', url: 'https://cdn.example/img.webp', variantWidths: [320] },
        true,
      ),
    ).toBeNull();

    expect(
      resolveMediaThumbnailUrl({ kind: 'model', url: 'https://cdn.example/model.glb' }),
    ).toBeNull();
  });

  it('builds media list params with trimmed query and optional filters', () => {
    expect(
      buildMediaListParams({
        page: 2,
        search: '  glb  ',
        kindFilter: 'model',
        stateFilter: 'ready',
        trash: true,
      }),
    ).toEqual({
      page: 2,
      pageSize: MEDIA_PAGE_SIZE,
      q: 'glb',
      kind: 'model',
      state: 'ready',
      deleted: true,
    });
  });

  it('renders upload card limits, progress bar, and error alert', () => {
    const html = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(MediaUploadCard, {
          uploadKind: 'model',
          onUploadKindChange: () => {},
          onFile: () => {},
          resetUploadRef: createRef<() => void>(),
          isUploading: true,
          uploadProgress: 0.45,
          uploadError: 'File vượt giới hạn',
          onDismissError: () => {},
        }),
      ),
    );
    expect(html).toContain('Tải lên media mới');
    expect(html).toContain('Model 3D (GLB)');
    expect(html).toContain('Tiến độ tải lên');
    expect(html).toContain('File vượt giới hạn');
  });
});
