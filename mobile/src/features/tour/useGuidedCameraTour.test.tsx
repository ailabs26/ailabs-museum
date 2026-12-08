import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { DEFAULT_GUIDED_DWELL_MS } from './guidedDwellClock';
import { GuidedTourProvider } from './GuidedTourProvider';
import { useGuidedCameraTour } from './useGuidedCameraTour';

const threeStepRoom = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'rotunda',
  exhibits: [
    { id: 'ex-second', displayOrder: 5 },
    { id: 'ex-third', displayOrder: 20 },
    { id: 'ex-first', displayOrder: 1 },
  ],
};

function Wrapper({ children }: { children: ReactNode }) {
  return <GuidedTourProvider>{children}</GuidedTourProvider>;
}

describe('useGuidedCameraTour', () => {
  let appStateListeners: ((state: AppStateStatus) => void)[] = [];
  let addListenerSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    appStateListeners = [];
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    addListenerSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateListeners.push(listener as (state: AppStateStatus) => void);
      return {
        remove: () => {
          appStateListeners = appStateListeners.filter((item) => item !== listener);
        },
      } as ReturnType<typeof AppState.addEventListener>;
    });
  });

  afterEach(() => {
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    addListenerSpy.mockRestore();
    jest.useRealTimers();
  });

  it('gates start() until room has exhibits, isOpen is true, camera is ready, and AppState is active', () => {
    const onSelect = jest.fn();

    // Empty room -> canStart is false and start() is a no-op.
    const emptyHook = renderHook(
      () => useGuidedCameraTour({ id: 'r-empty', slug: 'empty', exhibits: [] }, true, onSelect),
      { wrapper: Wrapper },
    );
    act(() => {
      emptyHook.result.current.camera.onReady(true);
      emptyHook.result.current.start();
    });
    expect(emptyHook.result.current.canStart).toBe(false);
    expect(emptyHook.result.current.tour.status).toBe('idle');
    expect(emptyHook.result.current.camera.request).toBeNull();
    emptyHook.unmount();

    // Valid room, but !ready or !isOpen or AppState background -> start() does not launch.
    const { result, rerender, unmount } = renderHook(
      ({ isOpen }: { isOpen: boolean }) => useGuidedCameraTour(threeStepRoom, isOpen, onSelect),
      { initialProps: { isOpen: false }, wrapper: Wrapper },
    );

    expect(result.current.canStart).toBe(true);
    expect(result.current.ready).toBe(false);

    // Not ready + closed
    act(() => {
      result.current.start();
    });
    expect(result.current.tour.status).toBe('idle');

    // Ready, but still closed (isOpen = false)
    act(() => {
      result.current.camera.onReady(true);
    });
    act(() => {
      result.current.start();
    });
    expect(result.current.tour.status).toBe('idle');

    // Open + ready, but AppState is backgrounded
    rerender({ isOpen: true });
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    act(() => {
      result.current.start();
    });
    expect(result.current.tour.status).toBe('idle');

    // Restore AppState to active -> start() launches cleanly.
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    act(() => {
      result.current.start();
    });
    expect(result.current.tour.status).toBe('running');
    expect(result.current.phase).toBe('moving');
    expect(result.current.camera.request).toEqual({ exhibitId: 'ex-first' });
    unmount();
  });

  it('progresses end-to-end through all sorted tour steps with 15s dwell to completion (AC: Tour chạy qua các bước)', () => {
    const onSelect = jest.fn();
    const { result } = renderHook(() => useGuidedCameraTour(threeStepRoom, true, onSelect), {
      wrapper: Wrapper,
    });

    act(() => {
      result.current.camera.onReady(true);
    });
    act(() => {
      result.current.start();
    });

    const expectedOrder = ['ex-first', 'ex-second', 'ex-third'];
    expect(result.current.tour.steps.map((s) => s.exhibitId)).toEqual(expectedOrder);

    for (let index = 0; index < expectedOrder.length; index++) {
      const exhibitId = expectedOrder[index]!;
      const req = result.current.camera.request;
      expect(req).toEqual({ exhibitId });
      expect(result.current.phase).toBe('moving');
      expect(result.current.camera.hasSession).toBe(true);
      expect(result.current.camera.isCurrent(req!)).toBe(true);

      act(() => {
        result.current.camera.onMoving(req!);
        result.current.camera.onResult(req!, 'arrived');
      });

      expect(onSelect).toHaveBeenLastCalledWith(exhibitId);
      expect(onSelect).toHaveBeenCalledTimes(index + 1);
      expect(result.current.phase).toBe('viewing');

      // 1ms short of dwell -> still viewing current exhibit.
      act(() => {
        jest.advanceTimersByTime(DEFAULT_GUIDED_DWELL_MS - 1);
      });
      expect(result.current.tour.currentStep?.exhibitId).toBe(exhibitId);
      expect(result.current.phase).toBe('viewing');

      // Final 1ms -> advances to next step, or completes after last step.
      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(result.current.camera.isCurrent(req!)).toBe(false);
    }

    expect(result.current.tour.status).toBe('completed');
    expect(result.current.phase).toBe('completed');
    expect(result.current.camera.request).toBeNull();
    expect(result.current.camera.hasSession).toBe(true);
    expect(onSelect.mock.calls.map(([id]) => id)).toEqual(expectedOrder);
  });

  it('pauses during moving or viewing and resumes with exact remaining dwell time after re-arrival', () => {
    const onSelect = jest.fn();
    const { result } = renderHook(() => useGuidedCameraTour(threeStepRoom, true, onSelect), {
      wrapper: Wrapper,
    });

    act(() => {
      result.current.camera.onReady(true);
    });
    act(() => {
      result.current.start();
    });

    // 1. Pause via manual takeover while moving to step 1.
    const movingReq = result.current.camera.request!;
    act(() => {
      result.current.camera.onManual();
      expect(result.current.camera.isCurrent(movingReq)).toBe(false);
    });
    expect(result.current.tour.status).toBe('paused');
    expect(result.current.phase).toBe('paused');
    expect(result.current.camera.request).toBeNull();

    // 2. Resume at step 1, arrive, view for 6s of 15s, then pause.
    act(() => {
      result.current.tour.resume();
    });
    const step1Req = result.current.camera.request!;
    expect(step1Req).toEqual({ exhibitId: 'ex-first' });
    expect(step1Req).not.toBe(movingReq);

    act(() => {
      result.current.camera.onResult(step1Req, 'arrived');
    });
    expect(result.current.phase).toBe('viewing');

    act(() => {
      jest.advanceTimersByTime(6_000);
    });
    act(() => {
      result.current.pause();
    });
    expect(result.current.phase).toBe('paused');
    expect(result.current.camera.request).toBeNull();

    // Waiting 30s while paused never advances the step.
    act(() => {
      jest.advanceTimersByTime(30_000);
    });
    expect(result.current.tour.currentStep?.exhibitId).toBe('ex-first');

    // 3. Resume at step 1 -> new request issued -> upon arrival, exactly 9,000ms remain!
    act(() => {
      result.current.tour.resume();
    });
    const resumedReq = result.current.camera.request!;
    expect(resumedReq).toEqual({ exhibitId: 'ex-first' });
    expect(resumedReq).not.toBe(step1Req);
    expect(result.current.phase).toBe('moving');

    act(() => {
      result.current.camera.onResult(resumedReq, 'arrived');
    });
    expect(result.current.phase).toBe('viewing');

    act(() => {
      jest.advanceTimersByTime(8_999);
    });
    expect(result.current.tour.currentStep?.exhibitId).toBe('ex-first');

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.tour.currentStep?.exhibitId).toBe('ex-second');
    expect(result.current.phase).toBe('moving');
  });

  it('deduplicates repeated onResult calls per arrival and suspends dwell when onMoving replans', () => {
    const onSelect = jest.fn();
    const { result } = renderHook(() => useGuidedCameraTour(threeStepRoom, true, onSelect), {
      wrapper: Wrapper,
    });

    act(() => {
      result.current.camera.onReady(true);
    });
    act(() => {
      result.current.start();
    });
    const req1 = result.current.camera.request!;

    // Duplicate arrival callback for the exact same request fires onSelect only once.
    act(() => {
      result.current.camera.onResult(req1, 'arrived');
      result.current.camera.onResult(req1, 'arrived');
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe('viewing');

    // View 5s, then camera replans (e.g. late GLB bounds / resize) and calls onMoving(req1).
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    act(() => {
      result.current.camera.onMoving(req1);
    });
    expect(result.current.phase).toBe('moving');

    // Dwell stays suspended while replanned motion is in flight.
    act(() => {
      jest.advanceTimersByTime(20_000);
    });
    expect(result.current.tour.currentStep?.exhibitId).toBe('ex-first');

    // Replanned motion arrives -> continues remaining 10s dwell.
    act(() => {
      result.current.camera.onResult(req1, 'arrived');
    });
    expect(result.current.phase).toBe('viewing');
    act(() => {
      jest.advanceTimersByTime(10_000);
    });
    expect(result.current.tour.currentStep?.exhibitId).toBe('ex-second');
  });

  it('rejects stale camera callbacks synchronously in the same tick across rapid Next, Previous, GoTo, and Exit', () => {
    const onSelect = jest.fn();
    const { result } = renderHook(() => useGuidedCameraTour(threeStepRoom, true, onSelect), {
      wrapper: Wrapper,
    });

    act(() => {
      result.current.camera.onReady(true);
    });
    act(() => {
      result.current.start();
    });

    // Rapid Next in the same synchronous tick as a late arrival from step 1.
    const staleStep1 = result.current.camera.request!;
    act(() => {
      result.current.tour.next();
      expect(result.current.camera.isCurrent(staleStep1)).toBe(false);
      result.current.camera.onResult(staleStep1, 'arrived');
      result.current.camera.onMoving(staleStep1);
    });

    expect(onSelect).not.toHaveBeenCalled();
    expect(result.current.camera.request).toEqual({ exhibitId: 'ex-second' });
    expect(result.current.phase).toBe('moving');

    // Rapid GoTo and Previous in the same synchronous tick.
    const staleStep2 = result.current.camera.request!;
    act(() => {
      result.current.tour.goTo('ex-third');
      expect(result.current.camera.isCurrent(staleStep2)).toBe(false);
      result.current.camera.onResult(staleStep2, 'arrived');
    });
    expect(onSelect).not.toHaveBeenCalled();
    expect(result.current.camera.request).toEqual({ exhibitId: 'ex-third' });

    const staleStep3 = result.current.camera.request!;
    act(() => {
      result.current.tour.previous();
      expect(result.current.camera.isCurrent(staleStep3)).toBe(false);
      result.current.camera.onResult(staleStep3, 'arrived');
    });
    expect(onSelect).not.toHaveBeenCalled();
    expect(result.current.camera.request).toEqual({ exhibitId: 'ex-second' });

    // Exit invalidates active request immediately in the same tick.
    const activeBeforeExit = result.current.camera.request!;
    act(() => {
      result.current.tour.exit();
      expect(result.current.camera.isCurrent(activeBeforeExit)).toBe(false);
      result.current.camera.onResult(activeBeforeExit, 'arrived');
    });
    expect(onSelect).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
    expect(result.current.camera.request).toBeNull();
  });
});
