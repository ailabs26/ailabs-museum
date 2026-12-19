import { act, renderHook } from '@testing-library/react-native';
import { Audio, type AVPlaybackStatus } from 'expo-av';
import { useAudioGuide } from './useAudioGuide';

jest.mock('expo-av', () => ({
  Audio: {
    setAudioModeAsync: jest.fn(async () => undefined),
    Sound: { createAsync: jest.fn() },
  },
}));

const createAsync = jest.mocked(Audio.Sound.createAsync);

function deferredLoad() {
  const sound = {
    setOnPlaybackStatusUpdate: jest.fn(),
    unloadAsync: jest.fn(async () => undefined),
    playAsync: jest.fn<Promise<void>, []>(async () => undefined),
    pauseAsync: jest.fn(async () => undefined),
    replayAsync: jest.fn(async () => undefined),
    setPositionAsync: jest.fn<Promise<void>, [number]>(async () => undefined),
    setRateAsync: jest.fn(async () => undefined),
  };
  let report: ((status: AVPlaybackStatus) => void) | undefined;
  let resolve!: (value: Awaited<ReturnType<typeof createAsync>>) => void;
  let reject!: (error: Error) => void;
  const pending = new Promise<Awaited<ReturnType<typeof createAsync>>>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  createAsync.mockImplementationOnce((_source, _initial, onStatus) => {
    report = onStatus ?? undefined;
    return pending;
  });
  return {
    sound,
    report: (positionMillis: number, isPlaying = false, shouldPlay = isPlaying) => report?.({
      isLoaded: true, isPlaying, shouldPlay, positionMillis, durationMillis: 60_000,
    } as AVPlaybackStatus),
    finish: () => resolve({ sound } as unknown as Awaited<ReturnType<typeof createAsync>>),
    fail: () => reject(new Error('Native load failed')),
  };
}

beforeEach(() => createAsync.mockReset());

it('unloads before detaching the callback so expo-av does not query native status during cleanup', async () => {
  const load = deferredLoad();
  const { unmount } = renderHook(() => useAudioGuide('vi.mp3'));
  await act(async () => undefined);
  await act(async () => load.finish());

  await act(async () => unmount());

  const [unloadOrder] = load.sound.unloadAsync.mock.invocationCallOrder;
  const [detachOrder] = load.sound.setOnPlaybackStatusUpdate.mock.invocationCallOrder;
  expect(unloadOrder).toBeLessThan(detachOrder!);
});

it('surfaces an active load failure and ignores a stale load failure', async () => {
  const vi = deferredLoad();
  const en = deferredLoad();
  const failed = deferredLoad();
  const { result, rerender } = renderHook(({ uri }) => useAudioGuide(uri), {
    initialProps: { uri: 'vi.mp3' },
  });
  await act(async () => undefined);

  rerender({ uri: 'en.mp3' });
  await act(async () => undefined);
  await act(async () => {
    en.report(12_000);
    en.finish();
    vi.fail();
  });
  expect(result.current).toMatchObject({ isLoaded: true, positionMillis: 12_000, error: false });

  rerender({ uri: 'broken.mp3' });
  await act(async () => undefined);
  await act(async () => failed.fail());
  expect(result.current).toMatchObject({ isLoaded: false, positionMillis: 0, error: true });
});

it('ignores stale VI callbacks after EN loads and disposes each sound once', async () => {
  const vi = deferredLoad();
  const en = deferredLoad();
  const { result, rerender, unmount } = renderHook(({ uri }) => useAudioGuide(uri), {
    initialProps: { uri: 'vi.mp3' },
  });
  await act(async () => undefined);

  rerender({ uri: 'en.mp3' });
  await act(async () => undefined);
  await act(async () => {
    en.report(12_000);
    en.finish();
  });
  await act(async () => {
    vi.report(44_000, true);
    vi.finish();
  });

  expect(result.current).toMatchObject({ isLoaded: true, isPlaying: false, positionMillis: 12_000 });
  expect(vi.sound.setOnPlaybackStatusUpdate).toHaveBeenCalledWith(null);
  expect(vi.sound.unloadAsync).toHaveBeenCalledTimes(1);
  expect(en.sound.unloadAsync).not.toHaveBeenCalled();

  unmount();
  expect(en.sound.setOnPlaybackStatusUpdate).toHaveBeenCalledWith(null);
  expect(en.sound.unloadAsync).toHaveBeenCalledTimes(1);
});

