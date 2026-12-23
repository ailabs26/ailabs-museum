export interface ArReturnSnapshot {
  roomSlug: string;
  exhibitId: string;
  hotspotId?: string;
  viewMode: '3d' | '2d';
}

let pendingReturnState: ArReturnSnapshot | null = null;

/** Lưu trạng thái phòng (hiện vật, hotspot, chế độ xem) trước khi mở màn AR (MOB-E9-04). */
export function saveArReturnState(snapshot: ArReturnSnapshot): void {
  pendingReturnState = { ...snapshot };
}

/** Đọc snapshot hiện tại mà không xóa (dùng để dựng route fallback khi thoát AR). */
export function peekArReturnState(): ArReturnSnapshot | null {
  return pendingReturnState ? { ...pendingReturnState } : null;
}

/** Lấy và xóa snapshot sau khi đã khôi phục xong ở màn phòng. */
export function consumeArReturnState(roomSlug?: string): ArReturnSnapshot | null {
  if (!pendingReturnState) return null;
  if (roomSlug && pendingReturnState.roomSlug !== roomSlug) return null;
  const snapshot = { ...pendingReturnState };
  pendingReturnState = null;
  return snapshot;
}

export function clearArReturnState(): void {
  pendingReturnState = null;
}
