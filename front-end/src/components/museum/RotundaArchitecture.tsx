import { memo, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, Euler, Matrix4, MeshBasicMaterial, Shape, ShapeGeometry, SRGBColorSpace, Vector3,
  type InstancedMesh, type Material, type Vector3Tuple } from 'three';
import { MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import { GALLERY_PLINTHS } from '@/helpers/gallerySlots';
import type { GalleryTheme } from '@/helpers/galleryTheme';
import { drawFrieze, drawRotundaSign, drawSkylight } from '@/helpers/rotundaTextures';
import { useGallerySurfaces } from './GallerySurfaces';

type Placement = { position: Vector3Tuple; yaw?: number; size?: Vector3Tuple };
const { width, depth, height: H } = MUSEUM_ROOM_SIZE;
const X = width / 2, Z = depth / 2, HALF_PI = Math.PI / 2;
const [, , CZ] = GALLERY_PLINTHS[0].position;
const SIDES = [-1, 1];

function Instances({ placements, material, children }: { placements: Placement[]; material: Material; children?: ReactNode }) {
  const meshRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = meshRef.current!;
    const matrix = new Matrix4(), euler = new Euler(), scale = new Vector3();
    placements.forEach(({ position, yaw = 0, size = [1, 1, 1] }, i) => {
      matrix.makeRotationFromEuler(euler.set(0, yaw, 0)).scale(scale.set(...size)).setPosition(...position);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements]);
  return <instancedMesh ref={meshRef} args={[undefined, undefined, placements.length]} material={material} receiveShadow>
    {children ?? <boxGeometry />}
  </instancedMesh>;
}

function archGeometry(motif: GalleryTheme['motif']) {
  const shape = new Shape();
  shape.moveTo(-1, 0); shape.lineTo(1, 0);
  if (motif === 'orbit' || motif === 'wing') {
    shape.lineTo(1, .85); shape.lineTo(.72, 1); shape.lineTo(-.72, 1); shape.lineTo(-1, .85);
  } else if (motif === 'imperial' || motif === 'relief') {
    shape.lineTo(1, .94); shape.lineTo(.86, .94); shape.lineTo(.86, 1);
    shape.lineTo(-.86, 1); shape.lineTo(-.86, .94); shape.lineTo(-1, .94);
  } else {
    shape.lineTo(1, .7); shape.absellipse(0, .7, 1, .3, 0, Math.PI, false, 0);
  }
  shape.closePath();
  const geometry = new ShapeGeometry(shape, 24), uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + .5);
  return geometry;
}

function createFinishes(theme: GalleryTheme, roomName?: string) {
  const finish = (canvas: HTMLCanvasElement) => {
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return new MeshBasicMaterial({ map, toneMapped: false });
  };
  const arch = archGeometry(theme.motif);
  const skylight = finish(drawSkylight(theme)), panel = finish(drawFrieze(theme)), sign = finish(drawRotundaSign(theme, roomName));
  return { arch, skylight, panel, sign, dispose() {
    arch.dispose();
    for (const material of [skylight, panel, sign]) { material.map?.dispose(); material.dispose(); }
  } };
}

function radial(count: number, radius: number, y: number, size: Vector3Tuple): Placement[] {
  return Array.from({ length: count }, (_, i) => {
    const yaw = i * Math.PI * 2 / count;
    return { yaw, position: [Math.sin(yaw) * radius, y, Math.cos(yaw) * radius], size };
  });
}

