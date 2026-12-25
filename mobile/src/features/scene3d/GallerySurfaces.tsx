import { galleryAsset, wallAsset, type GalleryAsset } from './galleryAssets';
import type { GalleryTheme } from './galleryTheme';
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { useThree } from '@react-three/fiber/native';
import { DoubleSide, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, type Texture } from 'three';

interface GalleryMaterials {
  theme: GalleryTheme;
  stone: MeshStandardMaterial; plaster: MeshStandardMaterial; walnut: MeshStandardMaterial;
  bronze: MeshStandardMaterial; charcoal: MeshStandardMaterial; grout: MeshStandardMaterial; contact: Texture;
  /** Dải sáng emissive tĩnh (cove, chân bục): không phải nguồn sáng runtime. */
  glow: MeshBasicMaterial;
  /** Sàn đá mài của Gallery Template: cùng texture limestone, tông trầm và bóng vừa phải. */
  floor: MeshStandardMaterial;
  skylight: MeshBasicMaterial;
  panel: MeshBasicMaterial | null;
  wall: MeshBasicMaterial;
  signOnly: boolean;
  dispose: () => void;
}
const GallerySurfaceContext = createContext<GalleryMaterials | null>(null);

/** Committed room owner: no global cache and no shared model-material mutations. */
export function GallerySurfaces({ theme, slug, children, anisotropy = 4, detailed = true }: {
  theme: GalleryTheme; slug?: string; children: ReactNode; anisotropy?: number;
  /** Tắt ở tier thấp: bỏ normal/roughness map để shader nhẹ hơn. */
  detailed?: boolean;
}) {
  const { gl, invalidate } = useThree();
  const [materials, setMaterials] = useState<GalleryMaterials | null>(null);
  const atlas = wallAsset(theme.motif, slug);
  useLayoutEffect(() => {
    let isDisposed = false, isCommitted = false;
    let pending = 1; // Held by this effect until every load has been requested.
    const textures: Texture[] = [];
    const loader = new TextureLoader();
    const stone = new MeshStandardMaterial({ name: 'Gallery limestone', color: theme.stone, roughness: .71, normalScale: new Vector2(.22, .22) });
    const plaster = new MeshStandardMaterial({ name: 'Gallery lime plaster', color: theme.wall, roughness: .86, normalScale: new Vector2(.18, .18) });
    const walnut = new MeshStandardMaterial({ name: 'Gallery walnut', color: theme.motif === 'imperial' ? '#ffccb1' : '#c6ab94', roughness: .48, normalScale: new Vector2(.12, .12) });
    const bronze = new MeshStandardMaterial({ name: 'Gallery brushed bronze', color: theme.metal, metalness: .78, roughness: .33, side: DoubleSide });
    const charcoal = new MeshStandardMaterial({ name: 'Gallery charcoal stone', color: '#232830', roughness: .62 });
    const grout = new MeshStandardMaterial({ name: 'Gallery stone joints', color: theme.panel, roughness: .95 });
    const floor = new MeshStandardMaterial({ name: 'Gallery honed floor', color: theme.floor, vertexColors: true, metalness: .11, roughness: .35, normalScale: new Vector2(.28, .28) });
    const glow = new MeshBasicMaterial({ name: 'Gallery amber cove', color: theme.accent, toneMapped: false, side: DoubleSide });
    const skylight = new MeshBasicMaterial({ color: theme.light, toneMapped: false });
    const panel = theme.motif === 'lotus' ? null : new MeshBasicMaterial({ color: theme.panel, toneMapped: false });
    const wall = new MeshBasicMaterial({ color: theme.panel, toneMapped: false });
    const dispose = () => {
      textures.forEach(texture => texture.dispose());
      [stone, plaster, walnut, bronze, charcoal, grout, glow, floor, skylight, wall, panel].forEach(material => material?.dispose());
    };
    // Every map changes the shader, and Expo GL compiles on the JS thread. Mount the room once
    // all maps have settled so each program is built once instead of once per arriving image.
    const settle = () => {
      pending -= 1;
      if (pending > 0 || isDisposed) return;
      isCommitted = true;
      setMaterials({ theme, stone, plaster, walnut, bronze, charcoal, grout, contact, glow, floor,
        skylight, panel, wall, signOnly: atlas === 'lotus-wall' || atlas === 'aura-wall', dispose });
      invalidate();
    };
    const load = (name: GalleryAsset, target: MeshStandardMaterial | MeshStandardMaterial[] | MeshBasicMaterial | null, channel: 'map' | 'normalMap' | 'roughnessMap' = 'map', repeat = 1) => {
      const materials = !target ? [] : Array.isArray(target) ? target : [target];
      pending += 1;
      const texture = loader.load(galleryAsset(name), texture => {
        if (isDisposed) { texture.dispose(); return; }
        for (const material of materials) {
          if (material instanceof MeshBasicMaterial) {
            material.map = texture;
            material.color.set('white');
          } else {
            material[channel] = texture;
          }
        }
        settle();
      }, undefined, settle); // Flat PBR finishes remain readable if a local image fails.
      texture.name = name;
      if (repeat > 1) texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.repeat.set(repeat, repeat);
      texture.anisotropy = Math.min(anisotropy, gl.capabilities.getMaxAnisotropy());
      if (channel === 'map' && target) texture.colorSpace = SRGBColorSpace;
      textures.push(texture);
      return texture;
    };
    load('limestone-color', [stone, floor], 'map', 6);
    load('plaster-color', plaster, 'map', 4);
    load('walnut-color', walnut, 'map', 2);
    if (detailed) {
      load('limestone-normal', [stone, floor], 'normalMap', 6);
      load('limestone-roughness', [stone, floor], 'roughnessMap', 6);
      load('plaster-normal', plaster, 'normalMap', 4);
      load('walnut-normal', walnut, 'normalMap', 2);
    }
    const contact = load('contact-shadow', null);
    load(`${theme.motif}-skylight`, skylight);
    if (theme.motif !== 'lotus') load(`${theme.motif}-frieze`, panel);
    load(atlas, wall);
    settle();
    return () => {
      isDisposed = true;
      if (!isCommitted) dispose();
    };
  }, [gl, invalidate, anisotropy, detailed, theme, atlas]);
  // The previous set stays on screen until its replacement commits.
  useLayoutEffect(() => () => materials?.dispose(), [materials]);
  return materials && <GallerySurfaceContext.Provider value={materials}>{children}</GallerySurfaceContext.Provider>;
}

export function useGallerySurfaces() {
  const surfaces = useContext(GallerySurfaceContext);
  if (!surfaces) throw new Error('Gallery surfaces require a committed room owner');
  return surfaces;
}
