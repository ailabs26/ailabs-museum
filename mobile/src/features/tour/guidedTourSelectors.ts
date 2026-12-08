import type { GuidedTourState, GuidedTourStatus, GuidedTourStep } from './guidedTourTypes';

export interface GuidedTourSelection {
  status: GuidedTourStatus;
  steps: readonly GuidedTourStep[];
  currentStep: GuidedTourStep | null;
  currentIndex: number;
  total: number;
  progress: number;
  canNext: boolean;
  canPrevious: boolean;
}

export interface GuidedTourMeta {
  roomId: string | null;
  roomSlug: string | null;
  totalSteps: number;
  hasPrevious: boolean;
  hasNext: boolean;
  isActive: boolean;
  isRunning: boolean;
  isPaused: boolean;
  isCompleted: boolean;
}

/** Pure selector matching web `front-end/src/helpers/guidedTourSelectors.ts` 1:1. */
export function selectGuidedTour(state: GuidedTourState): GuidedTourSelection {
  const { session, status } = state;
  const steps = session?.steps ?? [];
  const total = steps.length;
  const currentIndex = session?.currentIndex ?? -1;

  return {
    status,
    steps,
    currentStep: session ? (steps[currentIndex] ?? null) : null,
    currentIndex,
    total,
    progress: status === 'completed' ? 1 : total ? (currentIndex + 1) / total : 0,
    canNext: status === 'running' || status === 'paused',
    canPrevious: !!session && currentIndex > 0,
  };
}

/** Derived session metadata and boolean status flags for guided tour consumers. */
export function selectGuidedTourMeta(state: GuidedTourState): GuidedTourMeta {
  const base = selectGuidedTour(state);
  return {
    roomId: state.session?.roomId ?? null,
    roomSlug: state.session?.roomSlug ?? null,
    totalSteps: base.total,
    hasPrevious: base.canPrevious,
    hasNext: base.canNext,
    isActive: base.status !== 'idle',
    isRunning: base.status === 'running',
    isPaused: base.status === 'paused',
    isCompleted: base.status === 'completed',
  };
}