function CeilingOculus({ skylight }: { skylight: Material }) {
  const { theme, walnut, bronze, charcoal, stone, glow } = useGallerySurfaces();
  const space = theme.motif === 'orbit', hangar = theme.motif === 'wing';
  const ribs = space ? radial(36, 6.35, H - .61, [.94, .38, 2.64])
    : hangar ? radial(48, 6.4, H - .62, [.12, .56, 2.92])
      : radial(88, 6.45, H - .58, [.25, .35, 2.85]);
  return <group name="Ceiling oculus" position={[0, H, CZ]}>
    <mesh position={[0, -.02, 0]} rotation={[HALF_PI, 0, 0]} material={skylight}><circleGeometry args={[5, 96]} /></mesh>
    <mesh position={[0, -.44, 0]} rotation={[HALF_PI, 0, 0]} material={charcoal}><ringGeometry args={[4.9, 8.55, 96]} /></mesh>
    <mesh position={[0, -.4, 0]} material={bronze}><cylinderGeometry args={[5, 4.9, .77, 96, 1, true]} /></mesh>
    <group position={[0, -H, 0]}>
      <Instances placements={ribs} material={space ? stone : hangar ? bronze : walnut} />
      <Instances placements={radial(32, 8.22, H - .91, [.115, .04, .115])} material={glow} />
      <Instances placements={[4.86, 7.98, 8.5].map((r, i) => ({ position: [0, H - .8 - i * .04, 0], size: [r, 1, r] }))}
        material={space ? glow : bronze}><cylinderGeometry args={[1, 1, .13, 96, 1, true]} /></Instances>
    </group>
    <mesh position={[0, -.86, 0]} rotation={[HALF_PI, 0, 0]} material={stone}><ringGeometry args={[7.96, 8.5, 96]} /></mesh>
    <mesh position={[0, -.895, 0]} rotation={[HALF_PI, 0, 0]} material={glow}><ringGeometry args={[8.4, 8.46, 96]} /></mesh>
  </group>;
}

/** Repeated architectural profiles are batched per finish, including the return walls. */
function wallDetails(theme: GalleryTheme) {
  const columns: Placement[] = [], trims: Placement[] = [], coves: Placement[] = [];
  const millwork: Placement[] = [], frames: Placement[] = [], panels: Placement[] = [];
  const skirting: Placement[] = [], cornice: Placement[] = [], niches: Placement[] = [];
  const modern = theme.motif === 'wing' || theme.motif === 'orbit';
  const imperial = theme.motif === 'imperial';
  const wall = (yaw: number, half: number, distance: number, bays: number[], posts: number[]) => {
    const part = (x: number, y: number, inset: number, w: number, h: number, d: number): Placement => ({
      yaw, size: [w, h, d], position: [x * Math.cos(yaw) + (inset - distance) * Math.sin(yaw), y,
        -x * Math.sin(yaw) + (inset - distance) * Math.cos(yaw)],
    });
    skirting.push(part(0, .2, .14, half * 2, .4, .28));
    cornice.push(part(0, H - .88, .39, half * 2, .7, .77));
    millwork.push(part(0, H - 1.28, .17, half * 2, .16, .34));
    coves.push(part(0, .4, .16, half * 2, .026, .3), part(0, H - 1.24, .42, half * 2, .052, .78));
    for (const x of posts) {
      const w = theme.motif === 'relief' ? .91 : .68;
      columns.push(part(x, 3.5, .16, w, 6.3, .32));
      trims.push(part(x, .56, .19, w + .14, .18, .38), part(x, 6.49, .19, w + .15, .12, .38));
      for (const sign of SIDES) trims.push(part(x + sign * (w / 2 - .05), 3.5, .33, .038, 5.9, .032));
      if (imperial) for (const y of [6, 6.22]) millwork.push(part(x, y, .185, w + (y - 5.8) * 2.8, .15, .37));
      if (modern) coves.push(part(x, 3.5, .33, .045, 5.58, .028));
      else for (let i = -2; i <= 2; i++) millwork.push(part(x + i * .09, 3.48, .33, .04, 5.62, .055));
    }
    for (const x of bays) {
      const r = yaw === 0 && Math.abs(x) > 9 ? 1.23 : 1.83;
      frames.push(part(x, .42, .08, r, 5.95, 1));
      const plain = Math.abs(x) > 9 || (Math.abs(yaw) === HALF_PI && Math.abs(x) === 3);
      (plain ? niches : panels).push(part(x, .42, .096, r - .065, 5.86, 1));
      if (plain) {
        trims.push(part(x, 3.8, .16, .32, 2.46, .11));
        coves.push(part(x, 3.8, .22, .16, 2.23, .08));
      }
      if (modern) trims.push(part(x, 6.41, .18, r * 1.65, .075, .22));
    }
  };
  wall(0, X, Z, [-10.3, -6.4, 6.4, 10.3], [-8.75, -4, 4, 8.75]);
  wall(Math.PI, X, Z, [-7, 0, 7], [-10, -3.5, 3.5, 10]);
  for (const side of SIDES) wall(side * HALF_PI, Z, X, [-9, -3, 3, 9], [-12, -6, 0, 6, 12]);
  return { columns, trims, coves, millwork, frames, panels, niches, skirting, cornice, modern };
}

