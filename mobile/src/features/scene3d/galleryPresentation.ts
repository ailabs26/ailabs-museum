import { ARTIFACT_BASE_Y, type ExhibitPresentation, type MuseumDisplay } from './museumTypes';
import { GALLERY_SLOTS, resolveGalleryLayout, type GallerySlotDefinition, type GallerySlotId } from './gallerySlots';
import { curateDisplay } from './galleryCollection';
import { getPlinthRadius, walkingFootprints } from './galleryFootprint';

/** Presentation only. S01 has a low dais, the four satellite plinths are higher. */
const CENTRES: Record<GallerySlotId, GallerySlotDefinition['position']> = {
  S01: [0, 0, -1.6], S02: [-7.8, 0, -9.4], S03: [8.4, 0, -7.2],
  S04: [-9.1, 0, 2.5], S05: [7.6, 0, 4.4],
};
export const GALLERY_PLINTHS: readonly GallerySlotDefinition[] = GALLERY_SLOTS.map(slot => ({
  ...slot, position: CENTRES[slot.id], footprintRadius: slot.plinthKind === 'hero' ? 2.72 : 2.2,
}));

export function getSlotPresentation(slot: GallerySlotDefinition, exhibit?: MuseumDisplay | null): ExhibitPresentation {
  const hero = slot.plinthKind === 'hero';
  return {
    slotId: slot.id, scale: exhibit?.model ? (hero ? 2.1 : 1.7) : 1,
    baseY: exhibit && !exhibit.model ? ARTIFACT_BASE_Y : hero ? .48 : .72,
    footprintRadius: slot.footprintRadius,
  };
}

/** Resolve once in API space, then project in displayOrder. No inverse matching of world coordinates. */
export function presentGallery(source: readonly MuseumDisplay[], slug = '') {
  const layout = resolveGalleryLayout(source);
  if (layout.mode === 'legacy') {
    // Keep unreviewed assets on the existing legacy supports in authored space.
    const legacy = (item: MuseumDisplay): MuseumDisplay => ({ ...item, presentation: {
      footprintRadius: getPlinthRadius(item), baseY: item.model ? .72 : ARTIFACT_BASE_Y, scale: item.model ? 1.32 : 1,
    } });
    const displays = source.map(item => curateDisplay(item, slug) ?? legacy(item));
    // A changed asset returns to its authored position. Never place a reviewed mount on top of it.
    const reviewed = displays.filter(d => d.presentation?.mode);
    if (reviewed.length && reviewed.length < displays.length) {
      const mounts = walkingFootprints(reviewed);
      const fallback = walkingFootprints(displays.filter(d => !d.presentation?.mode));
      if (mounts.some(a => fallback.some(b => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ))) {
        return { ...layout, displays: source.map(legacy) };
      }
    }
    return { ...layout, displays };
  }
  const byId = new Map<string, MuseumDisplay>();
  const slots = layout.slots.map(({ exhibit }, index) => {
    const slot = GALLERY_PLINTHS[index]!;
    if (!exhibit) return { slot, exhibit: null };
    const projected: MuseumDisplay = { ...exhibit, position: [...slot.position], presentation: getSlotPresentation(slot, exhibit) };
    byId.set(exhibit.id, projected);
    return { slot, exhibit: projected };
  });
  return { mode: layout.mode, slots, displays: source.map(item => byId.get(item.id)!) };
}

export type PresentedGallery = ReturnType<typeof presentGallery>;
