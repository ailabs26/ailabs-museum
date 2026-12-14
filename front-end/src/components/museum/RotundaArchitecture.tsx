import { memo, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, Euler, Matrix4, MeshBasicMaterial, Shape, ShapeGeometry, SRGBColorSpace, Vector3,
  type InstancedMesh, type Material, type Vector3Tuple } from 'three';
import { MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import { GALLERY_PLINTHS } from '@/helpers/gallerySlots';
import type { GalleryTheme } from '@/helpers/galleryTheme';
import { drawFrieze, drawRotundaSign, drawSkylight } from '@/helpers/rotundaTextures';
import { useGallerySurfaces } from './GallerySurfaces';

type Placement = { position: Vector3Tuple; yaw?: number; roll?: number; size?: Vector3Tuple };
const { width, depth, height: H } = MUSEUM_ROOM_SIZE;
const X = width / 2, Z = depth / 2, HALF_PI = Math.PI / 2;
const [, , CZ] = GALLERY_PLINTHS[0].position;
const SIDES = [-1, 1];

function Instances({ placements, material, children }: { placements: Placement[]; material: Material; children?: ReactNode }) {
  const meshRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = meshRef.current!;
    const matrix = new Matrix4(), euler = new Euler(), scale = new Vector3();
    placements.forEach(({ position, yaw = 0, roll = 0, size = [1, 1, 1] }, i) => {
      matrix.makeRotationFromEuler(euler.set(0, yaw, roll)).scale(scale.set(...size)).setPosition(...position);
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
  const ribs = space ? radial(48, 8.8, H - .61, [.86, .38, 4.4])
    : hangar ? radial(64, 8.8, H - .62, [.14, .62, 4.5])
      : radial(104, 8.8, H - .58, [.24, .38, 4.38]);
  return <group name="Ceiling oculus" position={[0, H, CZ]}>
    <mesh position={[0, -.02, 0]} rotation={[HALF_PI, 0, 0]} material={skylight}><circleGeometry args={[6.5, 96]} /></mesh>
    <mesh position={[0, -.44, 0]} rotation={[HALF_PI, 0, 0]} material={charcoal}><ringGeometry args={[6.4, 11.8, 96]} /></mesh>
    <mesh position={[0, -.4, 0]} material={bronze}><cylinderGeometry args={[6.5, 6.4, .77, 96, 1, true]} /></mesh>
    <group position={[0, -H, 0]}>
      <Instances placements={ribs} material={space ? stone : hangar ? bronze : walnut} />
      <Instances placements={radial(48, 11.36, H - .91, [.115, .04, .115])} material={glow} />
      <Instances placements={[6.38, 11.08, 11.78].map((r, i) => ({ position: [0, H - .8 - i * .04, 0], size: [r, 1, r] }))}
        material={space ? glow : bronze}><cylinderGeometry args={[1, 1, .13, 96, 1, true]} /></Instances>
    </group>
    <mesh position={[0, -.86, 0]} rotation={[HALF_PI, 0, 0]} material={stone}><ringGeometry args={[11.06, 11.78, 96]} /></mesh>
    <mesh position={[0, -.895, 0]} rotation={[HALF_PI, 0, 0]} material={glow}><ringGeometry args={[11.62, 11.7, 96]} /></mesh>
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
    const shaft = H - 2.2;
    const top = shaft + .38;
    for (const x of posts) {
      const w = theme.motif === 'relief' ? 1.28 : modern ? .74 : .96;
      columns.push(part(x, shaft / 2 + .38, .16, w, shaft, .32));
      trims.push(part(x, .62, .19, w + .14, .22, .38), part(x, top, .19, w + .15, .15, .38));
      for (const sign of SIDES) trims.push(part(x + sign * (w / 2 - .05), top / 2, .33, .045, shaft - .82, .032));
      if (imperial) for (const offset of [.38, .72, 1.06]) millwork.push(part(x, top - offset, .185, w + 2 - offset * 1.6, .22, .37));
      if (modern) coves.push(part(x, top / 2, .33, .042, shaft - 1.3, .028));
      else for (let i = -2; i <= 2; i++) millwork.push(part(x + i * .14, top / 2, .33, .065, shaft - 1.2, .055));
    }
    for (const x of bays) {
      const r = Math.abs(x) > 11 && !yaw ? 1.95 : 2.78;
      frames.push(part(x, .42, .08, r, shaft - .18, 1));
      const plain = Math.abs(x) > 11 || (Math.abs(yaw) === HALF_PI && Math.abs(x) < 6);
      (plain ? niches : panels).push(part(x, .46, .096, r - .065, shaft - .32, 1));
      if (plain) {
        for (const side of SIDES) {
          trims.push(part(x + side * (r - .4), 4.1, .16, .18, 6.3, .11));
          coves.push(part(x + side * (r - .4), 4.1, .22, .055, 6.15, .08));
        }
      }
      if (modern) trims.push(part(x, top - .1, .18, r * 1.65, .075, .22));
    }
    // Deep shadow line and a second, inset light shelf below the capital.
    trims.push(part(0, top + .14, .31, half * 2, .12, .58));
    coves.push(part(0, top + .22, .3, half * 2, .045, .52));
  };
  wall(0, X, Z, [-14.4, -8.55, 8.55, 14.4], [-11.95, -5, 5, 11.95]);
  wall(Math.PI, X, Z, [-11.25, -4, 4, 11.25], [-15, -7.5, 0, 7.5, 15]);
  for (const side of SIDES) wall(side * HALF_PI, Z, X, [-12.6, -4.2, 4.2, 12.6], [-16.8, -8.4, 0, 8.4, 16.8]);
  // Span the clerestory outside the circular opening. Batch by existing finish.
  for (const side of SIDES) {
    if (theme.motif === 'wing') {
      for (const z of [-14, -7, 0, 7, 14]) {
        const inner = Math.sqrt(Math.max(0, 11.75 ** 2 - (z - CZ) ** 2));
        const span = X - inner, count = Math.ceil(span), step = span / count;
        for (const y of [H - 1.18, H - .22]) trims.push({ position: [side * (X - span / 2), y, z], size: [span, .14, .2] });
        for (let i = 0; i < count; i++) columns.push({ position: [side * (inner + (i + .5) * step), H - .7, z],
          roll: (i % 2 ? 1 : -1) * Math.atan2(.96, step), size: [Math.hypot(step, .96), .11, .14] });
      }
    } else {
      const count = imperial ? 24 : 8;
      for (let i = 0; i < count; i++) millwork.push({ position: [side * (11.92 + i * 5.45 / count), H - .31, 0],
        size: [imperial ? .15 : .22, .52, depth] });
    }
    for (const x of [12.15, 16.4]) {
      trims.push({ position: [side * x, H - .75, 0], size: [.16, .34, depth] });
      for (let z = -15; z <= 15; z += 3) {
        skirting.push({ position: [side * x, H - 1, z], size: [.23, .36, .23] });
        coves.push({ position: [side * x, H - 1.19, z], size: [.18, .03, .18] });
      }
    }
  }
  return { columns, trims, coves, millwork, frames, panels, niches, skirting, cornice, modern };
}

const JOINTS: Placement[] = [
  ...Array.from({ length: 17 }, (_, i): Placement => ({ position: [i * 2 - 16, .001, 0], size: [.009, .002, depth] })),
  ...Array.from({ length: 17 }, (_, i): Placement => ({ position: [0, .001, i * 2 - 16], size: [width, .002, .009] })),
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
      <mesh position={[0, 4.75, -Z + .06]} material={surfaces.sign}><planeGeometry args={[8.9, 8.65]} /></mesh>
    </group>
    <group name="Floor inlay" userData={{ xrIgnore: true }}>
      <Instances placements={JOINTS} material={grout} />
      {hasHeroHalo && <group position={[0, .005, CZ]} rotation={[-HALF_PI, 0, 0]}>
        <mesh material={bronze}><ringGeometry args={[2.93, 3.05, 96]} /></mesh>
        <mesh material={glow}><ringGeometry args={[3.06, 3.11, 96]} /></mesh>
        <mesh material={bronze}><ringGeometry args={[3.86, 3.89, 96]} /></mesh>
      </group>}
    </group>
  </group>;
});
