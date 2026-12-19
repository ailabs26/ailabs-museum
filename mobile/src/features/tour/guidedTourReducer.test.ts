import { guidedTourReducer } from './guidedTourReducer';
import { INITIAL_GUIDED_TOUR_STATE, type GuidedTourStep } from './guidedTourTypes';

const roomId = '00000000-0000-4000-8000-000000000001';
const stepA: GuidedTourStep = { roomId, exhibitId: 'exhibit-a' };
const stepB: GuidedTourStep = { roomId, exhibitId: 'exhibit-b' };
const steps: GuidedTourStep[] = [stepA, stepB];

const start = (tourSteps = steps, initialExhibitId?: string) => ({
  type: 'START' as const,
  roomId,
  roomSlug: 'sculpture',
  steps: tourSteps,
  initialExhibitId,
});

describe('guidedTourReducer START', () => {
  it('starts at the first step by default and can start at a requested exhibit', () => {
    expect(guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start())).toMatchObject({
      status: 'running',
      session: { roomId, roomSlug: 'sculpture', steps, currentIndex: 0 },
    });
    expect(guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(steps, 'exhibit-b')).session?.currentIndex).toBe(1);
  });

  it('does not start an empty room, unknown initial exhibit, cross-room step, or duplicate step IDs', () => {
    expect(guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start([]))).toBe(INITIAL_GUIDED_TOUR_STATE);
    expect(guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(steps, 'missing'))).toBe(INITIAL_GUIDED_TOUR_STATE);
    expect(
      guidedTourReducer(
        INITIAL_GUIDED_TOUR_STATE,
        start([stepA, { roomId: 'other-room', exhibitId: 'exhibit-c' }]),
      ),
    ).toBe(INITIAL_GUIDED_TOUR_STATE);
    expect(guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start([stepA, stepA]))).toBe(
      INITIAL_GUIDED_TOUR_STATE,
    );
  });

  it('isolates session.steps from external mutations of the input array after START', () => {
    const mutableInput = [{ roomId, exhibitId: 'exhibit-a' }, { roomId, exhibitId: 'exhibit-b' }];
    const active = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(mutableInput));
    mutableInput[0]!.exhibitId = 'tampered';
    mutableInput.push({ roomId, exhibitId: 'injected' });

    expect(active.session?.steps).toEqual([stepA, stepB]);
  });

  it('replaces an existing session when explicitly started again', () => {
    const active = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start());
    const nextRoomId = '00000000-0000-4000-8000-000000000002';
    const next = guidedTourReducer(active, {
      type: 'START',
      roomId: nextRoomId,
      roomSlug: 'ceramics',
      steps: [{ roomId: nextRoomId, exhibitId: 'vase' }],
    });

    expect(next).toMatchObject({
      status: 'running',
      session: { roomId: nextRoomId, roomSlug: 'ceramics', currentIndex: 0 },
    });
  });
});

describe('guidedTourReducer PAUSE and RESUME', () => {
  it('pauses and resumes without changing the selected step or step order', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(steps, 'exhibit-b'));
    const paused = guidedTourReducer(running, { type: 'PAUSE' });
    const resumed = guidedTourReducer(paused, { type: 'RESUME' });

    expect(paused).toEqual({ ...running, status: 'paused' });
    expect(resumed).toEqual(running);
  });

  it('keeps the same state for repeated or invalid pause/resume commands', () => {
    const idlePause = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, { type: 'PAUSE' });
    const idleResume = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, { type: 'RESUME' });
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start());
    const paused = guidedTourReducer(running, { type: 'PAUSE' });

    expect(idlePause).toBe(INITIAL_GUIDED_TOUR_STATE);
    expect(idleResume).toBe(INITIAL_GUIDED_TOUR_STATE);
    expect(guidedTourReducer(running, { type: 'PAUSE' })).toMatchObject({ status: 'paused' });
    expect(guidedTourReducer(paused, { type: 'PAUSE' })).toBe(paused);
    expect(guidedTourReducer(running, { type: 'RESUME' })).toBe(running);
  });
});

