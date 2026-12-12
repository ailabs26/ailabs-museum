import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { toExhibitRef } from './exhibitRef';

const exhibit = {
  id: 'e1', roomId: 'r1', displayOrder: 0, name: 'Bình gốm', description: null,
  placeholderShape: 'box', placeholderColor: '#000',
  i18n: { en: { name: 'Ceramic vase' } },
  image: { id: 'i1', url: ' https://cdn/a.jpg ', mimeType: 'image/jpeg' },
} as unknown as PublicRoomExhibitPayload;

it('keeps the localized name and the trimmed image url', () => {
  expect(toExhibitRef(exhibit, 'phong-gom', 'en')).toEqual({
    exhibitId: 'e1', roomSlug: 'phong-gom', name: 'Ceramic vase', imageUrl: 'https://cdn/a.jpg',
  });
});

it('omits a missing image', () => {
  expect(toExhibitRef({ ...exhibit, image: null }, 'phong-gom', 'vi')).toEqual({
    exhibitId: 'e1', roomSlug: 'phong-gom', name: 'Bình gốm',
  });
});
