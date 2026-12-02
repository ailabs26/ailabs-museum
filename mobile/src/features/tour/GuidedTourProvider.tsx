import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { buildGuidedTourSteps, type GuidedTourRoomSource } from './buildGuidedTourSteps';
import { GuidedDwellClock } from './guidedDwellClock';
import { guidedTourReducer } from './guidedTourReducer';
import { selectGuidedTour } from './guidedTourSelectors';
import { INITIAL_GUIDED_TOUR_STATE, type GuidedTourStep } from './guidedTourTypes';

export interface GuidedTourContextValue extends ReturnType<typeof selectGuidedTour> {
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

const GuidedTourContext = createContext<GuidedTourContextValue | null>(null);

function stepKey(step: GuidedTourStep): string {
  return `${step.roomId}:${step.exhibitId}`;
}

export function GuidedTourProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(guidedTourReducer, INITIAL_GUIDED_TOUR_STATE);
  const dwellClockRef = useRef<GuidedDwellClock | null>(null);
  if (!dwellClockRef.current) {
    dwellClockRef.current = new GuidedDwellClock();
  }

  useEffect(() => {
    const clock = dwellClockRef.current;
    return () => {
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

  const start = useCallback((room: GuidedTourRoomSource, initialExhibitId?: string) => {
    dwellClockRef.current?.reset(null);
    dispatch({
      type: 'START',
      roomId: room.id,
      roomSlug: room.slug,
      steps: buildGuidedTourSteps(room),
      initialExhibitId,
    });
  }, []);

  const pause = useCallback(() => {
    dwellClockRef.current?.pause();
    dispatch({ type: 'PAUSE' });
  }, []);

  const resume = useCallback(() => {
    dispatch({ type: 'RESUME' });
  }, []);

  const next = useCallback(() => {
    dwellClockRef.current?.reset(null);
    dispatch({ type: 'NEXT' });
  }, []);

  const previous = useCallback(() => {
    dwellClockRef.current?.reset(null);
    dispatch({ type: 'PREVIOUS' });
  }, []);

  const exit = useCallback(() => {
    dwellClockRef.current?.reset(null);
    dispatch({ type: 'EXIT' });
  }, []);

  const goTo = useCallback((exhibitId: string) => {
    dwellClockRef.current?.reset(null);
    dispatch({ type: 'GO_TO', exhibitId });
  }, []);

  const reconcileRoom = useCallback((room: GuidedTourRoomSource) => {
    dispatch({
      type: 'RECONCILE_ROOM',
      roomId: room.id,
      roomSlug: room.slug,
      steps: buildGuidedTourSteps(room),
    });
  }, []);

  const invalidateRoom = useCallback((roomId: string) => {
    dispatch({ type: 'INVALIDATE_ROOM', roomId });
  }, []);

  const startDwell = useCallback((step: GuidedTourStep, onElapsed: () => void) => {
    dwellClockRef.current?.start(stepKey(step), onElapsed);
  }, []);

  const pauseDwell = useCallback(() => {
    dwellClockRef.current?.pause();
  }, []);

  const value = useMemo<GuidedTourContextValue>(
    () => ({
      ...selected,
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
    [selected, start, pause, resume, next, previous, exit, goTo, reconcileRoom, invalidateRoom, startDwell, pauseDwell],
  );

  return <GuidedTourContext.Provider value={value}>{children}</GuidedTourContext.Provider>;
}

export function useGuidedTour(): GuidedTourContextValue {
  const ctx = useContext(GuidedTourContext);
  if (!ctx) throw new Error('useGuidedTour must be used within a GuidedTourProvider');
  return ctx;
}
