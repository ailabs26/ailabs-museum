import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import { analytics } from '@/core/observability/analytics';
import { buildGuidedTourSteps, type GuidedTourRoomSource } from './buildGuidedTourSteps';
import { GuidedDwellClock } from './guidedDwellClock';
import { guidedTourReducer, type GuidedTourAction } from './guidedTourReducer';
import { selectGuidedTour, type GuidedTourSelection } from './guidedTourSelectors';
import { INITIAL_GUIDED_TOUR_STATE, type GuidedTourState, type GuidedTourStep } from './guidedTourTypes';

export interface GuidedTourContextValue extends GuidedTourSelection {
  roomId?: string | null;
  roomSlug?: string | null;
  start: (room: GuidedTourRoomSource, initialExhibitId?: string) => void;
  pause: () => void;
  resume: () => void;
  next: () => void;
  previous: () => void;
  exit: () => void;
  goTo: (exhibitId: string) => void;
  reconcileRoom: (room: GuidedTourRoomSource) => void;
  invalidateRoom: (roomId: string) => void;
  startDwell: (step: GuidedTourStep, onElapsed: () => void) => void;
  pauseDwell: () => void;
}

export interface GuidedTourProviderProps {
  children: ReactNode;
  /** Optional clock factory for deterministic lifecycle testing. */
  createClock?: () => GuidedDwellClock;
}

const GuidedTourContext = createContext<GuidedTourContextValue | null>(null);
const GuidedTourGenerationContext = createContext<(() => number) | null>(null);

function stepKey(step: GuidedTourStep): string {
  return `${step.roomId}:${step.exhibitId}`;
}

