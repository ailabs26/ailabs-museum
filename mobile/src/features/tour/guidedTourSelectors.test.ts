import { buildGuidedTourSteps } from './buildGuidedTourSteps';
import { selectGuidedTour } from './guidedTourSelectors';
import { INITIAL_GUIDED_TOUR_STATE } from './guidedTourTypes';

describe('buildGuidedTourSteps', () => {
  it('sorts exhibits by displayOrder then id and does not mutate the input array', () => {
    const exhibits = [
      { id: 'ex-c', displayOrder: 2 },
      { id: 'ex-b', displayOrder: 1 },
      { id: 'ex-a', displayOrder: 1 },
    ];
    const snapshot = [...exhibits];

    const steps = buildGuidedTourSteps({ id: 'room-1', exhibits });

    expect(exhibits).toEqual(snapshot);
    expect(steps).toEqual([
      { roomId: 'room-1', exhibitId: 'ex-a' },
      { roomId: 'room-1', exhibitId: 'ex-b' },
      { roomId: 'room-1', exhibitId: 'ex-c' },
    ]);
  });
});

describe('selectGuidedTour', () => {
  it('derives idle defaults cleanly', () => {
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
  });

  it('derives active step, progress, and navigation flags', () => {
    const steps = [
      { roomId: 'r1', exhibitId: 'e1' },
      { roomId: 'r1', exhibitId: 'e2' },
    ];
    expect(
      selectGuidedTour({
        status: 'running',
        session: { roomId: 'r1', roomSlug: 'rotunda', steps, currentIndex: 1 },
      }),
    ).toEqual({
      status: 'running',
      steps,
      currentStep: steps[1],
      currentIndex: 1,
      total: 2,
      progress: 1,
      canNext: true,
      canPrevious: true,
    });

    expect(
      selectGuidedTour({
        status: 'completed',
        session: { roomId: 'r1', roomSlug: 'rotunda', steps, currentIndex: 1 },
      }).canNext,
    ).toBe(false);
  });
});
