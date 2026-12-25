import { describe, expect, it } from 'vitest';
import type { ExhibitDetail, ExhibitRow, RevisionMediaItem } from '@/services/exhibits.service';
import {
  buildExhibitPayload,
  buildExhibitQrTarget,
  buildExhibitsExportParams,
  buildExhibitsListParams,
  createInitialExhibitFormValues,
  deletionBlock,
  EXHIBITS_PAGE_SIZE,
  formatRoomLabel,
  getDisplayText,
  getExhibitPublishBadge,
  getLocalizedText,
  getPreviewSlotMeta,
  PREVIEW_SLOTS,
  sortExhibitHotspots,
  toBilingual,
  toExhibitFormValues,
  validateExhibitFormValues,
} from './exhibitHelpers';

function makeExhibitRow(overrides: Partial<ExhibitRow> = {}): ExhibitRow {
  return {
    id: 'exhibit-12345678',
    roomId: 'room-12345678',
    status: 'draft',
    visibility: 'hidden',
    version: 1,
    displayOrder: 2,
    publishedRevisionId: null,
    currentRevisionNo: 1,
    revisionState: 'draft',
    content: {
      name: { vi: 'Trống đồng', en: 'Bronze Drum' },
      description: { vi: 'Mô tả VI', en: 'Desc EN' },
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: 0.1, y: 0.2, z: 0.3 },
      scale: { x: 1.5, y: 1.5, z: 1.5 },
      placeholderShape: 'cylinder',
      placeholderColor: '#123456',
    },
    hotspotsCount: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

function makeMedia(overrides: Partial<RevisionMediaItem> = {}): RevisionMediaItem {
  return {
    id: 'media-1',
    kind: 'image',
    mimeType: 'image/webp',
    sizeBytes: 1024,
    processingState: 'ready',
    isDeleted: false,
    url: 'https://cdn.example/img.webp',
    originalName: 'drum.webp',
    altText: 'Ảnh mặc định',
    source: 'Bảo tàng',
    author: 'AURA',
    license: 'CC BY 4.0',
    ...overrides,
  };
}

function makeExhibitDetail(overrides: Partial<ExhibitDetail> = {}): ExhibitDetail {
  return {
    ...makeExhibitRow(),
    media: null,
    room: { id: 'room-12345678', name: 'Phòng Đông Sơn', slug: 'dong-son' },
    hotspots: [],
    revisions: [],
    ...overrides,
  };
}

describe('exhibitHelpers', () => {
  describe('deletionBlock', () => {
    it('allows deleting a pure draft exhibit with no approved or in-review revisions', () => {
      expect(deletionBlock(makeExhibitRow())).toBeNull();
      expect(
        deletionBlock(makeExhibitRow({ revisionState: 'rejected' }), [
          {
            id: 'rev-1',
            revisionNo: 1,
            state: 'rejected',
            createdById: 'u1',
            createdBy: null,
            reviewedById: null,
            reviewedBy: null,
            reason: 'Thiếu ảnh',
            createdAt: '2026-01-01T00:00:00Z',
            reviewedAt: null,
          },
        ]),
      ).toBeNull();
    });

    it('blocks deletion when published, visible, or has approved history (BR-21)', () => {
      const expected =
        'Hiện vật có lịch sử xuất bản hoặc phê duyệt nên không thể xóa. Có thể ẩn hiện vật đang công khai khỏi bảo tàng.';
      expect(deletionBlock(makeExhibitRow({ publishedRevisionId: 'rev-pub' }))).toBe(expected);
      expect(deletionBlock(makeExhibitRow({ visibility: 'visible' }))).toBe(expected);
      expect(deletionBlock(makeExhibitRow({ revisionState: 'approved' }))).toBe(expected);
      expect(
        deletionBlock(makeExhibitRow(), [
          {
            id: 'rev-2',
            revisionNo: 1,
            state: 'approved',
            createdById: 'u1',
            createdBy: null,
            reviewedById: 'u2',
            reviewedBy: null,
            reason: null,
            createdAt: '2026-01-01T00:00:00Z',
            reviewedAt: '2026-01-02T00:00:00Z',
          },
        ]),
      ).toBe(expected);
    });

    it('blocks deletion when exhibit or any revision is in_review (BR-26)', () => {
      const expected = 'Hiện vật có phiên bản đang chờ kiểm duyệt, không thể xóa.';
      expect(deletionBlock(makeExhibitRow({ revisionState: 'in_review' }))).toBe(expected);
      expect(
        deletionBlock(makeExhibitRow(), [
          {
            id: 'rev-3',
            revisionNo: 2,
            state: 'in_review',
            createdById: 'u1',
            createdBy: null,
            reviewedById: null,
            reviewedBy: null,
            reason: null,
            createdAt: '2026-01-01T00:00:00Z',
            reviewedAt: null,
          },
        ]),
      ).toBe(expected);
    });
  });

  describe('text helpers & toBilingual', () => {
    it('resolves display text with language fallback and string support', () => {
      expect(getDisplayText(null)).toBe('');
      expect(getDisplayText('Tên thuần')).toBe('Tên thuần');
      expect(getDisplayText({ vi: 'Trống', en: 'Drum' }, 'vi')).toBe('Trống');
      expect(getDisplayText({ vi: 'Trống', en: 'Drum' }, 'en')).toBe('Drum');
      expect(getDisplayText({ vi: 'Trống' }, 'en')).toBe('Trống');
      expect(getDisplayText({ en: 'Drum' }, 'vi')).toBe('Drum');
    });

    it('extracts exact localized text without cross-language fallback', () => {
      expect(getLocalizedText('Tên thuần', 'vi')).toBe('Tên thuần');
      expect(getLocalizedText('Tên thuần', 'en')).toBe('');
      expect(getLocalizedText({ vi: 'Trống' }, 'en')).toBe('');
      expect(getLocalizedText({ en: 'Drum' }, 'en')).toBe('Drum');
      expect(getLocalizedText(undefined, 'vi')).toBe('');
    });

    it('returns null from toBilingual when all languages are empty/whitespace', () => {
      expect(toBilingual('   ', '', {})).toBeNull();
      expect(toBilingual('  Xin chào  ', '  ', { fr: 'Bonjour' })).toEqual({
        vi: 'Xin chào',
        en: undefined,
        fr: 'Bonjour',
      });
    });
  });

  describe('form hydration, validation, and payload building', () => {
    it('hydrates edit form values with legacy audioId fallback and sorted hotspots', () => {
      const detail = makeExhibitDetail({
        content: {
          name: { vi: 'Bình gốm', en: 'Ceramic Vase', fr: 'Vase' },
          description: { vi: 'Mô tả' },
          position: { x: 1, y: 0, z: -2 },
          audioId: 'legacy-audio-vi',
          imageId: 'img-1',
          altText: { vi: 'Alt VI', en: 'Alt EN' },
          transcript: { vi: 'Lời đọc' },
        },
        hotspots: [
          { id: 'h2', label: { vi: 'Điểm 2', en: 'Point 2' }, body: { vi: 'B2', en: 'B2E' }, position: { x: 2, y: 0, z: 0 }, displayOrder: 2 },
          { id: 'h1', label: { vi: 'Điểm 1', en: 'Point 1' }, body: { vi: 'B1', en: 'B1E' }, position: { x: 1, y: 0, z: 0 }, displayOrder: 1 },
        ],
      });

      const values = toExhibitFormValues(detail);
      expect(values.audioViId).toBe('legacy-audio-vi');
      expect(values.imageId).toBe('img-1');
      expect(values.rotationX).toBe(0);
      expect(values.scaleX).toBe(1);
      expect(values.placeholderShape).toBe('box');
      expect(values.placeholderColor).toBe('#8b7355');
      expect(values.translations.fr.name).toBe('Vase');
      expect(values.hotspots.map((h) => h.labelVi)).toEqual(['Điểm 1', 'Điểm 2']);
    });

    it('validates required room, Vietnamese name, positive scales, and hotspots', () => {
      const empty = createInitialExhibitFormValues();
      const errors = validateExhibitFormValues({
        ...empty,
        scaleX: 0,
        scaleY: -1,
        scaleZ: 0,
      });
      expect(errors).toMatchObject({
        roomId: 'Vui lòng chọn phòng trưng bày',
        nameVi: 'Tên tiếng Việt không được để trống',
        scaleX: 'Scale X phải lớn hơn 0',
        scaleY: 'Scale Y phải lớn hơn 0',
        scaleZ: 'Scale Z phải lớn hơn 0',
      });

      const valid = { ...empty, roomId: 'room-1', nameVi: 'Trống đồng' };
      expect(validateExhibitFormValues(valid)).toEqual({});
    });

    it('builds trimmed payload including null media slots and optional translations', () => {
      const values = createInitialExhibitFormValues();
      values.roomId = 'room-1';
      values.nameVi = '  Trống đồng  ';
      values.nameEn = '   ';
      values.descriptionVi = ' Mô tả ';
      values.translations.fr.name = ' Tambour ';
      values.altTextVi = '   ';
      values.transcriptVi = ' Thuyết minh ';
      values.imageId = 'img-1';

      const payload = buildExhibitPayload(values);
      expect(payload.name).toEqual({ vi: 'Trống đồng', en: undefined, fr: 'Tambour' });
      expect(payload.description).toEqual({ vi: 'Mô tả', en: undefined });
      expect(payload.altText).toBeNull();
      expect(payload.transcript).toEqual({ vi: 'Thuyết minh', en: undefined });
      expect(payload.imageId).toBe('img-1');
      expect(payload.modelId).toBeNull();
      expect(payload.scale).toEqual({ x: 1, y: 1, z: 1 });
    });
  });

  describe('room label, QR target, filters, badges, hotspots, and preview slots', () => {
    it('formats room label with trash fallback for deleted rooms', () => {
      const map = new Map([['r1', 'Phòng 1']]);
      expect(formatRoomLabel('r1', map, false)).toBe('Phòng 1');
      expect(formatRoomLabel('missing-room-id', map, false)).toBe('missing-');
      expect(formatRoomLabel('missing-room-id', map, true)).toBe('Phòng đã xóa');
    });

    it('computes QR public status only when published, visible, and in an active room', () => {
      const rooms = [
        { id: 'r-active', status: 'active' as const },
        { id: 'r-archived', status: 'archived' as const },
      ];
      expect(
        buildExhibitQrTarget(
          makeExhibitRow({ roomId: 'r-active', status: 'published', visibility: 'visible' }),
          rooms,
        ),
      ).toEqual({ id: 'exhibit-12345678', name: 'Trống đồng', isPublic: true, roomStatus: 'active' });

      expect(
        buildExhibitQrTarget(
          makeExhibitRow({ roomId: 'r-archived', status: 'published', visibility: 'visible' }),
          rooms,
        ).isPublic,
      ).toBe(false);

      expect(
        buildExhibitQrTarget(
          makeExhibitRow({ roomId: 'r-active', status: 'draft', visibility: 'visible' }),
          rooms,
        ).isPublic,
      ).toBe(false);
    });

    it('builds list and export query params consistently without leaking trash or pagination into export', () => {
      expect(
        buildExhibitsListParams({
          page: 2,
          search: '  trống  ',
          statusFilter: 'published',
          roomFilter: 'r1',
          trash: true,
        }),
      ).toEqual({
        page: 2,
        pageSize: EXHIBITS_PAGE_SIZE,
        q: 'trống',
        status: 'published',
        roomId: 'r1',
        deleted: true,
      });

      expect(
        buildExhibitsExportParams({
          format: 'csv',
          search: '   ',
          statusFilter: 'all',
          roomFilter: 'all',
        }),
      ).toEqual({ format: 'csv', q: undefined, status: undefined, roomId: undefined });
    });

    it('sorts hotspots by displayOrder without mutating the input array', () => {
      const input: ExhibitDetail['hotspots'] = [
        { id: 'b', label: { vi: 'B' }, body: { vi: '' }, position: { x: 0, y: 0, z: 0 }, displayOrder: 3 },
        { id: 'a', label: { vi: 'A' }, body: { vi: '' }, position: { x: 0, y: 0, z: 0 }, displayOrder: 1 },
      ];
      const sorted = sortExhibitHotspots(input);
      expect(sorted.map((item) => item.id)).toEqual(['a', 'b']);
      expect(input.map((item) => item.id)).toEqual(['b', 'a']);
    });

    it('resolves publish badge variants for table and compact card views', () => {
      expect(getExhibitPublishBadge({ status: 'published', visibility: 'visible', publishedRevisionId: 'r1' })).toEqual({
        color: 'teal',
        variant: 'filled',
        label: 'Đã xuất bản',
      });
      expect(getExhibitPublishBadge({ status: 'draft', visibility: 'hidden', publishedRevisionId: 'r1' }, false).label).toBe(
        'Đã xuất bản · Đang ẩn',
      );
      expect(getExhibitPublishBadge({ status: 'draft', visibility: 'hidden', publishedRevisionId: 'r1' }, true).label).toBe(
        'Đã XB · Ẩn',
      );
      expect(getExhibitPublishBadge({ status: 'draft', visibility: 'hidden', publishedRevisionId: null }).label).toBe(
        'Bản nháp',
      );
    });

    it('resolves preview slot metadata, subtitle pairing, image alt text, and availability flags', () => {
      expect(PREVIEW_SLOTS.map((s) => s.slot)).toEqual([
        'model',
        'image',
        'audioVi',
        'audioEn',
        'subtitleVi',
        'subtitleEn',
      ]);

      const subVi = makeMedia({ id: 'sub-vi', kind: 'subtitle', url: 'https://cdn.example/vi.vtt' });
      const audioVi = makeMedia({ id: 'aud-vi', kind: 'audio', source: null, processingState: 'pending' });
      const image = makeMedia({ id: 'img-1', kind: 'image', altText: 'Alt từ media' });
      const detail = makeExhibitDetail({
        content: { ...makeExhibitRow().content, altText: { vi: 'Alt từ hiện vật' } },
        media: {
          model: null,
          image,
          audioVi,
          audioEn: null,
          subtitleVi: subVi,
          subtitleEn: null,
        },
      });

      expect(getPreviewSlotMeta(detail, 'model')).toBeNull();
      expect(getPreviewSlotMeta(detail, 'image')).toMatchObject({
        altText: 'Alt từ hiện vật',
        unavailable: false,
        hasRights: true,
      });
      expect(getPreviewSlotMeta(detail, 'audioVi')).toMatchObject({
        subtitle: subVi,
        altText: null,
        unavailable: true,
        hasRights: false,
      });
    });
  });
});
