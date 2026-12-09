import type { PublicRoomExhibitPayload, PublicRoomPayload } from '@/features/scene3d/museumTypes';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';

export const firstRoom: PublicRoomSummary = {
  id: 'room-b', slug: 'phong-b', name: 'Phòng gốm', description: 'Đồ gốm đã công bố',
  i18n: { en: { name: 'Ceramics room', description: 'Published ceramics' } },
};
export const secondRoom: PublicRoomSummary = {
  id: 'room-a', slug: 'phong-a', name: 'Phòng gốm', description: null,
};
export const rooms = [firstRoom, secondRoom,
  ...Array.from({ length: 7 }, (_, index): PublicRoomSummary => ({
    id: `other-${index}`, slug: `other-${index}`, name: `Phòng ${index}`, description: null,
  })),
];

export function exhibit(id: string, displayOrder: number, overrides: Partial<PublicRoomExhibitPayload> = {}): PublicRoomExhibitPayload {
  return {
    id, roomId: firstRoom.id, displayOrder, name: `Hiện vật ${id}`, description: '',
    placeholderShape: 'box', placeholderColor: '#555', ...overrides,
  };
}

export const image = {
  id: 'image-c', url: 'https://example.test/poster.jpg', mimeType: 'image/jpeg',
  altText: { vi: 'Ảnh gốm', en: 'Ceramics image' },
};
export const track = {
  audio: { url: 'https://example.test/audio.mp3', mimeType: 'audio/mpeg' }, subtitle: null, transcript: null,
};
export const detail: PublicRoomPayload = {
  ...firstRoom,
  exhibits: [
    exhibit('b', 2, { audio: { vi: track, en: null } }),
    exhibit('c', 1, { image, i18n: { en: { name: 'Vase', description: null } } }),
    exhibit('a', 1),
    exhibit('d', 3),
  ],
};
