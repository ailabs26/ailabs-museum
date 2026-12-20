import { ARTIFACT_BASE_Y, EXHIBIT_PLINTH_SIZE, type ExhibitPresentation, type MuseumDisplay } from '@/interfaces/museumScene';
import { curateDisplay } from './galleryCollection';
import { getPlinthRadius, getDisplayColliders, NAVIGATION, type NavigationCollider } from './museumNavigation';
import { getDisplayPhysicalBounds } from './rotundaClearance';

export type GallerySlotId = 'S01' | 'S02' | 'S03' | 'S04' | 'S05';

export interface GallerySlotDefinition {
  id: GallerySlotId;
  /** Khóa i18n công khai; `label` là bản tiếng Việt dự phòng (và nhãn trong CMS). */
  labelKey: string;
  label: string;
  /** Mét, Y hướng lên; gốc tại tâm phòng, sàn y = 0. */
  position: readonly [number, 0, number];
  plinthKind: 'hero' | 'standard';
  /** Bán kính vật cản của bục — chưa cộng `NAVIGATION.bodyRadius`. */
  footprintRadius: number;
}

export interface ResolvedGallerySlot {
  slot: GallerySlotDefinition;
  exhibit: MuseumDisplay | null;
}

export type GalleryLegacyReason = 'unmatched-position' | 'too-many-exhibits' | 'duplicate-slot';
export type GalleryLayoutResolution =
  | { mode: 'slotted'; slots: readonly ResolvedGallerySlot[] }
  | { mode: 'legacy'; displays: readonly MuseumDisplay[]; reason: GalleryLegacyReason };

/**
 * Nguồn sự thật duy nhất của Gallery Template V1: scene, collider, minimap và CMS cùng đọc từ đây.
 * Không suy ra bục từ `displayOrder` — đó là thứ tự tour, không phải tọa độ.
 */
export const GALLERY_SLOTS: readonly GallerySlotDefinition[] = [
  { id: 'S01', labelKey: 'ui.slot.center', label: 'Bục 01 – Trung tâm', position: [0, 0, -2], plinthKind: 'hero', footprintRadius: EXHIBIT_PLINTH_SIZE.centerpieceRadius },
  { id: 'S02', labelKey: 'ui.slot.back-left', label: 'Bục 02 – Trái sau', position: [-4.3, 0, -4.2], plinthKind: 'standard', footprintRadius: EXHIBIT_PLINTH_SIZE.roundRadius },
  { id: 'S03', labelKey: 'ui.slot.back-right', label: 'Bục 03 – Phải sau', position: [4.3, 0, -4.2], plinthKind: 'standard', footprintRadius: EXHIBIT_PLINTH_SIZE.roundRadius },
  { id: 'S04', labelKey: 'ui.slot.front-left', label: 'Bục 04 – Trái trước', position: [-4.3, 0, 2.1], plinthKind: 'standard', footprintRadius: EXHIBIT_PLINTH_SIZE.roundRadius },
  { id: 'S05', labelKey: 'ui.slot.front-right', label: 'Bục 05 – Phải trước', position: [4.3, 0, 2.1], plinthKind: 'standard', footprintRadius: EXHIBIT_PLINTH_SIZE.roundRadius },
];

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
      const mounts = getDisplayColliders(reviewed);
      const fallback = getDisplayColliders(displays.filter(d => !d.presentation?.mode));
      if (mounts.some(a => fallback.some(b => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ))) {
        return { ...layout, displays: source.map(legacy) };
      }
    }
    return { ...layout, displays };
  }
  const byId = new Map<string, MuseumDisplay>();
  const slots = layout.slots.map(({ exhibit }, index) => {
    const slot = GALLERY_PLINTHS[index];
    if (!exhibit) return { slot, exhibit: null };
    const projected: MuseumDisplay = { ...exhibit, position: [...slot.position], presentation: getSlotPresentation(slot, exhibit) };
    byId.set(exhibit.id, projected);
    return { slot, exhibit: projected };
  });
  return { mode: layout.mode, slots, displays: source.map(item => byId.get(item.id)!) };
}

/** Sai số khi khớp tọa độ đã lưu với bục (mét). Không làm tròn rộng hơn để tránh nhận nhầm tọa độ tự do. */
export const GALLERY_SLOT_TOLERANCE = 0.05;

/** Bục ứng với một tọa độ XYZ, hoặc `null` nếu là tọa độ tự do (legacy). */
export function matchGallerySlot(position: readonly [number, number, number]): GallerySlotDefinition | null {
  const [x, y, z] = position;
  if (![x, y, z].every(Number.isFinite) || Math.abs(y) > GALLERY_SLOT_TOLERANCE) return null;
  return GALLERY_SLOTS.find(slot => Math.abs(x - slot.position[0]) <= GALLERY_SLOT_TOLERANCE
    && Math.abs(z - slot.position[2]) <= GALLERY_SLOT_TOLERANCE) ?? null;
}

/**
 * Phòng rỗng hoặc mọi hiện vật khớp duy nhất một bục → `slotted` (luôn đủ 5 bục).
 * Còn lại → `legacy`: phân loại trước khi áp dụng bố cục riêng theo ID.
 */
