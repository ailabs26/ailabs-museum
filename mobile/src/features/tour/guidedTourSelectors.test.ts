import { guidedTourReducer } from './guidedTourReducer';
import { selectGuidedTour, selectGuidedTourMeta } from './guidedTourSelectors';
import { INITIAL_GUIDED_TOUR_STATE, type GuidedTourState, type GuidedTourStep } from './guidedTourTypes';

const roomId = '00000000-0000-4000-8000-000000000001';
const steps: readonly GuidedTourStep[] = [
  { roomId, exhibitId: 'exhibit-a' },
  { roomId, exhibitId: 'exhibit-b' },
  { roomId, exhibitId: 'exhibit-c' },
];

function makeState(status: GuidedTourState['status'], currentIndex: number): GuidedTourState {
  return {
    status,
    session: { roomId, roomSlug: 'rotunda', steps, currentIndex },
  };
}

describe('selectGuidedTour and selectGuidedTourMeta', () => {
  it('derives clean idle defaults and metadata flags', () => {
    expect(selectGuidedTour(INITIAL_GUIDED_TOUR_STATE)).toEqual({
      status: 'idle',
      steps: [],
      currentStep: null,
      currentIndex: -1,
      total: 0,
      progress: 0,
      canNext: false,
      canPrevious: false,
    });
    expect(selectGuidedTourMeta(INITIAL_GUIDED_TOUR_STATE)).toEqual({
      roomId: null,
      roomSlug: null,
      totalSteps: 0,
      hasPrevious: false,
      hasNext: false,
      isActive: false,
      isRunning: false,
      isPaused: false,
      isCompleted: false,
    });
  });

  it('derives currentStep, progress, and directional flags across running and paused steps', () => {
    const firstRunning = makeState('running', 0);
    expect(selectGuidedTour(firstRunning)).toEqual({
      status: 'running',
      steps,
      currentStep: steps[0]!,
      currentIndex: 0,
      total: 3,
      progress: 1 / 3,
      canNext: true,
      canPrevious: false,
    });
    expect(selectGuidedTourMeta(firstRunning)).toEqual({
      roomId,
      roomSlug: 'rotunda',
      totalSteps: 3,
      hasPrevious: false,
      hasNext: true,
      isActive: true,
      isRunning: true,
      isPaused: false,
      isCompleted: false,
    });

    const middlePaused = makeState('paused', 1);
    expect(selectGuidedTour(middlePaused)).toMatchObject({
      status: 'paused',
      currentStep: steps[1]!,
      currentIndex: 1,
      total: 3,
      progress: 2 / 3,
      canNext: true,
      canPrevious: true,
    });
    expect(selectGuidedTourMeta(middlePaused)).toMatchObject({
      isActive: true,
      isRunning: false,
      isPaused: true,
      isCompleted: false,
      hasPrevious: true,
      hasNext: true,
    });
  });

  it('keeps progress at 1 and disables canNext/hasNext when completed, even after room reorder', () => {
    const started = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, {
      type: 'START',
      roomId,
      roomSlug: 'rotunda',
      steps: steps.slice(0, 2),
      initialExhibitId: 'exhibit-b',
    });
    const completed = guidedTourReducer(started, { type: 'NEXT' });

    expect(selectGuidedTour(completed)).toMatchObject({
      status: 'completed',
      progress: 1,
      canNext: false,
      canPrevious: true,
    });
    expect(selectGuidedTourMeta(completed)).toMatchObject({
      isActive: true,
      isRunning: false,
      isPaused: false,
      isCompleted: true,
      hasNext: false,
      hasPrevious: true,
    });

    const reordered = guidedTourReducer(completed, {
      type: 'RECONCILE_ROOM',
      roomId,
      roomSlug: 'rotunda',
      steps: [steps[1]!, steps[0]!, steps[2]!],
    });
    expect(reordered).toMatchObject({ status: 'completed', session: { currentIndex: 0 } });
    expect(selectGuidedTour(reordered)).toMatchObject({
      progress: 1,
      canNext: false,
      canPrevious: false,
    });
  });
});
