import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from '@/interfaces/museumScene';
import { CRADLE_DEPTH, physicalFootprint } from './museumNavigation';
import { ARTIFACT_BASE_Y } from './artifactHotspots';

/**
 * Vùng trống bên trong vỏ Rotunda (mét, gốc tại tâm phòng). Trang trí không có collider, nên mọi chi tiết phải nằm
 * ngoài vùng này; e2e `museum-gallery-slots.spec.ts` đo hình học thật của scene để chứng minh.
 * - Dưới `wallTrimTopY`: trang trí chỉ bám tường, mặt trong ở |x| ≥ `sideWallX`, |z| ≥ `endWallZ`.
 * - Từ `wallTrimTopY` tới `ceilingY`: phào trần nhô sâu hơn, tới |x| ≥ `upperSideWallX`, |z| ≥ `upperEndWallZ`.
 * - Từ `ceilingY` trở lên: vòng trần, giếng trời, nan gỗ.
 * Decal sát sàn (dày ≤ 1 cm: hoạ tiết, quầng sáng) không chiếm chỗ.
 */
export const ROTUNDA_CLEARANCE = {
  sideWallX: MUSEUM_ROOM_SIZE.width / 2 - .4, endWallZ: MUSEUM_ROOM_SIZE.depth / 2 - .4, wallTrimTopY: MUSEUM_ROOM_SIZE.height - 2,
  upperSideWallX: MUSEUM_ROOM_SIZE.width / 2 - .9, upperEndWallZ: MUSEUM_ROOM_SIZE.depth / 2 - .9,
  ceilingY: MUSEUM_ROOM_SIZE.height - 1.35,
  floorDecalTopY: 0.011,
} as const;

/** Khối vật lý của một hiện vật đặt ở tọa độ tự do: bục + mô hình/khối tạm (không tính nhãn, hotspot, decal). */
export function getDisplayPhysicalBounds(display: Pick<MuseumDisplay, 'position' | 'shape' | 'model' | 'presentation'>) {
  const [x, y, z] = display.position;
  const { baseY = ARTIFACT_BASE_Y, scale = 1 } = display.presentation ?? {};
  const half = physicalFootprint(display);
  const p = display.presentation;
  const top = display.model ? baseY + (p?.size?.[1] ?? 2.2 * scale) : baseY + (display.shape === 'torus' ? 2 : 1.28);
  return { minX: x - half.x, maxX: x + half.x, minZ: z - half.z, maxZ: z + half.z,
    minY: p?.mode === 'suspended' ? y + baseY - CRADLE_DEPTH : y, maxY: y + top };
}

/** Khối vật lý có nằm trọn trong vùng trống của vỏ Rotunda không. */
export function fitsRotundaClearance(bounds: ReturnType<typeof getDisplayPhysicalBounds>): boolean {
  const c = ROTUNDA_CLEARANCE;
  const [side, end] = bounds.maxY > c.wallTrimTopY ? [c.upperSideWallX, c.upperEndWallZ] : [c.sideWallX, c.endWallZ];
  return bounds.maxY <= c.ceilingY && Math.max(Math.abs(bounds.minX), Math.abs(bounds.maxX)) <= side
    && Math.max(Math.abs(bounds.minZ), Math.abs(bounds.maxZ)) <= end;
}
