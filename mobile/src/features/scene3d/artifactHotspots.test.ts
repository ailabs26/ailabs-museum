import { mapRoomDisplays } from './gallerySlots';
import {
  getArtifactHotspots,
  getArtifactFocusBounds,
  getHotspotWorldTarget,
} from './artifactHotspots';
import { normalizeModel, type ModelNormalization } from './glbValidation';
import { BoxGeometry, Group, Mesh } from 'three';
import type { MuseumDisplay } from './museumTypes';

const display: MuseumDisplay = {
  id: 'artifact-a',
  title: 'Tên từ API',
  description: 'Mô tả thật',
  position: [3, 0, -2],
  shape: 'cube',
  color: '#ffffff',
  model: {
    id: 'model',
    checksumSha256: 'a'.repeat(64),
    sizeBytes: 100,
    storageKey: 'models/a.glb',
    url: '/model',
  },
};

it('binds default hotspots to actual identity and current metadata with stable fallback bounds', () => {
  const [hotspot] = getArtifactHotspots(display);
  expect(hotspot).toMatchObject({
    artifactId: display.id,
    label: display.title,
    body: display.description,
  });
  expect(hotspot!.position[1]).toBeGreaterThan(2.14);
  expect(getArtifactHotspots({ ...display, title: 'Tên mới' })[0]).toMatchObject({
    id: hotspot!.id,
    label: 'Tên mới',
  });
  expect(getArtifactFocusBounds(display)).toMatchObject({ center: [3, 1.64, -2] });
});

it('places defaults above normalized bounds independently of source pivot and scale', () => {
  const scene = new Group();
  const mesh = new Mesh(new BoxGeometry(200, 400, 100));
  mesh.position.set(900, -100, -400);
  scene.add(mesh);
  const normalization = normalizeModel(scene);
  const [hotspot] = getArtifactHotspots(display, normalization);
  expect(hotspot!.position[1]).toBeCloseTo(1.14 + normalization.size[1] + 0.22);
  expect(hotspot!.position[0]).toBe(0);
});

it('uses source-local coordinates through the same pivot/scale transform and falls back safely without bounds', () => {
  const data = {
    ...display,
    hotspots: [
      {
        id: 'detail',
        label: 'Hoa văn',
        body: 'Chi tiết',
        position: [10, 20, -10] as [number, number, number],
      },
    ],
  };
  const normalization = {
    scale: 0.1,
    offset: [-10, -10, 10] as [number, number, number],
    size: [1, 2, 1] as [number, number, number],
    center: [0, 1, 0] as [number, number, number],
    radius: 1.3,
  };
  const [x, y, z] = getArtifactHotspots(data, normalization)[0]!.position;
  expect([x, z]).toEqual([0, 0]);
  expect(y).toBeCloseTo(2.14);
  expect(getArtifactHotspots(data)[0]!.position).not.toEqual([10, 20, -10]);
  expect(
    getArtifactHotspots({ ...data, position: [3, 1.5, -2] })[0]!.position[1] + 1.5,
  ).toBeLessThan(5);
});

it('keeps explicit primitive positions and generates distinct positions for unpositioned annotations', () => {
  expect(
    getArtifactHotspots({
      ...display,
      model: null,
      hotspots: [{ id: 'x', label: 'X', body: '', position: [0.2, 2, 0.3] }],
    })[0]!.position,
  ).toEqual([0.2, 2, 0.3]);
  const points = getArtifactHotspots({
    ...display,
    hotspots: [
      { id: 'x', label: 'X', body: '' },
      { id: 'y', label: 'Y', body: '' },
    ],
  });
  expect(points[0]!.position).not.toEqual(points[1]!.position);
});

it('uses the rendered gallery placement and normalization for a story world target', () => {
  const item: MuseumDisplay = {
    ...display,
    position: [3, 0.4, -2],
    hotspots: [{ id: 'detail', label: 'Hoa văn', body: '', position: [15, 20, -5] }],
  };
  const normalization = {
    scale: 0.1,
    offset: [-10, -10, 10] as [number, number, number],
    size: [1, 2, 1] as [number, number, number],
    center: [0, 1, 0] as [number, number, number],
    radius: 1.3,
  };
  const [x, y, z] = getHotspotWorldTarget(item, 'detail', normalization)!;
  expect([x, z]).toEqual([3.5, -1.5]);
  expect(y).toBeCloseTo(2.54);
  expect(getHotspotWorldTarget({ ...item, model: null }, 'detail')).toBeNull();
});

it('rejects synthetic, missing-model and invalid authored targets without hiding their markers', () => {
  const item: MuseumDisplay = {
    ...display,
    hotspots: [{ id: 'detail', label: 'Hoa văn', body: '', position: [24, 2, 0] }],
  };
  expect(getHotspotWorldTarget(display, 'artifact-a:default')).toBeNull();
  expect(getHotspotWorldTarget(item, 'detail')).toBeNull();
  expect(getHotspotWorldTarget({ ...item, model: null }, 'detail')).toBeNull();
  expect(getArtifactHotspots(item)[0]!.position.every(Number.isFinite)).toBe(true);
});

it('preserves API hotspot coordinates and order in the room mapper', () => {
  const result = mapRoomDisplays({
    id: 'room',
    exhibits: [
      {
        id: 'item',
        revisionId: '20000000-0000-4000-8000-000000000001',
        roomId: 'room',
        name: 'Name',
        description: '',
        displayOrder: 1,
        placeholderShape: 'box',
        placeholderColor: '#ffffff',
        model: null,
        hotspots: [
          {
            id: 'h',
            label: 'Label',
            body: 'Body',
            displayOrder: 0,
            positionX: 1,
            positionY: 2,
            positionZ: 3,
          },
        ],
      },
    ],
  });
  expect(result[0]!.revisionId).toBe('20000000-0000-4000-8000-000000000001');
  expect(result[0]!.hotspots?.[0]).toMatchObject({ id: 'h', position: [1, 2, 3] });
});

it('applies source rotation, normalization, mount scale, yaw and world translation once', () => {
  const item: MuseumDisplay = {
    ...display, position: [-16.96, 0, -4.2],
    presentation: { mode: 'wall', yaw: Math.PI / 2, baseY: 3, scale: 2, footprintRadius: 1 },
    hotspots: [{ id: 'point', label: 'Điểm', body: '', position: [1, 0, 1] }],
  };
  const oriented: ModelNormalization = {
    rotation: [0, 0, Math.PI / 2], offset: [0.5, 0, 0], scale: 0.5,
    size: [1, 2, 1], center: [0, 1, 0], radius: 1.2,
  };
  const point = getHotspotWorldTarget(item, 'point', oriented)!;
  expect(point[0]).toBeCloseTo(-15.96);
  expect(point[1]).toBeCloseTo(4);
  expect(point[2]).toBeCloseTo(-4.7);
  expect(getArtifactFocusBounds(item, oriented)).toEqual({ center: [-16.96, 5, -4.2], radius: 2.4 });
});
