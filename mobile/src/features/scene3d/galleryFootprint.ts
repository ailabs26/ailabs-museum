import { NAVIGATION, type NavigationCollider } from './museumNavigation';
import { ARTIFACT_BASE_Y, EXHIBIT_PLINTH_SIZE, type ExhibitPresentation, type MuseumDisplay } from './museumTypes';

export function getPlinthRadius(display: Pick<MuseumDisplay, 'model' | 'shape'>) {
  if (display.model || display.shape === 'torus') return EXHIBIT_PLINTH_SIZE.centerpieceRadius;
  if (display.shape === 'sphere' || display.shape === 'cylinder') return EXHIBIT_PLINTH_SIZE.roundRadius;
  return Math.max(EXHIBIT_PLINTH_SIZE.squareWidth / 2, display.shape === 'icosahedron' ? .64 : 0);
}

/** Half extents in the mount's own axes, including its projecting lip. */
export function mountExtents(p: ExhibitPresentation) {
  const { size, mode, footprintRadius } = p;
  if (!size || !mode || mode === 'pedestal') return { x: footprintRadius, z: footprintRadius };
  if (mode === 'wall') return { x: size[0] / 2 + .12, z: size[2] / 2 + .06 };
  return { x: size[0] / 2 + .22, z: size[2] / 2 + .22 };
}

export function physicalFootprint(display: Pick<MuseumDisplay, 'model' | 'shape' | 'presentation'>) {
  const p = display.presentation;
  if (!p) return { x: getPlinthRadius(display), z: getPlinthRadius(display) };
  const { x, z } = mountExtents(p);
  if (!p.yaw || p.mode === 'pedestal') return { x, z };
  const c = Math.abs(Math.cos(p.yaw)), s = Math.abs(Math.sin(p.yaw));
  return { x: x * c + z * s, z: z * c + x * s };
}

/** Underside of the cradle, not the centre of the model, determines head clearance. */
export const CRADLE_DEPTH = .12;

export function walkingFootprints(displays: readonly MuseumDisplay[]): NavigationCollider[] {
  return displays.filter(({ isOutsideRoom, presentation: p, position }) => !isOutsideRoom
    && !(p?.mode === 'suspended' && position[1] + p.baseY - CRADLE_DEPTH >= NAVIGATION.headClearance)).map(display => {
    const half = physicalFootprint(display);
    const x = half.x + NAVIGATION.bodyRadius, z = half.z + NAVIGATION.bodyRadius;
    return { minX: display.position[0] - x, maxX: display.position[0] + x,
      minZ: display.position[2] - z, maxZ: display.position[2] + z };
  });
}

export function getDisplayPhysicalBounds(display: Pick<MuseumDisplay, 'position' | 'shape' | 'model' | 'presentation'>) {
  const [x, y, z] = display.position;
  const { baseY = ARTIFACT_BASE_Y, scale = 1 } = display.presentation ?? {};
  const half = physicalFootprint(display);
  const p = display.presentation;
  const top = display.model ? baseY + (p?.size?.[1] ?? 2.2 * scale) : baseY + (display.shape === 'torus' ? 2 : 1.28);
  return { minX: x - half.x, maxX: x + half.x, minZ: z - half.z, maxZ: z + half.z,
    minY: p?.mode === 'suspended' ? y + baseY - CRADLE_DEPTH : y, maxY: y + top };
}
