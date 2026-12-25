import { useEffect, useState } from 'react';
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
  maxConcurrent: number;
}

const EMPTY_MODEL_STATES: ReadonlyMap<string, RoomModelState> = new Map();

/** Tải mô hình của cả phòng và giải phóng khi sang lượt mới hoặc rời phòng. */
export function useRoomModels(context: RoomModelContext): ReadonlyMap<string, RoomModelState> {
  const [snapshot, setSnapshot] = useState<{
    context: RoomModelContext;
    states: ReadonlyMap<string, RoomModelState>;
  }>();

  useEffect(() => {
    const manager = new RoomModelManager({
      maxConcurrent: context.maxConcurrent,
      ...context.managerOptions,
    });
    void manager.loadRoomDisplays(context.displays, (states) => setSnapshot({ context, states }));
    return () => manager.dispose();
  }, [context]);

  // A refetch can render a new revision before its model manager effect starts.
  return snapshot?.context === context ? snapshot.states : EMPTY_MODEL_STATES;
}
