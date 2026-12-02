import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import type { GuidedTourRoomSource } from './buildGuidedTourSteps';
import { useGuidedTour } from './GuidedTourProvider';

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

/** Side effects for guided camera tour on React Native. Request identity rejects stale camera callbacks. */
export function useGuidedCameraTour(
  room: GuidedTourRoomSource | undefined,
  isOpen: boolean,
  onSelect: (exhibitId: string) => void,
) {
  const tour = useGuidedTour();
  const { currentStep, startDwell, pauseDwell } = tour;
  const latest = useRef({ tour, onSelect });
  latest.current = { tour, onSelect };
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<{ request: GuidedCameraRequest; outcome: 'arrived' | 'blocked' } | null>(null);

  const stepId = tour.currentStep?.roomId === room?.id ? tour.currentStep?.exhibitId : undefined;
  const running = tour.status === 'running' && isOpen && ready && !!stepId;
  const request = useMemo<GuidedCameraRequest | null>(
    () => (running && stepId ? { exhibitId: stepId } : null),
    [running, stepId],
  );
  const requestRef = useRef(request);
  requestRef.current = request;

  const onManual = useCallback(() => {
    requestRef.current = null;
    latest.current.tour.pause();
  }, []);

  const isCurrent = useCallback(
    (candidate: GuidedCameraRequest) =>
      requestRef.current === candidate && latest.current.tour.status === 'running',
    [],
  );

  useEffect(() => {
    if (room) latest.current.tour.reconcileRoom(room);
  }, [room]);

  useEffect(() => {
    if (!isOpen || !room) onManual();
    if (room && latest.current.tour.currentStep && latest.current.tour.currentStep.roomId !== room.id) {
      latest.current.tour.exit();
    }
  }, [isOpen, room, onManual]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState !== 'active') onManual();
    });
    return () => {
      subscription.remove();
      onManual();
    };
  }, [onManual]);

  const onResult = useCallback((completed: GuidedCameraRequest, outcome: 'arrived' | 'blocked') => {
    if (requestRef.current !== completed) return;
    setResult((previous) => (previous?.request === completed ? previous : { request: completed, outcome }));
    latest.current.onSelect(completed.exhibitId);
  }, []);

  const onMoving = useCallback((moving: GuidedCameraRequest) => {
    if (requestRef.current === moving) setResult(null);
  }, []);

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
      if (requestRef.current !== request || latest.current.tour.status !== 'running') return;
      if (AppState.currentState !== 'active') {
        latest.current.tour.pause();
        return;
      }
      latest.current.tour.next();
    });
    return pauseDwell;
  }, [running, request, result, currentStep, startDwell, pauseDwell]);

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
    if (room && ready && isOpen) latest.current.tour.start(room);
  }, [room, ready, isOpen]);

  return { tour, camera, phase, ready, pause: onManual, canStart, start };
}
