import { onlineManager } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RoomModelManager,
  type RoomModelManagerOptions,
  type RoomModelState,
} from './roomModelManager';
import type { MuseumDisplay } from './museumTypes';

/** Một lượt tải mô hình: đổi phòng, đổi dữ liệu hiện vật hoặc cấu hình tải thì sang lượt mới. */
export interface RoomModelContext {
  roomId?: string;
  displays: readonly MuseumDisplay[];
  managerOptions?: RoomModelManagerOptions;
}

const EMPTY_MODEL_STATES: ReadonlyMap<string, RoomModelState> = new Map();

/**
 * Tải mô hình của cả phòng và giải phóng khi sang lượt mới hoặc rời phòng.
 * `maxConcurrent` nằm ngoài `context`: đổi mức chất lượng giữa chừng không được tải lại cả phòng.
 */
export function useRoomModels(
  context: RoomModelContext,
  maxConcurrent: number,
  selectedId: string | null,
): {
  states: ReadonlyMap<string, RoomModelState>;
  retryFailed: (exhibitId?: string) => void;
} {
  const managerRef = useRef<RoomModelManager | null>(null);
  const maxConcurrentRef = useRef(maxConcurrent);
  const selectedIdRef = useRef(selectedId);
  const [snapshot, setSnapshot] = useState<{
    context: RoomModelContext;
    states: ReadonlyMap<string, RoomModelState>;
  }>();

  useEffect(() => {
    const manager = new RoomModelManager({
      maxConcurrent: maxConcurrentRef.current,
      ...context.managerOptions,
    });
    managerRef.current = manager;
    void manager.loadRoomDisplays(
      context.displays,
      (states) => setSnapshot({ context, states }),
      selectedIdRef.current,
    );
    return () => {
      managerRef.current = null;
      manager.dispose();
    };
  }, [context]);

  useEffect(() => {
    if (maxConcurrentRef.current === maxConcurrent) return;
    maxConcurrentRef.current = maxConcurrent;
    managerRef.current?.setMaxConcurrent(maxConcurrent);
  }, [maxConcurrent]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    if (selectedId) managerRef.current?.prioritize(selectedId);
  }, [selectedId]);

  const retryFailed = useCallback((exhibitId?: string) => managerRef.current?.retryFailed(exhibitId), []);

  // Có mạng trở lại thì tải nốt mô hình còn thiếu, khách không phải bấm gì.
  useEffect(() => onlineManager.subscribe((online) => {
    if (online) managerRef.current?.retryFailed();
  }), []);

  // A refetch can render a new revision before its model manager effect starts.
  const states = snapshot?.context === context ? snapshot.states : EMPTY_MODEL_STATES;
  return { states, retryFailed };
}
