import { MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import type { MuseumQuality } from './museumQuality';
import { GALLERY_PLINTHS } from './gallerySlots';

type Point = [number, number, number];
export interface GallerySpot { id: string; position: Point; target: Point; color: string; intensity: number; angle: number; penumbra: number; distance: number }
export interface GalleryAccent { id: string; position: Point; color: string; intensity: number; distance: number }

/**
 * Light rig «Heritage Warm» của Gallery Template: mọi thông số ánh sáng nằm ở đây, không rải magic number.
 * Giá trị được chỉnh bằng ảnh chụp dưới ACES + sRGB của renderer hiện tại; đổi tone mapping/texture thì phải chỉnh lại.
 * Chỉ `key` đổ bóng. Đèn màu (jade/xanh lam) chỉ hắt tường phụ, không chiếu vào hiện vật.
 */
export const GALLERY_LIGHTING_PRESET = {
  environmentIntensity: .34,
  ambient: { color: '#f4f1e8', intensity: .1 },
  hemisphere: { sky: '#f6efe2', ground: '#7d7362', intensity: .48 },
  key: { color: '#ffe8cc', intensity: 1.08, position: [-10, 24, 14] as Point },
  hero: { color: '#ffe8cc', intensity: 340, angle: .45, penumbra: .86, distance: 21 },
  slot: { color: '#ffe8cc', intensity: 220, angle: .42, penumbra: .94, distance: 20 },
  /** Tier thấp: một đèn rộng cho mỗi cặp bục cạnh thay vì bốn đèn riêng. */
  side: { color: '#ffe8cc', intensity: 272, angle: .96, penumbra: .9, distance: 25 },
  accents: [
    { id: 'jade', position: [-15.9, 5.2, -8], color: '#3d9a87', intensity: 42, distance: 9 },
    { id: 'midnight-blue', position: [15.9, 5.2, -8], color: '#486a87', intensity: 42, distance: 9 },
  ] as GalleryAccent[],
} as const;

const SPOT_HEIGHT = MUSEUM_ROOM_SIZE.height - .84;
/** Đèn chiếu treo trong trần, không sát tường trước/sau. */
const SPOT_Z_LIMIT = MUSEUM_ROOM_SIZE.depth / 2 - .8;
/** Điểm cần chiếu sáng: tâm bục (phòng theo template) hoặc vị trí thật của hiện vật (phòng legacy). */
export interface GalleryLightTarget { id: string; position: readonly [number, number, number]; isHero: boolean; targetY?: number }

/** Bục của Gallery Template là điểm chiếu mặc định. */
export const GALLERY_SLOT_TARGETS: readonly GalleryLightTarget[] = GALLERY_PLINTHS.map(slot =>
  ({ id: slot.id, position: slot.position, isHero: slot.plinthKind === 'hero' }));

function aimAt({ id, position: [x, y, z], isHero, targetY = y + 1.5 }: GalleryLightTarget): GallerySpot {
  // Đèn đặt lệch về phía lối vào và tâm phòng: mặt hiện vật hướng ra khách được chiếu, không ngược sáng.
  const spotZ = Math.max(-SPOT_Z_LIMIT, Math.min(SPOT_Z_LIMIT, z + 2.2));
  const preset = GALLERY_LIGHTING_PRESET[isHero ? 'hero' : 'slot'];
  return { ...preset, id, position: [x * .78, SPOT_HEIGHT, spotZ], target: [x, targetY, z],
    intensity: targetY > 4 ? preset.intensity * .36 : preset.intensity };
}

/** Tier thấp hoặc quá nhiều hiện vật: một đèn trung tâm + hai đèn rộng cho hai dãy bên, không tăng theo số hiện vật. */
function broadSpots(): GallerySpot[] {
  return [aimAt(GALLERY_SLOT_TARGETS[0]),
    ...[-1, 1].map((side): GallerySpot => ({ id: side < 0 ? 'left' : 'right', position: [side * 5.5, SPOT_HEIGHT, -.3], target: [side * 8, 1.8, -2.5], ...GALLERY_LIGHTING_PRESET.side }))];
}

/**
 * Đèn chiếu hiện vật theo tier: tối đa 5 đèn, không phụ thuộc số hiện vật của CMS.
 * Phòng legacy truyền vị trí hiện vật thật; trên 5 điểm thì dùng bộ đèn rộng.
 */
export function getGallerySpots(tier: MuseumQuality['tier'], targets: readonly GalleryLightTarget[] = GALLERY_SLOT_TARGETS): GallerySpot[] {
  const focal = targets.find(target => target.isHero && target.targetY !== undefined);
  if (focal && (tier === 'low' || targets.length > GALLERY_PLINTHS.length)) {
    const secondary = targets.filter(t => t !== focal && t.targetY !== undefined)
      .sort((a, b) => b.targetY! - a.targetY! || a.id.localeCompare(b.id)).slice(0, 2);
    return [aimAt(focal), ...broadSpots().slice(1), ...(tier === 'low' ? [] : secondary.map(aimAt))];
  }
  return tier === 'low' || targets.length > GALLERY_PLINTHS.length ? broadSpots() : targets.map(aimAt);
}

/** Khoảng cách tối thiểu từ đèn hắt màu tới hiện vật: màu chỉ nhuộm tường, không nhuộm hiện vật. */
export const ACCENT_CLEARANCE = 1.8;

/** Wall-wash màu là lớp phụ: bỏ ở tier thấp và bỏ đèn nào đứng gần hiện vật (tường vẫn có dải nhuộm tĩnh). */
export function getGalleryAccents(tier: MuseumQuality['tier'], targets: readonly GalleryLightTarget[] = GALLERY_SLOT_TARGETS): readonly GalleryAccent[] {
  if (tier === 'low') return [];
  return GALLERY_LIGHTING_PRESET.accents.filter(accent => targets.every(({ position: [x, , z] }) =>
    Math.hypot(accent.position[0] - x, accent.position[2] - z) >= ACCENT_CLEARANCE));
}