export function GuidedTourProvider({ children, createClock }: GuidedTourProviderProps) {
  const [state, dispatch] = useReducer(guidedTourReducer, INITIAL_GUIDED_TOUR_STATE);
  const liveStateRef = useRef<GuidedTourState>(state);
  liveStateRef.current = state;

  const generationRef = useRef(0);
  const getGeneration = useCallback(() => generationRef.current, []);

  const completionTrackedRef = useRef(false);

  const dwellClockRef = useRef<GuidedDwellClock | null>(null);
  if (!dwellClockRef.current) {
    dwellClockRef.current = createClock ? createClock() : new GuidedDwellClock();
  }

  useEffect(() => {
    const clock = dwellClockRef.current;
    return () => {
      generationRef.current += 1;
      clock?.dispose();
    };
  }, []);

  const selected = selectGuidedTour(state);
  const activeStepKey = selected.currentStep ? stepKey(selected.currentStep) : null;

  useEffect(() => {
    const clock = dwellClockRef.current;
    if (!clock) return;
    if (state.status === 'idle' || state.status === 'completed' || !activeStepKey) {
      clock.reset(null);
    } else if (state.status === 'paused') {
      clock.pause();
    }
  }, [state.status, activeStepKey]);

  const dispatchTransition = useCallback((action: GuidedTourAction) => {
    const prevState = liveStateRef.current;
    const nextState = guidedTourReducer(prevState, action);
    if (nextState === prevState) return;

    const prevStep = selectGuidedTour(prevState).currentStep;
    const nextStep = selectGuidedTour(nextState).currentStep;
    const prevKey = prevStep ? stepKey(prevStep) : null;
    const nextKey = nextStep ? stepKey(nextStep) : null;
    const clock = dwellClockRef.current;

    if (nextState.status === 'idle' || nextState.status === 'completed' || !nextKey) {
      generationRef.current += 1;
      clock?.reset(null);
    } else if (action.type === 'START' || nextKey !== prevKey) {
      generationRef.current += 1;
      clock?.reset(nextKey);
    } else if (nextState.status === 'paused') {
      generationRef.current += 1;
      clock?.pause();
    } else if (prevState.status === 'paused' && nextState.status === 'running') {
      generationRef.current += 1;
    }

    liveStateRef.current = nextState;
    dispatch(action);

    const session = nextState.session;
    if (!session) return;
    const { roomId } = session;
    const steps = session.steps.length;
    if (action.type === 'START') {
      completionTrackedRef.current = false;
      analytics.track('tour_start', { roomId, steps });
    }
    if (action.type === 'START' || nextKey !== prevKey) {
      analytics.track('tour_step', { roomId, step: session.currentIndex + 1 });
    }
    // Lùi lại rồi đi tới cuối lần nữa vẫn là cùng một lượt tham quan.
    if (nextState.status === 'completed' && !completionTrackedRef.current) {
      completionTrackedRef.current = true;
      analytics.track('tour_complete', { roomId, steps });
    }
  }, []);

  const start = useCallback(
    (room: GuidedTourRoomSource, initialExhibitId?: string) => {
      dispatchTransition({
        type: 'START',
        roomId: room.id,
        roomSlug: room.slug,
        steps: buildGuidedTourSteps(room),
        initialExhibitId,
      });
    },
    [dispatchTransition],
  );

  const pause = useCallback(() => {
    dispatchTransition({ type: 'PAUSE' });
  }, [dispatchTransition]);

  const resume = useCallback(() => {
    dispatchTransition({ type: 'RESUME' });
  }, [dispatchTransition]);

  const next = useCallback(() => {
    dispatchTransition({ type: 'NEXT' });
  }, [dispatchTransition]);

  const previous = useCallback(() => {
    dispatchTransition({ type: 'PREVIOUS' });
  }, [dispatchTransition]);

  const exit = useCallback(() => {
    dispatchTransition({ type: 'EXIT' });
  }, [dispatchTransition]);

  const goTo = useCallback(
    (exhibitId: string) => {
      dispatchTransition({ type: 'GO_TO', exhibitId });
    },
    [dispatchTransition],
  );

  const reconcileRoom = useCallback(
    (room: GuidedTourRoomSource) => {
      dispatchTransition({
        type: 'RECONCILE_ROOM',
        roomId: room.id,
        roomSlug: room.slug,
        steps: buildGuidedTourSteps(room),
      });
    },
    [dispatchTransition],
  );

  const invalidateRoom = useCallback(
    (roomId: string) => {
      dispatchTransition({ type: 'INVALIDATE_ROOM', roomId });
    },
    [dispatchTransition],
  );

  const startDwell = useCallback((step: GuidedTourStep, onElapsed: () => void) => {
    const current = selectGuidedTour(liveStateRef.current);
    if (
      current.status === 'running' &&
      current.currentStep?.roomId === step.roomId &&
      current.currentStep.exhibitId === step.exhibitId
    ) {
      dwellClockRef.current?.start(stepKey(step), onElapsed);
    }
  }, []);

  const pauseDwell = useCallback(() => {
    dwellClockRef.current?.pause();
  }, []);

  const roomId = state.session?.roomId ?? null;
  const roomSlug = state.session?.roomSlug ?? null;

  const value = useMemo<GuidedTourContextValue>(
    () => ({
      ...selected,
      roomId,
      roomSlug,
      start,
      pause,
      resume,
      next,
      previous,
      exit,
      goTo,
      reconcileRoom,
      invalidateRoom,
      startDwell,
      pauseDwell,
    }),
    [
      selected,
      roomId,
      roomSlug,
      start,
      pause,
      resume,
      next,
      previous,
      exit,
      goTo,
      reconcileRoom,
      invalidateRoom,
      startDwell,
      pauseDwell,
    ],
  );

  return (
    <GuidedTourGenerationContext.Provider value={getGeneration}>
      <GuidedTourContext.Provider value={value}>{children}</GuidedTourContext.Provider>
    </GuidedTourGenerationContext.Provider>
  );
}

export function useGuidedTour(): GuidedTourContextValue {
  const ctx = useContext(GuidedTourContext);
  if (!ctx) throw new Error('useGuidedTour must be used within a GuidedTourProvider');
  return ctx;
}

/** Như `useGuidedTour` nhưng trả null khi màn hình nằm ngoài provider. */
export const useOptionalGuidedTour = (): GuidedTourContextValue | null => useContext(GuidedTourContext);

/** Internal synchronous generation reader used by `useGuidedCameraTour` to reject same-tick stale callbacks. */
export function useGuidedTourGeneration(): (() => number) | null {
  return useContext(GuidedTourGenerationContext);
}
