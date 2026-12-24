import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import { isDisplayOutsideRoom } from './isDisplayOutsideRoom';
import { CAMERA_NEAR, getMuseumFov } from './museumCamera';
import { moveWithCollisions } from './museumNavigation';
import { fitsRotundaClearance, getDisplayPhysicalBounds, ROTUNDA_CLEARANCE } from './rotundaClearance';

type Kind = Pick<MuseumDisplay, 'shape' | 'model'>;
const KINDS: Kind[] = [{ shape: 'cube', model: { id: 'glb' } as never }, { shape: 'torus' }, { shape: 'sphere' }, { shape: 'cylinder' }, { shape: 'cube' }, { shape: 'cone' }, { shape: 'icosahedron' }];

/** Mọi tọa độ mà hệ thống cho phép đặt hiện vật trong phòng (lưới 10 cm). */
function legalPlacements(y: number) {
  const placements: Pick<MuseumDisplay, 'position' | 'shape' | 'model'>[] = [];
  for (const kind of KINDS) for (let x = -7; x <= 7.001; x += 0.1) for (let z = -8; z <= 8.001; z += 0.1) {
    const display = { ...kind, position: [+x.toFixed(2), y, +z.toFixed(2)] as [number, number, number] };
    if (!isDisplayOutsideRoom(display)) placements.push(display);
  }
  return placements;
}

describe('Rotunda shell around free-placement (legacy) exhibits', () => {
  it.each([0, 0.5, 1, 1.66])('every legal placement at y = %s m stays clear of wall, cornice and ceiling decoration', (y) => {
    const placements = legalPlacements(y);
    expect(placements.length).toBeGreaterThan(5000);
    const blocked = placements.filter(display => !fitsRotundaClearance(getDisplayPhysicalBounds(display)));
    expect(blocked.map(display => `${display.model ? 'glb' : display.shape} @ ${display.position.join(',')}`)).toEqual([]);
  });

  it('clears raised GLBs even at the old ceiling ring', () => {
    const raised = { model: { id: 'glb' } as never, shape: 'cube' as const, position: [0, 1.5, 0] as [number, number, number] };
    expect(isDisplayOutsideRoom(raised)).toBe(false);
    expect(fitsRotundaClearance(getDisplayPhysicalBounds(raised))).toBe(true);
    expect(fitsRotundaClearance(getDisplayPhysicalBounds({ ...raised, position: [0, 1.36, 0] }))).toBe(true);
  });
});

it.each([9 / 21, 9 / 16, 1, 16 / 9, 21 / 9, 32 / 9])('camera pressed against a wall never clips its pilasters (aspect %f)', (aspect) => {
  const tan = Math.tan(getMuseumFov(aspect) * Math.PI / 360);
  // The near plane's corner reaches further than its centre, whichever way the visitor looks.
  const reach = CAMERA_NEAR * Math.hypot(1, tan, tan * aspect);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const position = new Vector3(0, 1.7, 0);
    moveWithCollisions(position, dx * 40, dz * 40, MUSEUM_ROOM_SIZE, []);
    expect(ROTUNDA_CLEARANCE.sideWallX - Math.abs(position.x)).toBeGreaterThan(reach);
    expect(ROTUNDA_CLEARANCE.endWallZ - Math.abs(position.z)).toBeGreaterThan(reach);
  }
});