describe('guidedTourReducer EXIT', () => {
  it('clears any session idempotently and allows a fresh start', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start());
    const paused = guidedTourReducer(running, { type: 'PAUSE' });
    const exited = guidedTourReducer(paused, { type: 'EXIT' });

    expect(exited).toBe(INITIAL_GUIDED_TOUR_STATE);
    expect(guidedTourReducer(exited, { type: 'EXIT' })).toBe(exited);
    expect(guidedTourReducer(exited, start(steps, 'exhibit-b'))).toMatchObject({
      status: 'running',
      session: { currentIndex: 1, steps },
    });
  });
});

describe('guidedTourReducer NEXT', () => {
  it('advances one step and preserves running or paused status before the end', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start());
    const runningNext = guidedTourReducer(running, { type: 'NEXT' });
    const paused = guidedTourReducer(running, { type: 'PAUSE' });
    const pausedNext = guidedTourReducer(paused, { type: 'NEXT' });

    expect(runningNext).toMatchObject({ status: 'running', session: { currentIndex: 1 } });
    expect(pausedNext).toMatchObject({ status: 'paused', session: { currentIndex: 1 } });
  });

  it('completes at the last step without wrapping and ignores further next commands', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(steps, 'exhibit-b'));
    const completed = guidedTourReducer(running, { type: 'NEXT' });
    const single = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start([stepA]));

    expect(completed).toMatchObject({ status: 'completed', session: { currentIndex: 1, steps } });
    expect(guidedTourReducer(completed, { type: 'NEXT' })).toBe(completed);
    expect(guidedTourReducer(single, { type: 'NEXT' }).status).toBe('completed');
    expect(guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, { type: 'NEXT' })).toBe(INITIAL_GUIDED_TOUR_STATE);
  });
});

describe('guidedTourReducer PREVIOUS', () => {
  it('moves back without wrapping and preserves running or paused status', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(steps, 'exhibit-b'));
    const paused = guidedTourReducer(running, { type: 'PAUSE' });

    expect(guidedTourReducer(running, { type: 'PREVIOUS' })).toMatchObject({ status: 'running', session: { currentIndex: 0 } });
    expect(guidedTourReducer(paused, { type: 'PREVIOUS' })).toMatchObject({ status: 'paused', session: { currentIndex: 0 } });
    expect(guidedTourReducer(guidedTourReducer(running, { type: 'PREVIOUS' }), { type: 'PREVIOUS' })).toMatchObject({
      status: 'running',
      session: { currentIndex: 0 },
    });
  });

  it('returns from completed to paused at the prior step and keeps idle/first-step no-ops', () => {
    const single = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start([stepA]));
    const completedSingle = guidedTourReducer(single, { type: 'NEXT' });
    const atLast = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(steps));
    const completed = guidedTourReducer(guidedTourReducer(atLast, { type: 'NEXT' }), { type: 'NEXT' });

    expect(guidedTourReducer(completed, { type: 'PREVIOUS' })).toMatchObject({ status: 'paused', session: { currentIndex: 0 } });
    expect(guidedTourReducer(completedSingle, { type: 'PREVIOUS' })).toBe(completedSingle);
    expect(guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, { type: 'PREVIOUS' })).toBe(INITIAL_GUIDED_TOUR_STATE);
  });
});

describe('guidedTourReducer GO_TO', () => {
  it('jumps by exhibit ID and ignores unknown, current, or idle targets', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start());

    expect(guidedTourReducer(running, { type: 'GO_TO', exhibitId: 'exhibit-b' })).toMatchObject({
      status: 'running',
      session: { currentIndex: 1 },
    });
    expect(guidedTourReducer(running, { type: 'GO_TO', exhibitId: 'exhibit-a' })).toBe(running);
    expect(guidedTourReducer(running, { type: 'GO_TO', exhibitId: 'unknown' })).toBe(running);
    expect(guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, { type: 'GO_TO', exhibitId: 'exhibit-a' })).toBe(
      INITIAL_GUIDED_TOUR_STATE,
    );
  });

  it('moves a completed session back to paused on a valid target', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start());
    const completed = guidedTourReducer(guidedTourReducer(running, { type: 'NEXT' }), { type: 'NEXT' });

    expect(guidedTourReducer(completed, { type: 'GO_TO', exhibitId: 'exhibit-a' })).toMatchObject({
      status: 'paused',
      session: { currentIndex: 0 },
    });
  });
});

