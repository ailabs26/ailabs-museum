import { describe, expect, it } from 'vitest';
import inventory from '../../../docs/tasks/grand-gallery/inventory.json';
import { MUSEUM_ROOM_SIZE, PLACEMENT_SIZE, type MuseumDisplay } from '@/interfaces/museumScene';
import { getGalleryColliders, presentGallery } from './gallerySlots';
import type { ModelNormalization } from './modelNormalization';
import { projectedModelPixels, selectModelLod } from './modelLod';
import { getArtifactFocusBounds } from './artifactHotspots';
import { getGuidedView } from './guidedCameraPath';
import { findNavigationPath, isNavigationPositionSafe, NAVIGATION } from './museumNavigation';
import { INITIAL_CAMERA_POSITION } from './museumCamera';
import { fitsRotundaClearance, getDisplayPhysicalBounds } from './rotundaClearance';

const room = MUSEUM_ROOM_SIZE;
const sources = inventory.map(r => r.exhibits.map((e): MuseumDisplay => ({
  id: e.id, title: e.name, description: e.description, position: [...e.authored] as MuseumDisplay['position'],
  shape: (e.shape === 'box' ? 'cube' : e.shape) as MuseumDisplay['shape'], color: '#fff',
  model: 'checksum' in e && e.checksum ? { checksumSha256: e.checksum, id: e.id, sizeBytes: 42, storageKey: 'a.glb', url: '/model' } : null,
})));

it('doubles floor area independently of publishing limits', () => {
  expect(room.width * room.depth / 624).toBeCloseTo(2.02);
  expect(room.height).toBe(12);
  expect(PLACEMENT_SIZE).toEqual({ width: 14, depth: 16, height: 5 });
});

inventory.forEach(({ slug, layout }, index) => describe(slug, () => {
  const source = sources[index];
  const { mode, displays } = presentGallery(source, slug);
  const boxes = getGalleryColliders(displays);
  it('keeps the published route and resolves the same placements across locales and order changes', () => {
    expect(mode).toBe(layout);
    expect(displays.map(d => d.id)).toEqual(source.map(d => d.id));
    const reversed = presentGallery([...source].reverse().map(d => ({ ...d, title: 'new', revisionId: 'next' })), slug);
    expect(reversed.displays.reverse().map(d => d.position)).toEqual(displays.map(d => d.position));
    if (source.length) expect(displays.filter(d => d.presentation?.isFocal)).toHaveLength(1);
    else expect(boxes).toHaveLength(5);
    for (const d of displays) {
      expect(d.presentation?.mode).toBeDefined();
      expect(fitsRotundaClearance(getDisplayPhysicalBounds(d)), d.title).toBe(true);
    }
    for (const a of boxes) for (const b of boxes) if (a !== b) {
      expect(a.maxX <= b.minX || b.maxX <= a.minX || a.maxZ <= b.minZ || b.maxZ <= a.minZ).toBe(true);
    }
  });
  it.each([1.77, .46])('provides reachable, unobstructed views at aspect %s', aspect => {
    let last = { x: INITIAL_CAMERA_POSITION[0], y: INITIAL_CAMERA_POSITION[2] };
    for (const d of displays) {
      const size = d.presentation?.size;
      const bounds = size ? { radius: Math.hypot(...size) / 2,
        center: [d.position[0], d.presentation!.baseY + size[1] / 2, d.position[2]] as MuseumDisplay['position'] } : undefined;
      const view = getGuidedView(d, displays, bounds, aspect, aspect < 1 ? 82 : 60);
      expect(view, d.title).not.toBeNull();
      const [x, y, z] = view!.position;
      if (size) expect(y).toBe(NAVIGATION.eyeHeight);
      expect(findNavigationPath(last, { x, y: z }, room, boxes), d.title).not.toBeNull();
      last = { x, y: z };
    }
  });
}));

it('aligns the three Vietnamese art paintings at a common centre height after scaling', () => {
  const i = inventory.findIndex(r => r.slug === 'phong-nghe-thuat-viet-nam');
  const { displays } = presentGallery(sources[i], inventory[i].slug);
  const paintings = displays.filter(d => d.presentation?.mode === 'wall');
  expect(paintings).toHaveLength(3);
  for (const painting of paintings) {
    const { baseY, size } = painting.presentation!;
    expect(baseY + size![1] / 2, painting.title).toBeCloseTo(4.5, 2);
  }
});

it('only clears the floor below verified high slings, including during failure and loading', () => {
  const i = inventory.findIndex(r => r.theme === 'orbit');
  const source = sources[i], slug = inventory[i].slug;
  const { displays } = presentGallery(source, slug);
  const overhead = displays.filter(d => d.presentation?.mode === 'suspended');
  expect(overhead).toHaveLength(2);
  for (const d of overhead) {
    const [x, , z] = d.position;
    expect(isNavigationPositionSafe(x, z, room, getGalleryColliders(displays))).toBe(true);
    expect(getGuidedView(d, displays, getArtifactFocusBounds(d))?.position[1]).toBe(1.7);
    const p = d.presentation!;
    const master: ModelNormalization = { center: [0, .5, 0], size: [1.8, 1, 1], scale: 1, offset: [0, 0, 0], radius: 1.1 };
    const lod = getArtifactFocusBounds(d, master);
    expect(lod.center).toEqual([x, p.baseY + .5 * p.scale, z]);
    expect(lod.radius).toBeCloseTo(master.radius * p.scale);
    const pixels = projectedModelPixels(lod.radius, lod.center[1] - NAVIGATION.eyeHeight, 60, 810, 1);
    expect(selectModelLod(pixels, 2, false, { lod0Pixels: 480, lod1Pixels: 160, hysteresis: .15 })).toBe(0);
    const lowered = { ...d, presentation: { ...d.presentation!, baseY: 2.78 } };
    expect(isNavigationPositionSafe(x, z, room, getGalleryColliders([lowered]))).toBe(false);
    const original = source.find(item => item.id === d.id)!;
    const changed = { ...original, model: { ...original.model!, checksumSha256: 'a'.repeat(64) } };
    expect(presentGallery([changed], slug).displays[0].position).toEqual(original.position);
    expect(presentGallery([original], 'unknown').displays[0].presentation?.mode).not.toBe('suspended');
  }
});

it('does not superimpose a reviewed object and an unreviewed replacement', () => {
  const i = inventory.findIndex(r => r.slug === 'bo-suu-tap-glb');
  const drum = sources[i][0];
  const replacement: MuseumDisplay = { ...sources[i][1], id: 'new', position: [0, 0, -2.7] };
  const { displays } = presentGallery([drum, replacement], inventory[i].slug);
  expect(displays.map(d => d.position)).toEqual([drum.position, replacement.position]);
  expect(displays.every(d => d.presentation?.scale === 1.32)).toBe(true);
});
