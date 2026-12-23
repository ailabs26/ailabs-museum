import type { PublicRoomPayload } from '@/features/scene3d/museumTypes';
import { resolveRoomTarget, type ValidRoomIntent } from './roomLinkTarget';

const exhibitId = '10000000-0000-4000-8000-000000000001';
const hotspotId = '20000000-0000-4000-8000-000000000001';
const otherHotspotId = '20000000-0000-4000-8000-000000000002';
const roomId = '30000000-0000-4000-8000-000000000001';
const exhibit = {
  id: exhibitId, roomId, name: 'Vase', description: '', displayOrder: 0,
  placeholderShape: 'box' as const, placeholderColor: '#000',
  hotspots: [{ id: hotspotId, label: '', body: '', positionX: 0, positionY: 0, positionZ: 0, displayOrder: 0 }],
};
const room: PublicRoomPayload = {
  id: roomId, name: 'Ceramics', description: null, slug: 'ceramics', exhibits: [exhibit],
};
const base: ValidRoomIntent = { kind: 'valid', slug: room.slug, invalidTarget: false };

it('resolves only a published target owned by the matched room and exhibit', () => {
  expect(resolveRoomTarget({ ...base, exhibitId, hotspotId }, room)).toEqual({
    exhibitId, hotspotId, invalidTarget: false,
  });
  expect(resolveRoomTarget({ ...base, exhibitId, hotspotId: otherHotspotId }, room)).toEqual({
    exhibitId, invalidTarget: true,
  });
  expect(resolveRoomTarget({ ...base, exhibitId }, { ...room, slug: 'elsewhere' })).toEqual({
    invalidTarget: true,
  });
  expect(resolveRoomTarget({ ...base, exhibitId }, {
    ...room, exhibits: [{ ...exhibit, roomId: 'another-room' }],
  })).toEqual({ invalidTarget: true });
});

it('keeps a valid room without guessing a target when selection parameters fail', () => {
  expect(resolveRoomTarget(base, room)).toEqual({ invalidTarget: false });
  expect(resolveRoomTarget({ ...base, invalidTarget: true }, room)).toEqual({ invalidTarget: true });
  expect(resolveRoomTarget({ ...base, hotspotId }, room)).toEqual({ invalidTarget: true });
  expect(resolveRoomTarget({ ...base, exhibitId, invalidTarget: true }, room)).toEqual({
    exhibitId, invalidTarget: true,
  });
});