describe('guidedTourReducer RECONCILE_ROOM reorder', () => {
  it('keeps the current exhibit by ID when the public order changes', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(steps, 'exhibit-b'));
    const reordered = [stepB, stepA];
    const reconciled = guidedTourReducer(running, {
      type: 'RECONCILE_ROOM',
      roomId,
      roomSlug: 'sculpture',
      steps: reordered,
    });

    expect(reconciled).toMatchObject({ status: 'running', session: { steps: reordered, currentIndex: 0 } });
  });

  it('ignores identical order and snapshots for a different room or invalid steps, but updates changed roomSlug and shifts index when prepending exhibits', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(steps, 'exhibit-b'));

    expect(guidedTourReducer(running, { type: 'RECONCILE_ROOM', roomId, roomSlug: 'sculpture', steps: [...steps] })).toBe(
      running,
    );
    expect(
      guidedTourReducer(running, {
        type: 'RECONCILE_ROOM',
        roomId: 'other-room',
        roomSlug: 'other',
        steps: [],
      }),
    ).toBe(running);
    expect(
      guidedTourReducer(running, {
        type: 'RECONCILE_ROOM',
        roomId,
        roomSlug: 'sculpture',
        steps: [stepA, stepA],
      }),
    ).toBe(running);

    const prepended: GuidedTourStep[] = [{ roomId, exhibitId: 'exhibit-new' }, stepA, stepB];
    const withPrepended = guidedTourReducer(running, {
      type: 'RECONCILE_ROOM',
      roomId,
      roomSlug: 'sculpture-renamed',
      steps: prepended,
    });
    expect(withPrepended).toMatchObject({
      status: 'running',
      session: {
        roomSlug: 'sculpture-renamed',
        currentIndex: 2,
      },
    });
    expect(withPrepended.session?.steps[withPrepended.session.currentIndex]?.exhibitId).toBe('exhibit-b');
  });
});

describe('guidedTourReducer RECONCILE_ROOM removed exhibits', () => {
  const stepC: GuidedTourStep = { roomId, exhibitId: 'exhibit-c' };
  const threeSteps = [...steps, stepC];

  it('selects the next still-public step from the old order and pauses', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(threeSteps, 'exhibit-b'));
    const reconciled = guidedTourReducer(running, {
      type: 'RECONCILE_ROOM',
      roomId,
      roomSlug: 'sculpture',
      steps: [stepA, stepC],
    });

    expect(reconciled).toMatchObject({
      status: 'paused',
      session: { steps: [stepA, stepC], currentIndex: 1 },
    });
  });

  it('falls back to the previous public step when no later step remains, or idles when empty', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start(threeSteps, 'exhibit-c'));
    const previous = guidedTourReducer(running, {
      type: 'RECONCILE_ROOM',
      roomId,
      roomSlug: 'sculpture',
      steps,
    });
    const empty = guidedTourReducer(running, { type: 'RECONCILE_ROOM', roomId, roomSlug: 'sculpture', steps: [] });

    expect(previous).toMatchObject({ status: 'paused', session: { currentIndex: 1 } });
    expect(empty).toBe(INITIAL_GUIDED_TOUR_STATE);
  });
});

describe('guidedTourReducer INVALIDATE_ROOM', () => {
  it('clears only the active room and is idempotent', () => {
    const running = guidedTourReducer(INITIAL_GUIDED_TOUR_STATE, start());
    const invalidated = guidedTourReducer(running, { type: 'INVALIDATE_ROOM', roomId });

    expect(invalidated).toBe(INITIAL_GUIDED_TOUR_STATE);
    expect(guidedTourReducer(invalidated, { type: 'INVALIDATE_ROOM', roomId })).toBe(invalidated);
    expect(guidedTourReducer(running, { type: 'INVALIDATE_ROOM', roomId: 'other-room' })).toBe(running);
  });
});
