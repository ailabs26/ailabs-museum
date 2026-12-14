import { useLayoutEffect, useRef } from 'react';
import { Float32BufferAttribute, type PlaneGeometry } from 'three';
import { GALLERY_PLINTHS } from '@/helpers/gallerySlots';
import { RotundaArchitecture } from './RotundaArchitecture';
import { GalleryStories } from './GalleryStories';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from '@/interfaces/museumScene';
import { useGallerySurfaces } from './GallerySurfaces';

/** Static skylight falloff and contact at the wall line without a second shadow map. */
function GalleryFloor() {
  const { floor } = useGallerySurfaces();
  const ref = useRef<PlaneGeometry>(null);
  const { width, depth } = MUSEUM_ROOM_SIZE;
  useLayoutEffect(() => {
    const geometry = ref.current!;
    const points = geometry.getAttribute('position');
    const colors = new Float32Array(points.count * 3);
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = -points.getY(i);
      const edge = Math.min(width / 2 - Math.abs(x), depth / 2 - Math.abs(z));
      const distance = Math.hypot(x, z - GALLERY_PLINTHS[0].position[2]);
      const wash = Math.exp(-((edge - 1.8) ** 2) / 2);
      const shade = (.4 + 1.08 * Math.exp(-(distance ** 2) / 96) + .33 * Math.exp(-((distance - 10) ** 2))
        + wash * (1.05 + .72 * Math.cos((Math.abs(x) > Math.abs(z) ? z : x) * Math.PI / 3)))
        * (1 - .84 * Math.exp(-edge * 1.6));
      colors.fill(shade, i * 3, i * 3 + 3);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  }, [width, depth]);
  return <mesh rotation={[-Math.PI / 2, 0, 0]} userData={{ museumFloor: true }} material={floor} receiveShadow>
    <planeGeometry ref={ref} args={[width, depth, 38, 40]} />
  </mesh>;
}

/** Vỏ Rotunda dùng cho mọi phòng; `hasHeroHalo` chỉ bật khi bục trung tâm thật sự có mặt (phòng theo template). */
export function MuseumRoom({ roomName, displays, low, hasHeroHalo = false }: { roomName?: string; displays: readonly MuseumDisplay[]; low: boolean; hasHeroHalo?: boolean }) {
  const { plaster } = useGallerySurfaces();
  return (
    <group>
      <group name="Rotunda architecture">
        <RotundaArchitecture hasHeroHalo={hasHeroHalo} />
        <GalleryStories roomName={roomName} displays={displays} low={low} />
      </group>
      <GalleryFloor />
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (MUSEUM_ROOM_SIZE.width / 2 + 0.12), MUSEUM_ROOM_SIZE.height / 2, 0]} material={plaster} receiveShadow>
          <boxGeometry args={[0.24, MUSEUM_ROOM_SIZE.height, MUSEUM_ROOM_SIZE.depth + 0.4]} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, MUSEUM_ROOM_SIZE.height / 2, side * (MUSEUM_ROOM_SIZE.depth / 2 + 0.12)]} material={plaster} receiveShadow>
          <boxGeometry args={[MUSEUM_ROOM_SIZE.width, MUSEUM_ROOM_SIZE.height, 0.24]} />
        </mesh>
      ))}
    </group>
  );
}
