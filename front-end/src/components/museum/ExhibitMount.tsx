import { memo } from 'react';
import { CRADLE_DEPTH, mountExtents } from '@/helpers/museumNavigation';
import { MUSEUM_ROOM_SIZE, type ExhibitPresentation } from '@/interfaces/museumScene';
import { useGallerySurfaces } from './GallerySurfaces';
import { GalleryPedestal, type PedestalKind } from './GalleryPedestal';
import { Instances, type Placement } from './Instances';

const SIDES = [-1, 1];
const RAIL_Y = MUSEUM_ROOM_SIZE.height - 1.65;

/** A transverse beam picks up both side tracks, then a swivel carries two cable slings. */
function Suspension({ mount, x }: { mount: ExhibitPresentation; x: number }) {
  const { bronze, charcoal } = useGallerySurfaces();
  const { baseY, yaw } = mount;
  const half = mountExtents(mount);
  const bar = half.x * .52, top = RAIL_Y - .23;
  const frame: Placement[] = [{ position: [0, top, 0], size: [bar * 2 + .16, .16, .17] },
    { position: [0, top + .12, 0], size: [.38, .25, .38] }];
  const wires: Placement[] = [];
  for (const sign of SIDES) {
    const anchor = sign * bar;
    frame.push({ position: [sign * .7, baseY - .2, 0], size: [.024, .36, .024] });
    frame.push({ position: [anchor, top, 0], size: [.14, .12, 2 * half.z] },
      { position: [anchor, baseY - CRADLE_DEPTH / 2, 0], size: [.09, CRADLE_DEPTH, 2 * half.z] });
    for (const z of [-half.z + .05, half.z - .05]) {
      wires.push({ position: [anchor, (baseY + top) / 2, z], size: [.022, top - baseY, .022] });
      for (const y of [baseY + .035, top - .08]) frame.push({ position: [anchor, y, z], size: [.072, .16, .072] });
    }
  }
  // Centre rail also supports the fallback. A second rail meets the verified GLB's lowest vertices.
  for (const z of mount.sillZ ? [0, mount.sillZ] : [0]) {
    frame.push({ position: [0, baseY - .035, z], size: [2 * bar, .07, .15] });
  }
  return <group name="Suspension" userData={{ xrIgnore: true }}>
    <Instances decorative material={charcoal} placements={[
      { position: [-x, RAIL_Y, 0], size: [24.6, .22, .2] },
      ...SIDES.map((side): Placement => ({ position: [side * 12.15 - x, RAIL_Y + .4, 0], size: [.2, .75, .2] })),
    ]} />
    <group rotation-y={yaw}>
      <Instances decorative material={bronze} placements={frame} />
      <Instances decorative material={charcoal} placements={wires} />
    </group>
  </group>;
}

export const ExhibitMount = memo(function ExhibitMount({ kind, presentation: p, x }: {
  kind: PedestalKind; presentation: ExhibitPresentation; x: number;
}) {
  const { bronze, walnut, charcoal, stone, contact, glow } = useGallerySurfaces();
  if (p.mode === 'suspended') return <Suspension mount={p} x={x} />;
  const half = mountExtents(p);
  if (p.mode === 'wall' && p.size) {
    const [, height, depth] = p.size;
    const trim: Placement[] = [];
    for (const sign of SIDES) {
      trim.push({ position: [sign * (half.x - .05), 0, 0], size: [.09, height + .2, depth + .03] },
        { position: [0, sign * (height / 2 + .05), 0], size: [2 * half.x, .085, depth + .03] });
    }
    return <group name="Wall mount" position={[0, p.baseY + height / 2, 0]} rotation-y={p.yaw}>
      <mesh material={walnut} position={[0, 0, -depth / 2 - .16]}><boxGeometry args={[2 * half.x, height + .2, .32]} /></mesh>
      <Instances material={bronze} placements={trim} />
    </group>;
  }
  if (p.mode !== 'floor') return <GalleryPedestal kind={kind} presentation={p} />;
  const width = half.x * 2, depth = half.z * 2;
  return <group rotation-y={p.yaw} name="Platform">
    <mesh rotation-x={-Math.PI / 2} position-y={.007} raycast={() => {}} userData={{ xrIgnore: true }}>
      <planeGeometry args={[width * 1.85, depth * 1.85]} />
      <meshBasicMaterial map={contact} transparent opacity={.95} depthWrite={false} />
    </mesh>
    <mesh material={charcoal} position-y={.055}><boxGeometry args={[width - .19, .11, depth - .19]} /></mesh>
    <mesh material={glow} position-y={.11}><boxGeometry args={[width - .15, .022, depth - .15]} /></mesh>
    <mesh material={stone} position-y={(p.baseY + .09) / 2} castShadow receiveShadow>
      <boxGeometry args={[width, p.baseY - .15, depth]} />
    </mesh>
    <mesh material={bronze} position-y={p.baseY - .015} receiveShadow><boxGeometry args={[width, .03, depth]} /></mesh>
  </group>;
});
