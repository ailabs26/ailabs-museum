import { BoxGeometry, Group, Mesh } from 'three';
import { expect, it, vi } from 'vitest';
import { createDisplayModels } from './displayModels';
import { normalizeModel } from './modelNormalization';

const model = { id: 'a', url: '/model', checksumSha256: 'a', sizeBytes: 100, storageKey: 'a.glb' };

function ready(scale = 1) {
  const scene = new Group();
  scene.add(new Mesh(new BoxGeometry(2, .2, .2)));
  scene.scale.setScalar(scale);
  return { status: 'ready' as const, asset: { scene, scenes: [scene], normalization: normalizeModel(scene) } };
}

it('isolates a scale overflow after rotation from other displays of the same model', () => {
  const a = ready(1e-6);
  expect(a.asset.normalization.scale).toBeCloseTo(900_000);
  const resolve = createDisplayModels();
  const models = resolve([
    { id: 'bad', model, rotation: [0, 0, Math.PI / 2] },
    { id: 'original', model },
    { id: 'valid', model, rotation: [Math.PI / 2, 0, 0] },
  ], { a });
  expect(models.get('bad')).toMatchObject({ status: 'error', stage: 'normalize', retriesRemaining: 0 });
  expect(models.get('original')).toBe(a);
  expect(models.get('valid')?.status).toBe('ready');
});

it('keeps the same guided and search model while another download advances, until rotation or LOD changes', () => {
  const a = ready();
  const clone = vi.spyOn(a.asset.scene, 'clone');
  const resolve = createDisplayModels();
  const snapshot = (progress: number, angle = .3, source = a) => resolve([
    { id: 'target', model, rotation: [0, angle, 0] },
    { id: 'other', model: { ...model, checksumSha256: 'b' } },
  ], { a: { ...source }, b: { status: 'loading', progress } });
  const target = snapshot(0).get('target');
  expect(target?.status).toBe('ready');
  for (const progress of [.1, .3, .6, .9]) {
    const next = snapshot(progress);
    expect(next.get('other')).toMatchObject({ progress });
    expect(next.get('target')).toBe(target);
  }
  expect(clone).toHaveBeenCalledTimes(1);
  expect(snapshot(.9, .8).get('target')).not.toBe(target);
  expect(snapshot(.9, .3, ready()).get('target')).not.toBe(target);
});
