import { DEFAULT_GUIDED_DWELL_MS, GuidedDwellClock } from './guidedDwellClock';

describe('GuidedDwellClock', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('counts down the full DEFAULT_GUIDED_DWELL_MS to 1ms precision and fires onElapsed once', () => {
    let clockNow = 1_000;
    const clock = new GuidedDwellClock(() => clockNow);
    const onElapsed = jest.fn();

    clock.start('room:exhibit-1', onElapsed);
    expect(clock.remaining('room:exhibit-1')).toBe(DEFAULT_GUIDED_DWELL_MS);

    clockNow += DEFAULT_GUIDED_DWELL_MS - 1;
    jest.advanceTimersByTime(DEFAULT_GUIDED_DWELL_MS - 1);
    expect(onElapsed).not.toHaveBeenCalled();
    expect(clock.remaining('room:exhibit-1')).toBe(1);

    clockNow += 1;
    jest.advanceTimersByTime(1);
    expect(onElapsed).toHaveBeenCalledTimes(1);

    clockNow += 30_000;
    jest.advanceTimersByTime(30_000);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('preserves remaining time across single and multi-cycle pause and resume on the same stepKey', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const onElapsed = jest.fn();

    // First viewing slice: 6s of 15s -> 9s remaining.
    clock.start('room:exhibit-1', onElapsed);
    clockNow += 6_000;
    jest.advanceTimersByTime(6_000);
    clock.pause();
    expect(clock.remaining('room:exhibit-1')).toBe(9_000);

    // Waiting arbitrarily long while paused never triggers onElapsed.
    clockNow += 30_000;
    jest.advanceTimersByTime(30_000);
    expect(onElapsed).not.toHaveBeenCalled();

    // Second viewing slice: 4s of 9s -> 5s remaining.
    clock.start('room:exhibit-1', onElapsed);
    clockNow += 4_000;
    jest.advanceTimersByTime(4_000);
    clock.pause();
    expect(clock.remaining('room:exhibit-1')).toBe(5_000);

    // Final resume: 4,999ms does not fire; +1ms fires once.
    clock.start('room:exhibit-1', onElapsed);
    clockNow += 4_999;
    jest.advanceTimersByTime(4_999);
    expect(onElapsed).not.toHaveBeenCalled();

    clockNow += 1;
    jest.advanceTimersByTime(1);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('does not fire while paused when zero remaining is reached right before pause, then fires upon resume', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const onElapsed = jest.fn();

    clock.start('room:exhibit-1', onElapsed);
    clockNow += DEFAULT_GUIDED_DWELL_MS;
    clock.pause();

    expect(clock.remaining('room:exhibit-1')).toBe(0);
    jest.advanceTimersByTime(30_000);
    expect(onElapsed).not.toHaveBeenCalled();

    clock.start('room:exhibit-1', onElapsed);
    jest.runOnlyPendingTimers();
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('resets to full dwell duration and cancels previous callback when stepKey changes', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const firstCallback = jest.fn();
    const secondCallback = jest.fn();

    clock.start('room:exhibit-1', firstCallback);
    clockNow += 10_000;
    jest.advanceTimersByTime(10_000);

    clock.start('room:exhibit-2', secondCallback);
    expect(clock.remaining('room:exhibit-1')).toBeNull();
    expect(clock.remaining('room:exhibit-2')).toBe(DEFAULT_GUIDED_DWELL_MS);

    clockNow += 14_999;
    jest.advanceTimersByTime(14_999);
    expect(firstCallback).not.toHaveBeenCalled();
    expect(secondCallback).not.toHaveBeenCalled();

    clockNow += 1;
    jest.advanceTimersByTime(1);
    expect(firstCallback).not.toHaveBeenCalled();
    expect(secondCallback).toHaveBeenCalledTimes(1);
  });

  it('updates the callback reference without resetting the active deadline when start is called again for the same key', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const staleCallback = jest.fn();
    const freshCallback = jest.fn();

    clock.start('room:exhibit-1', staleCallback);
    clockNow += 5_000;
    jest.advanceTimersByTime(5_000);

    clock.start('room:exhibit-1', freshCallback);
    expect(clock.remaining('room:exhibit-1')).toBe(10_000);

    clockNow += 10_000;
    jest.advanceTimersByTime(10_000);
    expect(staleCallback).not.toHaveBeenCalled();
    expect(freshCallback).toHaveBeenCalledTimes(1);
  });

  it('cancels active timers cleanly on reset(null) and dispose() without leaking late callbacks', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const onResetCallback = jest.fn();
    const onDisposeCallback = jest.fn();

    clock.start('room:exhibit-1', onResetCallback);
    clockNow += 7_000;
    jest.advanceTimersByTime(7_000);
    clock.reset(null);
    expect(clock.remaining('room:exhibit-1')).toBeNull();

    clockNow += 20_000;
    jest.advanceTimersByTime(20_000);
    expect(onResetCallback).not.toHaveBeenCalled();

    clock.start('room:exhibit-2', onDisposeCallback);
    clock.dispose();
    expect(clock.remaining('room:exhibit-2')).toBeNull();

    clockNow += 20_000;
    jest.advanceTimersByTime(20_000);
    expect(onDisposeCallback).not.toHaveBeenCalled();
  });

  it('uses monotonic performance.now by default and falls back safely to Date.now when performance is unavailable', () => {
    const defaultClock = new GuidedDwellClock();
    const onElapsed = jest.fn();
    defaultClock.start('room:mono', onElapsed);
    jest.advanceTimersByTime(6_000);
    defaultClock.pause();
    expect(defaultClock.remaining('room:mono')).toBe(9_000);
    defaultClock.start('room:mono', onElapsed);
    jest.advanceTimersByTime(9_000);
    expect(onElapsed).toHaveBeenCalledTimes(1);

    const originalPerformance = globalThis.performance;
    Object.defineProperty(globalThis, 'performance', {
      value: undefined,
      configurable: true,
    });
    try {
      const fallbackClock = new GuidedDwellClock();
      const onFallbackElapsed = jest.fn();
      fallbackClock.start('room:fallback', onFallbackElapsed);
      jest.advanceTimersByTime(4_000);
      fallbackClock.pause();
      expect(fallbackClock.remaining('room:fallback')).toBe(11_000);
      fallbackClock.dispose();
    } finally {
      Object.defineProperty(globalThis, 'performance', {
        value: originalPerformance,
        configurable: true,
      });
    }
  });
});
