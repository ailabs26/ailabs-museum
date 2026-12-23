import { memo, useLayoutEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from '@/interfaces/museumScene';
import { drawRotundaSign } from '@/helpers/rotundaTextures';
import { drawPrint, drawWallImage, wallStory } from '@/helpers/galleryStories';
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
    for (const [a, b] of [[0, 1], [1, 1], [1, 0], [0, 1], [1, 0], [0, 0]]) {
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

export const GalleryStories = memo(function GalleryStories({ roomName, displays, low }: {
  roomName?: string; displays: readonly MuseumDisplay[]; low: boolean;
}) {
  const { theme, bronze } = useGallerySurfaces();
  const invalidate = useThree(state => state.invalidate);
  const [wall, setWall] = useState<(ReturnType<typeof buildWall> & { texture: CanvasTexture })>();
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    const ratio = low ? .5 : 1;
    // The art gallery already displays the original works on its walls.
    const panels = theme.motif === 'lotus' ? [SIGN] : PANELS;
    const width = Math.max(...panels.map(p => p.u + p.w));
    const height = Math.max(...panels.map(p => p.v + p.h));
    canvas.width = width * ratio; canvas.height = height * ratio;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    const texture = new CanvasTexture(canvas);
    texture.name = 'AURA wall atlas';
    texture.colorSpace = SRGBColorSpace;
    const { geometry, frames } = buildWall(panels, width, height);
    const images: HTMLImageElement[] = [];
    ctx.drawImage(drawRotundaSign(theme, roomName), 0, 0);
    panels.slice(1).forEach(({ u, v, w, h }, index) => {
      const paint = (draw: () => void) => {
        ctx.save(); ctx.translate(u, v); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
        draw(); ctx.restore();
      };
      paint(() => drawPrint(ctx, theme, index, h));
      const story = wallStory(theme, index - 2, displays, low);
      if (!story) return;
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        if (!image.naturalWidth || !image.naturalHeight) return;
        paint(() => drawWallImage(ctx, theme, image, story));
        texture.needsUpdate = true;
        invalidate();
      };
      // Network/decoding failures leave the original illustration in this bay.
      image.src = story.url;
      images.push(image);
    });
    setWall({ geometry, frames, texture }); invalidate();
    return () => {
      for (const image of images) { image.onload = null; image.removeAttribute('src'); }
      texture.dispose(); geometry.dispose();
    };
  }, [roomName, theme, displays, low, invalidate]);

  return wall && <group name="Gallery friezes">
    <mesh geometry={wall.geometry}><meshBasicMaterial map={wall.texture} toneMapped={false} /></mesh>
    <Instances material={bronze} placements={wall.frames} decorative />
  </group>;
});