it('cleans up every pending sound when VI → EN → VI unmounts before loading', async () => {
  const loads = [deferredLoad(), deferredLoad(), deferredLoad()];
  const { rerender, unmount } = renderHook(({ uri }) => useAudioGuide(uri), {
    initialProps: { uri: 'vi.mp3' },
  });
  await act(async () => undefined);
  rerender({ uri: 'en.mp3' });
  await act(async () => undefined);
  rerender({ uri: 'vi.mp3' });
  await act(async () => undefined);

  expect(createAsync.mock.calls.map(([source, initial]) => [source, initial])).toEqual([
    [{ uri: 'vi.mp3' }, { shouldPlay: false }],
    [{ uri: 'en.mp3' }, { shouldPlay: false }],
    [{ uri: 'vi.mp3' }, { shouldPlay: false }],
  ]);

  unmount();
  await act(async () => {
    for (const load of loads) {
      load.report(17_000);
      load.finish();
    }
  });
  for (const { sound } of loads) {
    expect(sound.setOnPlaybackStatusUpdate).toHaveBeenCalledWith(null);
    expect(sound.unloadAsync).toHaveBeenCalledTimes(1);
    expect(sound.playAsync).not.toHaveBeenCalled();
  }
});

it('handles playback and seek rejections and preserves position clamping and replay', async () => {
  const load = deferredLoad();
  const { result } = renderHook(() => useAudioGuide('vi.mp3'));
  await act(async () => undefined);
  await act(async () => {
    load.report(0);
    load.finish();
  });

  load.sound.playAsync.mockRejectedValueOnce(new Error('Native playback failed'));
  await act(() => result.current.togglePlay());
  expect(result.current.error).toBe(true);

  act(() => load.report(2_000));
  load.sound.setPositionAsync.mockRejectedValueOnce(new Error('Native seek failed'));
  await act(() => result.current.seekBy(-10_000));
  expect(load.sound.setPositionAsync).toHaveBeenLastCalledWith(0);
  expect(result.current.error).toBe(true);

  act(() => load.report(60_000));
  await act(() => result.current.seekBy(10_000));
  expect(load.sound.setPositionAsync).toHaveBeenLastCalledWith(60_000);
  await act(() => result.current.togglePlay());
  expect(load.sound.replayAsync).toHaveBeenCalledTimes(1);
});

it('waits for ownership before exposing a ready status and ignores commands while loading', async () => {
  const load = deferredLoad();
  const { result } = renderHook(() => useAudioGuide('vi.mp3'));
  await act(async () => undefined);
  act(() => load.report(1000));
  expect(result.current.isLoaded).toBe(false);
  await act(() => result.current.togglePlay());
  expect(load.sound.playAsync).not.toHaveBeenCalled();
  await act(async () => load.finish());
  expect(result.current).toMatchObject({ isLoaded: true, positionMillis: 1000 });
});

it('unloads on blur, resumes without playing, and changes owners for the same URI in a different exhibit', async () => {
  const first = deferredLoad();
  const resumed = deferredLoad();
  const next = deferredLoad();
  const { result, rerender } = renderHook(({ active, sessionKey }) => useAudioGuide('same.mp3', { active, sessionKey }), {
    initialProps: { active: true, sessionKey: 'exhibit-1' },
  });
  await act(async () => undefined);
  await act(async () => { first.report(1200, true); first.finish(); });
  rerender({ active: false, sessionKey: 'exhibit-1' });
  expect(result.current.isPlaying).toBe(false);
  expect(first.sound.unloadAsync).toHaveBeenCalledTimes(1);
  rerender({ active: true, sessionKey: 'exhibit-1' });
  await act(async () => undefined);
  await act(async () => { resumed.report(0); resumed.finish(); });
  expect(resumed.sound.playAsync).not.toHaveBeenCalled();
  rerender({ active: true, sessionKey: 'exhibit-2' });
  await act(async () => undefined);
  await act(async () => { next.report(0); next.finish(); });
  expect(resumed.sound.unloadAsync).toHaveBeenCalledTimes(1);
  expect(createAsync).toHaveBeenCalledTimes(3);
});

it('blocks a second audio command until the first one completes', async () => {
  const load = deferredLoad();
  const { result } = renderHook(() => useAudioGuide('vi.mp3'));
  await act(async () => undefined);
  await act(async () => { load.report(0); load.finish(); });
  let release!: () => void;
  load.sound.playAsync.mockReturnValueOnce(new Promise((resolve) => { release = resolve; }));
  await act(async () => {
    void result.current.togglePlay();
    void result.current.togglePlay();
    void result.current.seekBy(10000);
  });
  expect(load.sound.playAsync).toHaveBeenCalledTimes(1);
  expect(load.sound.setPositionAsync).not.toHaveBeenCalled();
  await act(async () => release());
});

it('can pause a buffering track before it emits audible playback', async () => {
  const load = deferredLoad();
  const { result } = renderHook(() => useAudioGuide('vi.mp3'));
  await act(async () => undefined);
  await act(async () => { load.report(500, false, true); load.finish(); });
  await act(() => result.current.togglePlay());
  expect(load.sound.pauseAsync).toHaveBeenCalledTimes(1);
  expect(load.sound.playAsync).not.toHaveBeenCalled();
  act(() => load.report(60_000, false, true));
  await act(() => result.current.togglePlay());
  expect(load.sound.replayAsync).toHaveBeenCalledTimes(1);
});

