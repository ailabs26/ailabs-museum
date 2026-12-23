import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { analytics } from '@/core/observability/analytics';
import { GuidedDwellClock } from './guidedDwellClock';
import {
  GuidedTourProvider,
  useGuidedTour,
  useGuidedTourGeneration,
} from './GuidedTourProvider';

const room = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'dong-son',
  exhibits: [
    { id: 'ex-2', displayOrder: 20 },
    { id: 'ex-1', displayOrder: 5 },
    { id: 'ex-3', displayOrder: 30 },
  ],
};

describe('GuidedTourProvider and useGuidedTour', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('throws a descriptive error when useGuidedTour is invoked outside GuidedTourProvider', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(() => renderHook(() => useGuidedTour())).toThrow(
        'useGuidedTour must be used within a GuidedTourProvider',
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  it('preserves remaining dwell time across pause/resume and room reorder that keeps currentStep', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <GuidedTourProvider createClock={() => clock}>{children}</GuidedTourProvider>
    );

    const { result } = renderHook(
      () => ({ tour: useGuidedTour(), getGen: useGuidedTourGeneration() }),
      { wrapper },
    );

    act(() => {
      result.current.tour.start(room);
    });
    expect(result.current.tour.roomId).toBe(room.id);
    expect(result.current.tour.roomSlug).toBe('dong-son');
    expect(result.current.tour.steps.map((s) => s.exhibitId)).toEqual(['ex-1', 'ex-2', 'ex-3']);

    const onElapsed = jest.fn();
    act(() => {
      result.current.tour.startDwell(result.current.tour.currentStep!, onElapsed);
    });

    // Advance 6s while running, then reorder exhibits while keeping ex-1 in the room.
    clockNow += 6_000;
    act(() => {
      jest.advanceTimersByTime(6_000);
    });
    const genBeforeReorder = result.current.getGen?.();

    act(() => {
      result.current.tour.reconcileRoom({
        ...room,
        exhibits: [
          { id: 'ex-3', displayOrder: 1 },
          { id: 'ex-1', displayOrder: 2 },
          { id: 'ex-2', displayOrder: 3 },
        ],
      });
    });

    // Reorder keeping ex-1 preserves active generation and active countdown (9s left).
    expect(result.current.tour.currentStep?.exhibitId).toBe('ex-1');
    expect(result.current.tour.currentIndex).toBe(1);
    expect(result.current.getGen?.()).toBe(genBeforeReorder);
    expect(clock.remaining(`${room.id}:ex-1`)).toBe(9_000);

    // Pause after reorder, wait 25s, then resume and verify exact 9s remaining fires onElapsed.
    act(() => {
      result.current.tour.pause();
    });
    clockNow += 25_000;
    act(() => {
      jest.advanceTimersByTime(25_000);
    });
    expect(onElapsed).not.toHaveBeenCalled();
    expect(clock.remaining(`${room.id}:ex-1`)).toBe(9_000);

    act(() => {
      result.current.tour.resume();
    });
    act(() => {
      result.current.tour.startDwell(result.current.tour.currentStep!, onElapsed);
    });

    clockNow += 8_999;
    act(() => {
      jest.advanceTimersByTime(8_999);
    });
    expect(onElapsed).not.toHaveBeenCalled();

    clockNow += 1;
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('does not reset active dwell timer or paused remainingMs on no-op commands', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <GuidedTourProvider createClock={() => clock}>{children}</GuidedTourProvider>
    );

    const { result } = renderHook(() => useGuidedTour(), { wrapper });
    const onElapsed = jest.fn();

    act(() => {
      result.current.start(room);
    });
    act(() => {
      result.current.startDwell(result.current.currentStep!, onElapsed);
    });

    clockNow += 5_000;
    act(() => {
      jest.advanceTimersByTime(5_000);
    });

    // No-op commands at step 0 (`ex-1`): previous at index 0, goTo current/unknown, start empty/invalid.
    act(() => {
      result.current.previous();
      result.current.goTo('ex-1');
      result.current.goTo('non-existent');
      result.current.start({ id: room.id, slug: room.slug, exhibits: [] });
      result.current.start(room, 'non-existent');
      result.current.invalidateRoom('another-room');
    });

    expect(clock.remaining(`${room.id}:ex-1`)).toBe(10_000);
    clockNow += 10_000;
    act(() => {
      jest.advanceTimersByTime(10_000);
    });
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('guards startDwell against non-running status or mismatched steps and disposes timer on exit/unmount', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <GuidedTourProvider createClock={() => clock}>{children}</GuidedTourProvider>
    );

    const { result, unmount } = renderHook(() => useGuidedTour(), { wrapper });
    const onWrongStep = jest.fn();
    const onActiveStep = jest.fn();

    // Ignored while idle.
    act(() => {
      result.current.startDwell({ roomId: room.id, exhibitId: 'ex-1' }, onWrongStep);
    });
    expect(clock.remaining(`${room.id}:ex-1`)).toBeNull();

    act(() => {
      result.current.start(room);
    });

    // Ignored when step does not match currentStep (`ex-1`).
    act(() => {
      result.current.startDwell({ roomId: room.id, exhibitId: 'ex-2' }, onWrongStep);
    });
    expect(clock.remaining(`${room.id}:ex-2`)).toBeNull();

    // Ignored while paused.
    act(() => {
      result.current.pause();
      result.current.startDwell({ roomId: room.id, exhibitId: 'ex-1' }, onWrongStep);
    });
    clockNow += 20_000;
    act(() => {
      jest.advanceTimersByTime(20_000);
    });
    expect(onWrongStep).not.toHaveBeenCalled();

    // Active timer cancelled synchronously on invalidateRoom and unmount.
    act(() => {
      result.current.resume();
      result.current.startDwell({ roomId: room.id, exhibitId: 'ex-1' }, onActiveStep);
      result.current.invalidateRoom(room.id);
    });
    expect(result.current.status).toBe('idle');
    clockNow += 20_000;
    act(() => {
      jest.advanceTimersByTime(20_000);
    });
    expect(onActiveStep).not.toHaveBeenCalled();

    act(() => {
      result.current.start(room);
      result.current.startDwell({ roomId: room.id, exhibitId: 'ex-1' }, onActiveStep);
    });
    unmount();
    clockNow += 20_000;
    act(() => {
      jest.advanceTimersByTime(20_000);
    });
    expect(onActiveStep).not.toHaveBeenCalled();
  });
});

