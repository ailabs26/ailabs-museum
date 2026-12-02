import { GuidedDwellClock } from './guidedDwellClock';

describe('GuidedDwellClock', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('counts down 15s and fires onElapsed once', () => {
    let clockNow = 1000;
    const clock = new GuidedDwellClock(() => clockNow);
    const onElapsed = jest.fn();

    clock.start('room:exhibit-1', onElapsed);
    expect(clock.remaining('room:exhibit-1')).toBe(15_000);

    clockNow += 14_999;
    jest.advanceTimersByTime(14_999);
    expect(onElapsed).not.toHaveBeenCalled();

    clockNow += 1;
    jest.advanceTimersByTime(1);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('preserves remaining time across pause and resume', () => {
    let clockNow = 0;
    const clock = new GuidedDwellClock(() => clockNow);
    const onElapsed = jest.fn();

    clock.start('room:exhibit-1', onElapsed);
    clockNow += 6_000;
    jest.advanceTimersByTime(6_000);
    clock.pause();

    expect(clock.remaining('room:exhibit-1')).toBe(9_000);

    clockNow += 20_000;
    jest.advanceTimersByTime(20_000);
    expect(onElapsed).not.toHaveBeenCalled();

    clock.start('room:exhibit-1', onElapsed);
    clockNow += 9_000;
    jest.advanceTimersByTime(9_000);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it('resets when key changes or disposed', () => {
    const clock = new GuidedDwellClock(() => Date.now());
    const onElapsed = jest.fn();

    clock.start('room:exhibit-1', onElapsed);
    clock.start('room:exhibit-2', onElapsed);
    expect(clock.remaining('room:exhibit-1')).toBeNull();
    expect(clock.remaining('room:exhibit-2')).toBe(15_000);

    clock.dispose();
    jest.advanceTimersByTime(15_000);
    expect(onElapsed).not.toHaveBeenCalled();
  });
});