export function resolveGalleryLayout(displays: readonly MuseumDisplay[]): GalleryLayoutResolution {
  if (displays.length > GALLERY_SLOTS.length) return { mode: 'legacy', displays, reason: 'too-many-exhibits' };
  const occupants = new Map<GallerySlotId, MuseumDisplay>();
  let hasDuplicate = false;
  for (const display of displays) {
    const slot = matchGallerySlot(display.position);
    if (!slot) return { mode: 'legacy', displays, reason: 'unmatched-position' };
    if (occupants.has(slot.id)) hasDuplicate = true;
    else occupants.set(slot.id, display);
  }
  if (hasDuplicate) return { mode: 'legacy', displays, reason: 'duplicate-slot' };
  return { mode: 'slotted', slots: GALLERY_SLOTS.map(slot => ({ slot, exhibit: occupants.get(slot.id) ?? null })) };
}

/** Đưa tọa độ đã khớp (lệch ≤ sai số) về đúng tâm bục; phòng legacy trả lại nguyên vẹn. */
export function snapDisplaysToSlots(displays: readonly MuseumDisplay[]): MuseumDisplay[] {
  const layout = resolveGalleryLayout(displays);
  if (layout.mode === 'legacy') return [...displays];
  const positions = new Map(layout.slots.flatMap(({ slot, exhibit }) => exhibit ? [[exhibit.id, slot.position] as const] : []));
  return displays.map(display => ({ ...display, position: [...positions.get(display.id)!] as [number, number, number] }));
}

/** Vật cản của bục vật lý — bục trống vẫn chắn đường. */
export function getGallerySlotColliders(slots: readonly GallerySlotDefinition[] = GALLERY_PLINTHS): NavigationCollider[] {
  return slots.map(({ position, footprintRadius }) => {
    const radius = footprintRadius + NAVIGATION.bodyRadius;
    return { minX: position[0] - radius, maxX: position[0] + radius, minZ: position[2] - radius, maxZ: position[2] + radius };
  });
}

/**
 * Vật cản theo đúng chế độ của phòng: `slotted` lấy từ 5 bục, `legacy` lấy từ hiện vật như trước.
 * `exceptId` bỏ vật cản của chính hiện vật đang được ngắm (kiểm tra tầm nhìn của tour).
 */
export function getGalleryColliders(displays: readonly MuseumDisplay[], exceptId?: string): NavigationCollider[] {
  const first = displays[0]?.presentation;
  if (first ? !first.slotId : resolveGalleryLayout(displays).mode === 'legacy') {
    return getDisplayColliders(exceptId ? displays.filter(display => display.id !== exceptId) : displays);
  }
  const except = exceptId && displays.find(display => display.id === exceptId);
  const excluded = except && (except.presentation?.slotId ?? matchGallerySlot(except.position)?.id);
  return getGallerySlotColliders(GALLERY_PLINTHS.filter(slot => slot.id !== excluded));
}

/** Manual flight uses world-space mounts. Keep the floor plan for walking routes and XR. */
export function getFlightColliders(displays: readonly MuseumDisplay[]): NavigationCollider[] {
  const radius = NAVIGATION.bodyRadius;
  const boxes = displays.filter(display => !display.isOutsideRoom).map((display): NavigationCollider => {
    const bounds = getDisplayPhysicalBounds(display);
    const suspended = display.presentation?.mode === 'suspended';
    return {
      minX: bounds.minX - radius, maxX: bounds.maxX + radius,
      minZ: bounds.minZ - radius, maxZ: bounds.maxZ + radius,
      // The suspension cables continue all the way to the rail.
      minY: suspended ? bounds.minY - radius : 0,
      maxY: suspended ? Infinity : Math.max(NAVIGATION.eyeHeight, bounds.maxY) + radius,
    };
  });
  if (!displays.length || displays[0].presentation?.slotId) {
    const empty = GALLERY_PLINTHS.filter(slot => !displays.some(display => display.presentation?.slotId === slot.id));
    for (const box of getGallerySlotColliders(empty)) {
      boxes.push({ ...box, maxY: NAVIGATION.eyeHeight + radius });
    }
  }
  return boxes;
}

/** Vị trí theo dạng payload của CMS/API. */
export interface SlotPosition { x: number; y: number; z: number }
export interface SlotOccupant { id: string; name: string }

/**
 * Bục nào của phòng đã có hiện vật (CMS). `legacyCount` đếm hiện vật ở tọa độ tự do hoặc trùng bục —
 * còn hiện vật như vậy thì phòng vẫn hiển thị theo bố cục legacy.
 */
export function getSlotOccupancy(exhibits: readonly (SlotOccupant & { position?: SlotPosition | null })[]): {
  bySlot: Map<GallerySlotId, SlotOccupant>; legacyCount: number;
} {
  const bySlot = new Map<GallerySlotId, SlotOccupant>();
  let legacyCount = 0;
  for (const { id, name, position } of exhibits) {
    const slot = position ? matchGallerySlot([Number(position.x), Number(position.y), Number(position.z)]) : null;
    if (!slot || bySlot.has(slot.id)) legacyCount++;
    else bySlot.set(slot.id, { id, name });
  }
  return { bySlot, legacyCount };
}

/** Bục trống đầu tiên theo thứ tự S01 → S05, hoặc `null` khi cả 5 bục đã có hiện vật. */
export function pickFreeSlot(occupied: ReadonlyMap<GallerySlotId, unknown>): GallerySlotDefinition | null {
  return GALLERY_SLOTS.find(slot => !occupied.has(slot.id)) ?? null;
}