describe('GuidedTourProvider — sự kiện analytics', () => {
  const roomId = room.id;
  const start = ['tour_start', { roomId, steps: 3 }];
  const step = (n: number) => ['tour_step', { roomId, step: n }];
  const complete = ['tour_complete', { roomId, steps: 3 }];

  function setup() {
    const track = jest.spyOn(analytics, 'track').mockImplementation(() => {});
    const { result } = renderHook(() => useGuidedTour(), { wrapper: GuidedTourProvider });
    const run = (action: (tour: ReturnType<typeof useGuidedTour>) => void) => act(() => action(result.current));
    return { track, run };
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('đi hết tour: bắt đầu, từng điểm đếm từ 1, hoàn thành', () => {
    const { track, run } = setup();
    run((tour) => tour.start(room));
    run((tour) => tour.next());
    run((tour) => tour.next());
    run((tour) => tour.next());
    expect(track.mock.calls).toEqual([start, step(1), step(2), step(3), complete]);
  });

  it('bắt đầu giữa chừng và nhảy điểm thì ghi đúng vị trí', () => {
    const { track, run } = setup();
    run((tour) => tour.start(room, 'ex-2'));
    run((tour) => tour.goTo('ex-1'));
    run((tour) => tour.goTo('ex-3'));
    run((tour) => tour.previous());
    expect(track.mock.calls).toEqual([start, step(2), step(1), step(3), step(2)]);
  });

  it('tạm dừng, tiếp tục, lệnh không đổi gì, đổi thứ tự phòng và thoát không ghi thêm', () => {
    const { track, run } = setup();
    run((tour) => tour.next());
    run((tour) => tour.start({ ...room, exhibits: [] }));
    expect(track).not.toHaveBeenCalled();

    run((tour) => tour.start(room));
    track.mockClear();
    run((tour) => tour.pause());
    run((tour) => tour.resume());
    run((tour) => tour.previous());
    run((tour) => tour.goTo('ex-1'));
    run((tour) => tour.reconcileRoom({ ...room, exhibits: [...room.exhibits, { id: 'ex-0', displayOrder: 1 }] }));
    run((tour) => tour.exit());
    expect(track).not.toHaveBeenCalled();
  });

  it('hiện vật đang xem bị gỡ khỏi phòng thì ghi điểm thay thế', () => {
    const { track, run } = setup();
    run((tour) => tour.start(room, 'ex-2'));
    track.mockClear();
    run((tour) => tour.reconcileRoom({ ...room, exhibits: room.exhibits.filter(({ id }) => id !== 'ex-2') }));
    expect(track.mock.calls).toEqual([step(2)]);
  });

  it('lùi lại rồi tới cuối lần nữa chỉ hoàn thành một lần; bắt đầu tour mới thì tính lại', () => {
    const { track, run } = setup();
    const completions = () => track.mock.calls.filter(([name]) => name === 'tour_complete').length;
    run((tour) => tour.start(room, 'ex-3'));
    run((tour) => tour.next());
    run((tour) => tour.previous());
    run((tour) => tour.next());
    run((tour) => tour.next());
    expect(completions()).toBe(1);
    run((tour) => tour.start(room, 'ex-3'));
    run((tour) => tour.next());
    expect(completions()).toBe(2);
  });
});