const JOINTS: Placement[] = [
  ...Array.from({ length: 11 }, (_, i): Placement => ({ position: [i * 2 - 10, .001, 0], size: [.009, .002, depth] })),
  ...Array.from({ length: 12 }, (_, i): Placement => ({ position: [0, .001, i * 2 - 11], size: [width, .002, .009] })),
];

export const RotundaArchitecture = memo(function RotundaArchitecture({ roomName, hasHeroHalo = true }: { roomName?: string; hasHeroHalo?: boolean }) {
  const { theme, plaster, stone, bronze, walnut, charcoal, grout, glow } = useGallerySurfaces();
  const invalidate = useThree(state => state.invalidate);
  const [surfaces, setSurfaces] = useState<ReturnType<typeof createFinishes> | null>(null);
  useLayoutEffect(() => {
    const next = createFinishes(theme, roomName); setSurfaces(next); invalidate();
    return () => next.dispose();
  }, [theme, roomName, invalidate]);
  const walls = useMemo(() => wallDetails(theme), [theme]);
  if (!surfaces) return null;
  return <group name="Rotunda architecture">
    <mesh position={[0, H + .12, 0]} material={plaster}><boxGeometry args={[width + .4, .24, depth + .4]} /></mesh>
    <CeilingOculus skylight={surfaces.skylight} />
    <group name="Wall bays">
      <Instances placements={walls.frames} material={bronze}><primitive object={surfaces.arch} attach="geometry" /></Instances>
      <Instances placements={walls.panels} material={surfaces.panel}><primitive object={surfaces.arch} attach="geometry" /></Instances>
      <Instances placements={walls.niches} material={walls.modern ? charcoal : walnut}><primitive object={surfaces.arch} attach="geometry" /></Instances>
      <Instances placements={walls.columns} material={stone} />
      <Instances placements={walls.trims} material={bronze} />
      <Instances placements={walls.millwork} material={walnut} />
      <Instances placements={walls.skirting} material={charcoal} />
      <Instances placements={walls.cornice} material={theme.motif === 'imperial' ? walnut : stone} />
      <Instances placements={walls.coves} material={glow} />
    </group>
    <group name="Gallery friezes">
      <mesh position={[0, 3.5, -Z + .06]} material={surfaces.sign}><planeGeometry args={[7.46, 6.4]} /></mesh>
    </group>
    <group name="Floor inlay" userData={{ xrIgnore: true }}>
      <Instances placements={JOINTS} material={grout} />
      {hasHeroHalo && <group position={[0, .005, CZ]} rotation={[-HALF_PI, 0, 0]}>
        <mesh material={bronze}><ringGeometry args={[2.31, 2.45, 96]} /></mesh>
        <mesh material={glow}><ringGeometry args={[2.46, 2.51, 96]} /></mesh>
        <mesh material={bronze}><ringGeometry args={[3.27, 3.3, 96]} /></mesh>
      </group>}
    </group>
  </group>;
});
