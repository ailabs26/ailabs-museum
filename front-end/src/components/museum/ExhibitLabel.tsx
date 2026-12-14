import { useLayoutEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { mountExtents } from '@/helpers/museumNavigation';
import { EXHIBIT_LABEL_SIZE, type ExhibitPresentation } from '@/interfaces/museumScene';
import { fitLabelTitle } from '@/helpers/fitLabelTitle';

/** System-font plaque: no font download, DOM overlay or external texture. */
export function ExhibitLabel({ title, isSelected, mount }: { title: string; isSelected: boolean; mount: ExhibitPresentation }) {

  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  // Allocate only for a committed mount; StrictMode cleanup owns this instance.
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const label = new CanvasTexture(canvas);
    label.colorSpace = SRGBColorSpace;
    setTexture(label);
    return () => label.dispose();
  }, []);
  useLayoutEffect(() => {
    if (!texture) return;
    const canvas = texture.image as HTMLCanvasElement;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = isSelected ? '#235149' : '#271f19';
      context.fillRect(0, 0, 512, 128);
      context.strokeStyle = '#d8ba86'; context.lineWidth = 5; context.strokeRect(6, 6, 500, 116);
      context.fillStyle = '#fff1cf';
      context.textAlign = 'center'; context.textBaseline = 'middle';
      context.font = '30px "Times New Roman", serif';
      context.fillText(fitLabelTitle(title, text => context.measureText(text).width, 462), 256, 66);
    }
    texture.needsUpdate = true;
    invalidate();
  }, [texture, title, isSelected, invalidate]);
  const { mode, baseY, yaw = 0 } = mount;
  const suspended = mode === 'suspended';
  const width = suspended ? (isSelected ? 2.6 : 1.95) : isSelected ? EXHIBIT_LABEL_SIZE.width : Math.min(mount.footprintRadius * 1.4, 1.17);
  const y = suspended ? baseY - .57 : mode === 'wall' ? baseY - .39 : Math.max(.22, baseY * .56);
  const depth = suspended ? 0 : mountExtents(mount).z + .04;
  if (mode && !suspended) return <group rotation-y={yaw}>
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
