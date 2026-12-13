import type { ExhibitPresentation } from '@/interfaces/museumScene';
import { useGallerySurfaces } from './GallerySurfaces';

export type PedestalKind = 'hero' | 'standard' | 'square';

/** Build up to the model anchor. The outer lip coincides with the navigation proxy. */
export function GalleryPedestal({ kind, presentation }: { kind: PedestalKind; presentation: ExhibitPresentation }) {
  const { stone, walnut, bronze, charcoal, contact, glow } = useGallerySurfaces();
  const { footprintRadius: radius, baseY } = presentation;
  const layer = (extent: number, height: number) => kind === 'square'
    ? <boxGeometry args={[extent * 2, height, extent * 2]} />
    : <cylinderGeometry args={[extent, extent, height, 48]} />;
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, .007, 0]} raycast={() => {}} userData={{ xrIgnore: true }}>
      <planeGeometry args={[radius * 3.2, radius * 3.2]} />
      <meshBasicMaterial map={contact} transparent opacity={.86} depthWrite={false} />
    </mesh>
    <mesh position={[0, .055, 0]} material={charcoal} receiveShadow>{layer(radius * .92, .11)}</mesh>
    <mesh position={[0, .104, 0]} material={glow} raycast={() => {}}>{layer(radius * .94, .018)}</mesh>
    <mesh position={[0, (baseY + .065) / 2, 0]} material={kind === 'square' ? walnut : stone} castShadow receiveShadow>
      {layer(radius * .987, baseY - .155)}
    </mesh>
    <mesh position={[0, baseY - .0225, 0]} material={bronze} receiveShadow>{layer(radius, .045)}</mesh>
  </>;
}
