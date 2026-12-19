import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import type { GuidedTourRoomSource } from './buildGuidedTourSteps';
import {
  useGuidedTour,
  useGuidedTourGeneration,
  type GuidedTourContextValue,
} from './GuidedTourProvider';

export interface GuidedCameraRequest {
  exhibitId: string;
}

export type GuidedTourPhase = 'completed' | 'paused' | 'viewing' | 'blocked' | 'moving' | 'idle';

export interface GuidedCameraBinding {
  request: GuidedCameraRequest | null;
  hasSession: boolean;
  onResult: (request: GuidedCameraRequest, outcome: 'arrived' | 'blocked') => void;
  onManual: () => void;
  onReady: (ready: boolean) => void;
  onMoving: (request: GuidedCameraRequest) => void;
  isCurrent: (request: GuidedCameraRequest) => boolean;
}

export interface GuidedCameraTourResult {
  tour: GuidedTourContextValue;
  camera: GuidedCameraBinding;
  phase: GuidedTourPhase;
  ready: boolean;
  pause: () => void;
  canStart: boolean;
  start: () => void;
}

function isBackgroundAppState(status: AppStateStatus | null | undefined): boolean {
  return status === 'background' || status === 'inactive';
}

/**
 * Coordinates 3D camera requests, arrival selection, deterministic dwell auto-advance,
 * and React Native lifecycle (`AppState`, `isOpen`, room refetch/switch) for Guided Tour.
 */
export function useGuidedCameraTour(
  room: GuidedTourRoomSource | undefined,
  isOpen: boolean,
  onSelect: (exhibitId: string) => void,
): GuidedCameraTourResult {
  const tour = useGuidedTour();
  const getGeneration = useGuidedTourGeneration();
  const { currentStep, startDwell, pauseDwell } = tour;

  const latest = useRef({ tour, onSelect, getGeneration });
  latest.current = { tour, onSelect, getGeneration };

  const [ready, setReady] = useState(false);
  const [appActive, setAppActive] = useState(() => !isBackgroundAppState(AppState.currentState));
  const appActiveRef = useRef(appActive);
  appActiveRef.current = appActive && !isBackgroundAppState(AppState.currentState);

  const [result, setResult] = useState<{
    request: GuidedCameraRequest;
    outcome: 'arrived' | 'blocked';
  } | null>(null);

  const providerGeneration = getGeneration ? getGeneration() : 0;
  const stepRoomId = tour.currentStep?.roomId;
  const stepId = stepRoomId && stepRoomId === room?.id ? tour.currentStep?.exhibitId : undefined;
  const foreground = appActive && !isBackgroundAppState(AppState.currentState);
  const running = tour.status === 'running' && isOpen && ready && foreground && !!stepId;

  const memoizedRequestRef = useRef<{
    key: string | null;
    value: GuidedCameraRequest | null;
  }>({ key: null, value: null });
  const requestKey =
    running && stepId ? `${providerGeneration}:${stepRoomId ?? ''}:${stepId}` : null;
  if (memoizedRequestRef.current.key !== requestKey) {
    memoizedRequestRef.current = {
      key: requestKey,
      value: running && stepId ? { exhibitId: stepId } : null,
    };
  }
  const request = memoizedRequestRef.current.value;

  const requestStateRef = useRef<{ request: GuidedCameraRequest | null; generation: number }>({
    request,
    generation: providerGeneration,
  });
  requestStateRef.current = { request, generation: providerGeneration };

  const prevRequestRef = useRef<GuidedCameraRequest | null>(null);
  const settledRequestRef = useRef<GuidedCameraRequest | null>(null);
  if (prevRequestRef.current !== request) {
    prevRequestRef.current = request;
    settledRequestRef.current = null;
  }

  const onManual = useCallback(() => {
    requestStateRef.current = { request: null, generation: -1 };
    settledRequestRef.current = null;
    latest.current.tour.pause();
  }, []);

  const matchesActiveRequest = useCallback((candidate: GuidedCameraRequest): boolean => {
    const active = requestStateRef.current;
    if (!active.request || active.request !== candidate) return false;
    const readGeneration = latest.current.getGeneration;
    if (readGeneration) {
      return readGeneration() === active.generation;
    }
    return latest.current.tour.status === 'running';
  }, []);

  const isCurrent = useCallback(
    (candidate: GuidedCameraRequest): boolean =>
      matchesActiveRequest(candidate) &&
      appActiveRef.current &&
      !isBackgroundAppState(AppState.currentState),
    [matchesActiveRequest],
  );

  useEffect(() => {
    if (room) latest.current.tour.reconcileRoom(room);
  }, [room]);

  useEffect(() => {
    if (!isOpen || !room || !appActive || isBackgroundAppState(AppState.currentState)) {
      onManual();
    }
    if (
      room &&
      latest.current.tour.currentStep &&
      latest.current.tour.currentStep.roomId !== room.id
    ) {
      latest.current.tour.exit();
    }
  }, [isOpen, room, appActive, onManual]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const nextForeground = nextState === 'active';
      appActiveRef.current = nextForeground;
      setAppActive(nextForeground);
      if (!nextForeground) onManual();
    });
    return () => {
      subscription.remove();
      onManual();
    };
  }, [onManual]);

  const onResult = useCallback(
    (completed: GuidedCameraRequest, outcome: 'arrived' | 'blocked') => {
      if (!isCurrent(completed) || settledRequestRef.current === completed) return;
      settledRequestRef.current = completed;
      setResult((previous) =>
        previous?.request === completed && previous.outcome === outcome
          ? previous
          : { request: completed, outcome },
      );
      latest.current.onSelect(completed.exhibitId);
    },
    [isCurrent],
  );

  const onMoving = useCallback(
    (moving: GuidedCameraRequest) => {
      if (!isCurrent(moving)) return;
      settledRequestRef.current = null;
      setResult(null);
    },
    [isCurrent],
  );

  const onReady = useCallback(
    (value: boolean) => {
      setReady(value);
      if (!value) onManual();
    },
    [onManual],
  );

  useEffect(() => {
    if (!running || !request || result?.request !== request || result.outcome !== 'arrived') return;
    const step = currentStep;
    if (!step) return;
    startDwell(step, () => {
      if (!matchesActiveRequest(request) || latest.current.tour.status !== 'running') return;
      if (!appActiveRef.current || isBackgroundAppState(AppState.currentState)) {
        onManual();
        return;
      }
      latest.current.tour.next();
    });
    return pauseDwell;
  }, [running, request, result, currentStep, startDwell, pauseDwell, matchesActiveRequest, onManual]);

  const phase: GuidedTourPhase =
    tour.status === 'completed'
      ? 'completed'
      : tour.status === 'paused'
        ? 'paused'
        : result?.request === request && result
          ? result.outcome === 'arrived'
            ? 'viewing'
            : 'blocked'
          : running
            ? 'moving'
            : 'idle';

  const camera = useMemo<GuidedCameraBinding>(
    () => ({
      request,
      hasSession: tour.status !== 'idle',
      onResult,
      onManual,
      onReady,
      onMoving,
      isCurrent,
    }),
    [request, tour.status, onResult, onManual, onReady, onMoving, isCurrent],
  );

  const canStart = !!room?.exhibits.length;
  const start = useCallback(() => {
    if (
      room &&
      canStart &&
      ready &&
      isOpen &&
      appActiveRef.current &&
      !isBackgroundAppState(AppState.currentState)
    ) {
      latest.current.tour.start(room);
    }
  }, [room, canStart, ready, isOpen]);

  return { tour, camera, phase, ready, pause: onManual, canStart, start };
}
