import type { RoomDetail, RoomSummary } from '@/validations/roomSchema';

/** UUID ổn định theo số, để phòng và hiện vật giả đi qua được schema thật. */
export const uuid = (n: number) => `a1111111-1111-4111-8111-${String(n).padStart(12, '0')}`;

export function makeSummary(n: number, extra: Partial<RoomSummary> = {}): RoomSummary {
  return { id: uuid(n), slug: `phong-${n}`, name: `Phòng ${n}`, description: null, ...extra };
}

/** Phòng `n` có hiện vật số `n * 100 + 1…count`, mỗi hiện vật kèm một ảnh. */
export function makeRoom(n: number, count = 2, extra: Partial<RoomDetail> = {}): RoomDetail {
  const summary = makeSummary(n);
  return {
    ...summary,
    exhibits: Array.from({ length: count }, (_, index) => {
      const id = n * 100 + index + 1;
      return {
        id: uuid(id), revisionId: uuid(id + 50), roomId: summary.id, displayOrder: index, name: `Hiện vật ${id}`, description: '',
        transcript: null, placeholderShape: 'box', placeholderColor: '#aabbcc', model: null, audio: null, hotspots: [],
        image: {
          id: uuid(id + 70), url: `https://media.example.test/${id}.webp`, mimeType: 'image/webp', sizeBytes: 10,
          rights: { source: null, author: null, license: null }, altText: { vi: null, en: null },
        },
      };
    }),
    ...extra,
  };
}
