import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import type { GalleryTheme } from './galleryTheme';

// Metro has to see each asset at bundle time.
const assets = {
  'aura-frieze': require('../../../assets/gallery/aura-frieze.jpg') as number,
  'aura-skylight': require('../../../assets/gallery/aura-skylight.jpg') as number,
  'aura-wall': require('../../../assets/gallery/aura-wall.jpg') as number,
  'collection-wall': require('../../../assets/gallery/collection-wall.jpg') as number,
  'contact-shadow': require('../../../assets/gallery/contact-shadow.png') as number,
  'imperial-frieze': require('../../../assets/gallery/imperial-frieze.jpg') as number,
  'imperial-skylight': require('../../../assets/gallery/imperial-skylight.jpg') as number,
  'imperial-wall': require('../../../assets/gallery/imperial-wall.jpg') as number,
  'limestone-color': require('../../../assets/gallery/limestone-color.png') as number,
  'limestone-normal': require('../../../assets/gallery/limestone-normal.png') as number,
  'limestone-roughness': require('../../../assets/gallery/limestone-roughness.png') as number,
  'lotus-skylight': require('../../../assets/gallery/lotus-skylight.jpg') as number,
  'lotus-wall': require('../../../assets/gallery/lotus-wall.jpg') as number,
  'orbit-frieze': require('../../../assets/gallery/orbit-frieze.jpg') as number,
  'orbit-skylight': require('../../../assets/gallery/orbit-skylight.jpg') as number,
  'orbit-wall': require('../../../assets/gallery/orbit-wall.jpg') as number,
  'plaster-color': require('../../../assets/gallery/plaster-color.png') as number,
  'plaster-normal': require('../../../assets/gallery/plaster-normal.png') as number,
  'relief-frieze': require('../../../assets/gallery/relief-frieze.jpg') as number,
  'relief-skylight': require('../../../assets/gallery/relief-skylight.jpg') as number,
  'relief-wall': require('../../../assets/gallery/relief-wall.jpg') as number,
  'walnut-color': require('../../../assets/gallery/walnut-color.png') as number,
  'walnut-normal': require('../../../assets/gallery/walnut-normal.png') as number,
  'wing-frieze': require('../../../assets/gallery/wing-frieze.jpg') as number,
  'wing-skylight': require('../../../assets/gallery/wing-skylight.jpg') as number,
  'wing-wall': require('../../../assets/gallery/wing-wall.jpg') as number,
};

export type GalleryAsset = keyof typeof assets;

export function galleryAsset(name: GalleryAsset): string {
  const moduleId = assets[name];
  // R3F Native patches TextureLoader to resolve Metro module IDs, but only off the web.
  // react-native-web has no Image.resolveAssetSource, so the web needs the URL from Expo Asset.
  return Platform.OS === 'web' ? Asset.fromModule(moduleId).uri : moduleId as unknown as string;
}

export function wallAsset(motif: GalleryTheme['motif'], slug?: string): GalleryAsset {
  return slug === 'bo-suu-tap-glb' ? 'collection-wall' : `${motif}-wall`;
}
