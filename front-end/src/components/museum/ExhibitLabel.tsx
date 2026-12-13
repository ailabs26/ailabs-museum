import { useLayoutEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { EXHIBIT_LABEL_SIZE } from '@/interfaces/museumScene';
import { fitLabelTitle } from '@/helpers/fitLabelTitle';

/** System-font plaque: no font download, DOM overlay or external texture. */
export function ExhibitLabel({ title, isSelected, radius, baseY }: { title: string; isSelected: boolean; radius: number; baseY: number }) {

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
  const width = isSelected ? EXHIBIT_LABEL_SIZE.width : Math.min(radius * 1.2, .96);
  return <sprite renderOrder={1} userData={{ museumLabel: true }} position={[0, baseY * .54, radius + .02]} scale={[width, width / 4, 1]}>
    <spriteMaterial map={texture} toneMapped={false} depthTest depthWrite={false} />
  </sprite>;
}