it('changes the playback rate on the loaded sound and keeps it, pitch-corrected, for the next track', async () => {
  const vi = deferredLoad();
  const en = deferredLoad();
  const { result, rerender } = renderHook(({ uri }) => useAudioGuide(uri), { initialProps: { uri: 'vi.mp3' } });
  expect(result.current.rate).toBe(1);
  await act(async () => undefined);
  await act(async () => {
    vi.report(0);
    vi.finish();
  });

  await act(async () => { await result.current.setRate(1.25); });
  expect(result.current.rate).toBe(1.25);
  expect(vi.sound.setRateAsync).toHaveBeenCalledWith(1.25, true, undefined);

  rerender({ uri: 'en.mp3' });
  await act(async () => undefined);
  expect(createAsync).toHaveBeenLastCalledWith(
    { uri: 'en.mp3' }, expect.objectContaining({ shouldPlay: false, rate: 1.25, shouldCorrectPitch: true }), expect.any(Function),
  );
  expect(result.current.rate).toBe(1.25);
  await act(async () => { await result.current.setRate(0.8); });
  // Chưa nạp xong: chỉ ghi nhớ, không gọi native.
  expect(en.sound.setRateAsync).not.toHaveBeenCalled();
  expect(result.current.rate).toBe(0.8);
});

it('starts playback on load when autoplay is requested, without reloading when the flag flips', async () => {
  const load = deferredLoad();
  const { rerender } = renderHook(({ autoplay }) => useAudioGuide('vi.mp3', { autoplay }), {
    initialProps: { autoplay: true },
  });
  await act(async () => undefined);
  expect(createAsync).toHaveBeenCalledWith({ uri: 'vi.mp3' }, { shouldPlay: true }, expect.any(Function));
  rerender({ autoplay: false });
  await act(async () => load.finish());
  expect(createAsync).toHaveBeenCalledTimes(1);
});

describe('changing only the source of the same recording', () => {
  const setup = (initialProps: { uri: string; sessionKey: string; retryKey?: number; autoplay?: boolean }) =>
    renderHook(({ uri, ...options }: typeof initialProps) => useAudioGuide(uri, options), { initialProps });
  const lastLoad = () => createAsync.mock.calls.at(-1)!.slice(0, 2);

  it('continues playing from the same position', async () => {
    const stream = deferredLoad();
    deferredLoad();
    const { rerender } = setup({ uri: 'stream.mp3', sessionKey: 'a:vi' });
    await act(async () => undefined);
    await act(async () => { stream.report(30_000, true); stream.finish(); });
    rerender({ uri: 'file.mp3', sessionKey: 'a:vi' });
    await act(async () => undefined);
    expect(lastLoad()).toEqual([{ uri: 'file.mp3' }, { shouldPlay: true, positionMillis: 30_000 }]);
  });

  it('stays paused where the listener paused, even if the session began with autoplay', async () => {
    const stream = deferredLoad();
    deferredLoad();
    const { rerender } = setup({ uri: 'stream.mp3', sessionKey: 'a:vi', autoplay: true });
    await act(async () => undefined);
    await act(async () => { stream.report(30_000); stream.finish(); });
    rerender({ uri: 'file.mp3', sessionKey: 'a:vi', autoplay: true });
    await act(async () => undefined);
    expect(lastLoad()).toEqual([{ uri: 'file.mp3' }, { shouldPlay: false, positionMillis: 30_000 }]);
  });

  it('still honours autoplay when the first source never loaded', async () => {
    deferredLoad();
    deferredLoad();
    const { rerender } = setup({ uri: 'stream.mp3', sessionKey: 'a:vi', autoplay: true });
    await act(async () => undefined);
    rerender({ uri: 'file.mp3', sessionKey: 'a:vi', autoplay: true });
    await act(async () => undefined);
    expect(lastLoad()).toEqual([{ uri: 'file.mp3' }, { shouldPlay: true }]);
  });

  it('starts over after the recording ended, and for another recording or a retry', async () => {
    const loads = [deferredLoad(), deferredLoad(), deferredLoad(), deferredLoad()];
    const { rerender } = setup({ uri: 'stream.mp3', sessionKey: 'a:vi' });
    await act(async () => undefined);
    await act(async () => { loads[0]!.report(60_000); loads[0]!.finish(); });
    rerender({ uri: 'file.mp3', sessionKey: 'a:vi' });
    await act(async () => undefined);
    expect(lastLoad()).toEqual([{ uri: 'file.mp3' }, { shouldPlay: false }]);

    await act(async () => { loads[1]!.report(20_000, true); loads[1]!.finish(); });
    rerender({ uri: 'other.mp3', sessionKey: 'a:en' });
    await act(async () => undefined);
    expect(lastLoad()).toEqual([{ uri: 'other.mp3' }, { shouldPlay: false }]);

    await act(async () => { loads[2]!.report(20_000, true); loads[2]!.finish(); });
    rerender({ uri: 'other.mp3', sessionKey: 'a:en', retryKey: 1 });
    await act(async () => undefined);
    expect(lastLoad()).toEqual([{ uri: 'other.mp3' }, { shouldPlay: false }]);
  });
});
