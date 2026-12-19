import { expect, test } from '@playwright/test';
import { mapRoomDisplays } from '../src/helpers/mapRoomDisplays';
import { roomDetailSchema } from '../src/validations/roomSchema';
import { exhibit, roomA } from './fixtures/museumContent';

test('display mapping preserves backend identity, coordinates, colors and every supported shape', () => {
  const displays = mapRoomDisplays(roomDetailSchema.parse(roomA));
  expect(displays.map((item) => item.shape)).toEqual(['torus', 'sphere', 'cube', 'cone', 'cylinder']);
  expect(displays[0]).toEqual({ id: '10000000-0000-4000-8000-000000000001', revisionId: '20000000-0000-4000-8000-000000000001', roomId: '00000000-0000-4000-8000-000000000001', title: 'Hiện vật 1', description: 'Mô tả hiện vật 1', transcript: null, audio: null, audioLocale: 'vi', credits: [], hotspots: [], position: [0, 0, 0], shape: 'torus', color: '#8b7355', isOutsideRoom: false });
  expect(displays[1].position).toEqual([-5.3, 0, -5.1]);
  const offset = mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: [{ ...exhibit(), positionX: 2, positionY: 3, positionZ: -4 }] }));
  expect(offset[0].position).toEqual([2, 3, -4]);
});

test('absent transform layout is deterministic across response order and handles empty or single rooms', () => {
  const items = [1, 2, 3, 4].map((index) => ({ ...exhibit(index), positionX: undefined, positionY: undefined, positionZ: undefined }));
  const forward = mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: items }));
  const reverse = mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: [...items].reverse() }));
  expect(forward.map((item) => item.position)).toEqual([[-5.3, 0, -5.1], [5.3, 0, -5.1], [-5.3, 0, 5.1], [5.3, 0, 5.1]]);
  expect(reverse).toEqual(forward);
  expect(mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: [] }))).toEqual([]);
  expect(mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: [items[0]] }))[0].position).toEqual([0, 0, 0]);
});

test('equal display order uses identity to keep layout stable', () => {
  const items = [2, 1].map((index) => ({ ...exhibit(index), displayOrder: 0, positionX: undefined, positionY: undefined, positionZ: undefined }));
  expect(mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: items })).map((item) => item.id)).toEqual([
    '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
  ]);
});

test('published detail text reaches the shared display without invented content', () => {
  const details = {
    ...exhibit(), transcript: 'Lời thuyết minh đã xuất bản',
    hotspots: [{ id: '20000000-0000-4000-8000-000000000001', label: 'Dấu khắc', body: 'Thông tin từ bản duyệt', positionX: 0, positionY: 1, positionZ: 0, displayOrder: 0 }],
  };
  const [display] = mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: [details] }));
  expect(display).toMatchObject({ transcript: details.transcript, hotspots: [{ id: details.hotspots[0].id, label: 'Dấu khắc', body: 'Thông tin từ bản duyệt' }] });
  const [missing] = mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: [exhibit()] }));
  expect(missing).toMatchObject({ transcript: null, hotspots: [] });
});

test('outside-room displays retain supplied coordinates and are explicitly marked for DOM reading', () => {
  const items = [
    { ...exhibit(1), positionX: 20 },
    { ...exhibit(2), positionY: 3 },
    { ...exhibit(3), positionY: -1 },
    { ...exhibit(4), positionZ: -20 },
    { ...exhibit(5), positionX: 0, positionY: 0, positionZ: 0 },
  ];
  const displays = mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: items }));
  expect(displays.map((item) => item.isOutsideRoom)).toEqual([true, true, true, true, false]);
  expect(displays[0].position).toEqual([20, 0, 0]);
  expect(displays[1].position).toEqual([0, 3, 0]);
});

test('a rotating plaque near the front wall is covered by placement bounds', () => {
  const items = [
    { ...exhibit(1), placeholderShape: 'sphere', positionZ: 6.7 },
    { ...exhibit(2), placeholderShape: 'sphere', positionZ: 6.5 },
    { ...exhibit(3), placeholderShape: 'sphere', positionZ: -7 },
    { ...exhibit(4), placeholderShape: 'torus', positionZ: 6.4 },
    { ...exhibit(5), placeholderShape: 'torus', positionZ: 6 },
    { ...exhibit(6), placeholderShape: 'torus', positionZ: -6.4 },
  ];
  const displays = mapRoomDisplays(roomDetailSchema.parse({ ...roomA, exhibits: items }));
  expect(displays.map((item) => item.isOutsideRoom)).toEqual([true, false, false, true, false, false]);
  expect(displays.map((item) => item.position[2])).toEqual([6.7, 6.5, -7, 6.4, 6, -6.4]);
});
