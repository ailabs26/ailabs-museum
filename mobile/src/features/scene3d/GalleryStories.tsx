import { memo, useLayoutEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { MUSEUM_ROOM_SIZE } from './museumTypes';
import { useGalleryPrint } from './GalleryPrints';
import { useGallerySurfaces } from './GallerySurfaces';
import { Instances, type Placement } from './Instances';

const X = MUSEUM_ROOM_SIZE.width / 2, Z = MUSEUM_ROOM_SIZE.depth / 2;
const SIGN = { x: 0, y: 5.85, z: -Z + .22, yaw: 0, width: 8.85, u: 0, v: 0, w: 1024, h: 896 };
const PANELS = [
  SIGN,
  ...[-1, 1].map((side, i) => ({ x: side * 14.4, y: 4.5, z: -Z + .22, yaw: 0,
    width: 2.78, u: 1024 + i * 512, v: 0, w: 512, h: 896 })),
  ...[-1, 1].flatMap((side, i) => [-12.6, 12.6].map((z, j) => ({ x: side * (X - .22), y: 3.94, z, yaw: -side * Math.PI / 2,
    width: 4.35, u: (i * 2 + j) * 512, v: 896, w: 512, h: 640 }))),
];

/** Wall faces share the sign's texture and draw call. Inset the UVs by one texel. */
function buildWall(panels: typeof PANELS, atlasWidth: number, atlasHeight: number) {
  const positions: number[] = [], uv: number[] = [], frames: Placement[] = [];
  for (const { x, y, z, yaw, width, u, v, w, h } of panels) {
    const height = width * h / w;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [a, b] of [[0, 1], [1, 1], [1, 0], [0, 1], [1, 0], [0, 0]] as const) {
      const dx = (a - .5) * width;
      positions.push(x + dx * c, y + (.5 - b) * height, z - dx * s);
      uv.push((u + 1 + a * (w - 2)) / atlasWidth, 1 - (v + 1 + b * (h - 2)) / atlasHeight);
    }
    for (const side of [-1, 1]) {
      const dx = side * (width / 2 + .055);
      frames.push({ position: [x + dx * c, y, z - dx * s], yaw, size: [.12, height + .24, .22] },
        { position: [x, y + side * (height / 2 + .055), z], yaw, size: [width, .12, .22] });
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return { geometry, frames };
}

// Cover only the four side prints with credited media once their images are ready.
function WallPhoto({ panel, index }: { panel: typeof SIGN; index: number }) {
  const texture = useGalleryPrint('wall-' + index);
  if (!texture) return null;
  const { x, y, z, yaw, width, h, w } = panel;
  return <mesh position={[x + Math.sin(yaw) * .01, y, z]} rotation-y={yaw}>
    <planeGeometry args={[width, width * h / w]} />
    <meshBasicMaterial map={texture} toneMapped={false} />
  </mesh>;
}

export const GalleryStories = memo(function GalleryStories() {
  const { bronze, wall, signOnly } = useGallerySurfaces();
  const { geometry, frames } = useMemo(() => signOnly
    ? buildWall([SIGN], SIGN.w, SIGN.h)
    : buildWall(PANELS, 2048, 1536), [signOnly]);
  useLayoutEffect(() => () => geometry.dispose(), [geometry]);
  return <group name="Gallery friezes">
    <mesh geometry={geometry} material={wall} />
    {!signOnly && PANELS.slice(3).map((panel, index) => <WallPhoto key={index} panel={panel} index={index} />)}
    <Instances material={bronze} placements={frames} decorative />
  </group>;
});
