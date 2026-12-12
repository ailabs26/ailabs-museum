import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  EMPTY_SAVED_STATE,
  clearRecent as clearRecentState,
  loadSavedState,
  persistSavedState,
  recordRecent,
  removeRecent as removeRecentState,
  removeSaved as removeSavedState,
  toggleSaved as toggleSavedState,
  type ExhibitRef,
  type RecentExhibitRef,
  type SavedExhibitRef,
  type SavedState,
} from './savedStore';

export interface SavedValue {
  /** Đã đọc xong dữ liệu trên máy. */
  ready: boolean;
  saved: readonly SavedExhibitRef[];
  recent: readonly RecentExhibitRef[];
  isSaved: (exhibitId: string) => boolean;
  toggleSaved: (ref: ExhibitRef) => void;
  removeSaved: (exhibitId: string) => void;
  recordView: (ref: ExhibitRef) => void;
  removeRecent: (exhibitId: string) => void;
  clearRecent: () => void;
}

const SavedContext = createContext<SavedValue | null>(null);

type Update = (state: SavedState) => SavedState;

/**
 * Hiện vật yêu thích + lịch sử xem gần đây lưu trên máy (Phase 6). Thao tác trước khi đọc xong
 * dữ liệu cũ được xếp hàng rồi áp lên dữ liệu đã đọc, nên không ghi đè mất danh sách cũ.
 */
export function SavedProvider({ children, now = Date.now }: { children: ReactNode; now?: () => number }) {
  const [state, setState] = useState<SavedState>(EMPTY_SAVED_STATE);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);
  const pending = useRef<Update[]>([]);

  useEffect(() => {
    let alive = true;
    void loadSavedState().then((stored) => {
      if (!alive) return;
      const next = pending.current.reduce((current, update) => update(current), stored);
      pending.current = [];
      loaded.current = true;
      setState(next);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Chỉ ghi sau khi đã đọc dữ liệu cũ, tránh ghi đè danh sách trên máy bằng trạng thái rỗng ban đầu.
  useEffect(() => {
    if (ready) void persistSavedState(state);
  }, [ready, state]);

  const update = useCallback((change: Update) => {
    if (!loaded.current) pending.current.push(change);
    setState(change);
  }, []);

  const nowRef = useRef(now);
  nowRef.current = now;

  const toggleSaved = useCallback((ref: ExhibitRef) => update((s) => toggleSavedState(s, ref, nowRef.current())), [update]);
  const removeSaved = useCallback((id: string) => update((s) => removeSavedState(s, id)), [update]);
  const recordView = useCallback((ref: ExhibitRef) => update((s) => recordRecent(s, ref, nowRef.current())), [update]);
  const removeRecent = useCallback((id: string) => update((s) => removeRecentState(s, id)), [update]);
  const clearRecent = useCallback(() => update(clearRecentState), [update]);

  const value = useMemo<SavedValue>(() => {
    const savedIds = new Set(state.saved.map((item) => item.exhibitId));
    return {
      ready,
      saved: state.saved,
      recent: state.recent,
      isSaved: (exhibitId) => savedIds.has(exhibitId),
      toggleSaved,
      removeSaved,
      recordView,
      removeRecent,
      clearRecent,
    };
  }, [state, ready, toggleSaved, removeSaved, recordView, removeRecent, clearRecent]);

  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}

/** Null ngoài provider (test đơn lẻ): giao diện ẩn nút lưu / mục lịch sử. */
export function useOptionalSaved(): SavedValue | null {
  return useContext(SavedContext);
}
