import { isNavigationSegmentSafe } from '../scene3d/museumCollision';
import type { NavigationCollider, NavigationRoom } from '../scene3d/museumNavigation';
import { MUSEUM_ROOM_SIZE } from '../scene3d/museumTypes';
import type { GallerySurfaceHit } from '../scene3d/galleryPicking';

export const VR_GAZE = {
  /** Thời gian nhìn để chọn, giống chế độ VR trên web. */
  selectSeconds: 1.5,
  /** Di chuyển chờ lâu hơn vì người xem hay nhìn xuống sàn khi chưa định đi. */
  moveSeconds: 2,
  /** Mất mục tiêu ngắn hơn mức này được coi là rung đầu. */
  graceSeconds: 0.2,
  maxTeleport: 8,
  minTeleport: 0.6,
  floorTolerance: 0.03,
  floorAnchorRadius: 0.5,
} as const;

export type VrGazeTarget =
  | { kind: 'exhibit'; key: string; exhibitId: string; hotspotId?: string }
  | { kind: 'floor'; key: string; x: number; z: number }
  | { kind: 'blocked-floor'; key: null };

/** Đổi bề mặt đang nhìn thành thứ có thể chọn; `null` khi chỉ là tường, trần hay đồ trang trí. */
export function resolveGazeTarget(
  hit: GallerySurfaceHit | undefined,
  eye: { x: number; z: number },
  colliders: readonly NavigationCollider[],
  room: NavigationRoom = MUSEUM_ROOM_SIZE,
): VrGazeTarget | null {
  if (!hit) return null;
  if (hit.target) {
    const { exhibitId, hotspotId } = hit.target;
    return { kind: 'exhibit', key: `exhibit:${exhibitId}:${hotspotId ?? ''}`, exhibitId, hotspotId };
  }
  const { x, y, z } = hit.point;
  if (Math.abs(y) > VR_GAZE.floorTolerance) return null;
  const distance = Math.hypot(x - eye.x, z - eye.z);
  if (distance < VR_GAZE.minTeleport) return null;
  const open = distance <= VR_GAZE.maxTeleport &&
    isNavigationSegmentSafe({ x: eye.x, y: eye.z }, { x, y: z }, room, colliders);
  return open ? { kind: 'floor', key: 'floor', x, z } : { kind: 'blocked-floor', key: null };
}

/** Đếm thời gian nhìn vào một mục tiêu; mỗi lần nhìn chỉ kích hoạt một lần. */
export class DwellTimer {
  progress = 0;
  private key: string | null = null;
  private elapsed = 0;
  private lost = 0;
  private fired = false;
  private anchor = { x: 0, z: 0 };

  /** Trả `true` đúng ở khung hình mà thời gian nhìn vừa đủ. */
  update(target: VrGazeTarget | null, delta: number): boolean {
    const step = Number.isFinite(delta) ? Math.max(0, Math.min(0.1, delta)) : 0;
    const key = target?.key ?? null;
    if (key === null || target === null || target.kind === 'blocked-floor') {
      this.lost += step;
      if (this.lost > VR_GAZE.graceSeconds) this.reset();
      return false;
    }
    const moved = target.kind === 'floor' &&
      Math.hypot(target.x - this.anchor.x, target.z - this.anchor.z) > VR_GAZE.floorAnchorRadius;
    if (key !== this.key || moved) {
      this.reset();
      this.key = key;
      if (target.kind === 'floor') this.anchor = { x: target.x, z: target.z };
    }
    this.lost = 0;
    if (this.fired) return false;
    this.elapsed += step;
    this.progress = Math.min(1, this.elapsed / (target.kind === 'floor' ? VR_GAZE.moveSeconds : VR_GAZE.selectSeconds));
    return this.progress === 1 && this.confirm();
  }

  /** Chạm màn hình (nút của kính Cardboard) chọn ngay mục tiêu đang nhìn. */
  confirm(): boolean {
    if (this.key === null || this.fired) return false;
    this.fired = true;
    this.progress = 0;
    return true;
  }

  reset(): void {
    this.key = null;
    this.elapsed = 0;
    this.progress = 0;
    this.lost = 0;
    this.fired = false;
  }
}
