/**
 * Toán học thuần cho trình xem ảnh phóng to (MOB-E5-03) — tách khỏi component để unit test.
 * Đơn vị: điểm (dp). Tỷ lệ 1 = vừa khung, tối đa `MAX_ZOOM`.
 */
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** Mức phóng khi chạm đúp hoặc dùng accessibility action "Phóng to". */
export const DOUBLE_TAP_ZOOM = 2.5;
export const ZOOM_STEP = 0.5;
/** Hai lần chạm cách nhau tối đa bấy nhiêu ms thì tính là chạm đúp. */
export const DOUBLE_TAP_MS = 280;

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return MIN_ZOOM;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale));
}

export function touchDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Tỷ lệ mới khi hai ngón tách/chụm từ `startDistance` sang `currentDistance`. */
export function pinchScale(
  startScale: number,
  startDistance: number,
  currentDistance: number,
): number {
  if (startDistance <= 0 || !Number.isFinite(currentDistance)) return clampZoom(startScale);
  return clampZoom((startScale * currentDistance) / startDistance);
}

/** Giữ ảnh luôn phủ khung: chỉ cho kéo trong phần ảnh vượt ra ngoài khung. */
export function clampPan(offset: Point, scale: number, frame: Size): Point {
  const maxX = Math.max(0, (frame.width * (scale - 1)) / 2);
  const maxY = Math.max(0, (frame.height * (scale - 1)) / 2);
  // `|| 0` chuẩn hóa -0 → 0 để style transform/so sánh không bị lệch dấu.
  return {
    x: Math.max(-maxX, Math.min(maxX, Number.isFinite(offset.x) ? offset.x : 0)) || 0,
    y: Math.max(-maxY, Math.min(maxY, Number.isFinite(offset.y) ? offset.y : 0)) || 0,
  };
}

/** Chạm đúp: đang phóng thì về vừa khung, đang vừa khung thì phóng `DOUBLE_TAP_ZOOM`. */
export function toggleZoom(scale: number): number {
  return scale > MIN_ZOOM + 0.01 ? MIN_ZOOM : DOUBLE_TAP_ZOOM;
}

/** Bước phóng/thu cho accessibility action (VoiceOver/TalkBack vuốt lên/xuống). */
export function stepZoom(scale: number, direction: 1 | -1): number {
  return clampZoom(scale + direction * ZOOM_STEP);
}

export function formatZoomPercent(scale: number): string {
  return `${Math.round(clampZoom(scale) * 100)}%`;
}
