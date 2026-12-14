import { presentGallery } from './gallerySlots';
import { expect, it } from 'vitest';
import { mapRoomDisplays } from './mapRoomDisplays';
import { getArtifactHotspots, getArtifactFocusBounds, getHotspotWorldTarget } from './artifactHotspots';
import { normalizeModel, orientedNormalization } from './modelNormalization';
import { BoxGeometry, Group, Mesh } from 'three';
import type { MuseumDisplay } from '@/interfaces/museumScene';

const display: MuseumDisplay = { id: 'artifact-a', title: 'Tên từ API', description: 'Mô tả thật',
  position: [3, 0, -2], shape: 'cube', color: '#ffffff', model: { id: 'model', checksumSha256: 'a'.repeat(64), sizeBytes: 100, storageKey: 'models/a.glb', url: '/model' } };

it('binds default hotspots to actual identity and current metadata with stable fallback bounds', () => {
  const [hotspot] = getArtifactHotspots(display);
  expect(hotspot).toMatchObject({ artifactId: display.id, label: display.title, body: display.description });
  expect(hotspot.position[1]).toBeGreaterThan(2.14);
  expect(getArtifactHotspots({ ...display, title: 'Tên mới' })[0]).toMatchObject({ id: hotspot.id, label: 'Tên mới' });
  expect(getArtifactFocusBounds(display)).toMatchObject({ center: [3, 1.64, -2] });
});

it('places defaults above normalized bounds independently of source pivot and scale', () => {
  const scene = new Group(); const mesh = new Mesh(new BoxGeometry(200, 400, 100));
  mesh.position.set(900, -100, -400); scene.add(mesh);
  const normalization = normalizeModel(scene);
  const [hotspot] = getArtifactHotspots(display, normalization);
  expect(hotspot.position[1]).toBeCloseTo(1.14 + normalization.size[1] + 0.22);
  expect(hotspot.position[0]).toBe(0);
});

it('uses source-local coordinates through the same pivot/scale transform and falls back safely without bounds', () => {
  const data = { ...display, hotspots: [{ id: 'detail', label: 'Hoa văn', body: 'Chi tiết', position: [10, 20, -10] as [number, number, number] }] };
  const normalization = { scale: 0.1, offset: [-10, -10, 10] as [number, number, number], size: [1, 2, 1] as [number, number, number], center: [0, 1, 0] as [number, number, number], radius: 1.3 };
  const [x, y, z] = getArtifactHotspots(data, normalization)[0].position;
  expect([x, z]).toEqual([0, 0]); expect(y).toBeCloseTo(2.14);
  expect(getArtifactHotspots(data)[0].position).not.toEqual([10, 20, -10]);
  expect(getArtifactHotspots({ ...data, position: [3, 1.5, -2] })[0].position[1] + 1.5).toBeLessThan(5);
});

it('keeps explicit primitive positions and generates distinct positions for unpositioned annotations', () => {
  expect(getArtifactHotspots({ ...display, model: null, hotspots: [{ id: 'x', label: 'X', body: '', position: [0.2, 2, 0.3] }] })[0].position).toEqual([0.2, 2, 0.3]);
  const points = getArtifactHotspots({ ...display, hotspots: [{ id: 'x', label: 'X', body: '' }, { id: 'y', label: 'Y', body: '' }] });
  expect(points[0].position).not.toEqual(points[1].position);
});

it('uses the rendered gallery placement and normalization for a story world target', () => {
  const item: MuseumDisplay = { ...display, position: [3, 0.4, -2],
    hotspots: [{ id: 'detail', label: 'Hoa văn', body: '', position: [15, 20, -5] }] };
  const normalization = { scale: 0.1, offset: [-10, -10, 10] as [number, number, number],
    size: [1, 2, 1] as [number, number, number], center: [0, 1, 0] as [number, number, number], radius: 1.3 };
  const [x, y, z] = getHotspotWorldTarget(item, 'detail', normalization)!;
  expect([x, z]).toEqual([3.5, -1.5]);
  expect(y).toBeCloseTo(2.54);
  expect(getHotspotWorldTarget({ ...item, model: null }, 'detail')).toBeNull();
});

it('rejects synthetic, missing-model and invalid authored targets without hiding their markers', () => {
  const item: MuseumDisplay = { ...display, hotspots: [{ id: 'detail', label: 'Hoa văn', body: '', position: [18, 2, 0] }] };
  expect(getHotspotWorldTarget(display, 'artifact-a:default')).toBeNull();
  expect(getHotspotWorldTarget(item, 'detail')).toBeNull();
  expect(getHotspotWorldTarget({ ...item, model: null }, 'detail')).toBeNull();
  expect(getArtifactHotspots(item)[0].position.every(Number.isFinite)).toBe(true);
});

it('preserves API hotspot coordinates and order in the room mapper', () => {
  const result = mapRoomDisplays({ id: 'room', slug: 'test', name: 'Room', description: null, exhibits: [{
    id: 'item', revisionId: '20000000-0000-4000-8000-000000000001', roomId: 'room', name: 'Name', description: '', displayOrder: 1, transcript: null,
    placeholderShape: 'box', placeholderColor: '#ffffff', model: null, image: null, audio: null,
    hotspots: [{ id: 'h', label: 'Label', body: 'Body', displayOrder: 0, positionX: 1, positionY: 2, positionZ: 3 }],
  }] });
  expect(result[0].revisionId).toBe('20000000-0000-4000-8000-000000000001');
  expect(result[0].hotspots?.[0]).toMatchObject({ id: 'h', position: [1, 2, 3] });
});

it('applies the same presentation factor to the source pivot, world target and camera sphere', () => {
  const normalized = normalizeModel(new Mesh(new BoxGeometry(2, 4, 2)));
  const item = presentGallery([{ ...display, position: [0, 0, -2],
    hotspots: [{ id: 'a', label: '', body: '', position: [0, 2, 0] }] }]).displays[0];
  const world = getHotspotWorldTarget(item, 'a', normalized)!;
  expect(world[1]).toBeCloseTo(.48 + 2.2 * 2.1);
  expect(world[2]).toBe(-1.6);
  expect(getArtifactFocusBounds(item, normalized).radius).toBeCloseTo(normalized.radius * 2.1);
  expect(getArtifactFocusBounds(item, normalized).center[1]).toBeCloseTo(.48 + 1.1 * 2.1);
  expect(normalized.size).toEqual([1.1, 2.2, 1.1]);
});

it('grounds an authored rotation and applies the exhibition yaw to the same source point', () => {
  const source = new Group();
  source.add(new Mesh(new BoxGeometry(4, 2, 2)));
  const normalized = orientedNormalization(source, [0, 0, Math.PI / 2]);
  const mounted: MuseumDisplay = { ...display, hotspots: [{ id: 'tip', label: '', body: '', position: [2, -1, 0] }],
    presentation: { scale: 2, baseY: 4.6, yaw: Math.PI / 2, footprintRadius: 2, mode: 'suspended' } };
  const point = getHotspotWorldTarget(mounted, 'tip', normalized)!;
  expect(point[0]).toBeCloseTo(3);
  expect(point[1]).toBeCloseTo(9);
  expect(point[2]).toBeCloseTo(-3.1);
  expect(source.children[0].rotation.z).toBe(0);
});
