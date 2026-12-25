import { useGalleryPrint } from './GalleryPrints';
import { mountExtents } from './galleryFootprint';
import { EXHIBIT_LABEL_SIZE, type ExhibitPresentation } from './museumTypes';

export function ExhibitLabel({ id, isSelected, mount }: { id: string; isSelected: boolean; mount: ExhibitPresentation }) {
  const texture = useGalleryPrint(id);
  if (!texture) return null;
  const { mode, baseY, yaw = 0 } = mount;
  const suspended = mode === 'suspended';
  const width = suspended ? (isSelected ? 2.6 : 1.95) : isSelected ? EXHIBIT_LABEL_SIZE.width : Math.min(mount.footprintRadius * 1.4, 1.17);
  const y = suspended ? baseY - .57 : mode === 'wall' ? baseY - .39 : Math.max(.22, baseY * .56);
  const depth = suspended ? 0 : mountExtents(mount).z + .04;
  if (mode) return <group rotation-y={yaw}>
    <mesh position={[0, y, depth]} userData={{ museumLabel: true }}>
      <planeGeometry args={[width, width / 4]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  </group>;
  return <sprite renderOrder={1} userData={{ museumLabel: true }}
    position={[Math.sin(yaw) * depth, y, Math.cos(yaw) * depth]} scale={[width, width / 4, 1]}>
    <spriteMaterial map={texture} toneMapped={false} depthTest depthWrite={false} />
  </sprite>;
}
