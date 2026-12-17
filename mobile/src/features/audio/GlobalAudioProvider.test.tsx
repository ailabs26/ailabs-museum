import { act, renderHook } from '@testing-library/react-native';
import { Audio, type AVPlaybackStatus } from 'expo-av';
import type { ReactNode } from 'react';
import { GlobalAudioProvider, useOptionalGlobalAudio, type AudioClaim } from './GlobalAudioProvider';

jest.mock('expo-av', () => ({
  Audio: {
    setAudioModeAsync: jest.fn(async () => undefined),
    Sound: { createAsync: jest.fn() },
  },
}));

const createAsync = jest.mocked(Audio.Sound.createAsync);

function mockSound() {
  let report: ((status: AVPlaybackStatus) => void) | undefined;
  const sound = {
    setOnPlaybackStatusUpdate: jest.fn(),
    unloadAsync: jest.fn(async () => undefined),
    playAsync: jest.fn(async () => {
      report?.({ isLoaded: true, isPlaying: true, shouldPlay: true, positionMillis: 0, durationMillis: 60_000 } as AVPlaybackStatus);
    }),
    pauseAsync: jest.fn(async () => {
      report?.({ isLoaded: true, isPlaying: false, shouldPlay: false, positionMillis: 0, durationMillis: 60_000 } as AVPlaybackStatus);
    }),
    replayAsync: jest.fn(async () => undefined),
    setPositionAsync: jest.fn(async () => undefined),
    setRateAsync: jest.fn(async () => undefined),
  };
  createAsync.mockImplementationOnce(async (_source, initial, onStatus) => {
    report = onStatus ?? undefined;
    const shouldPlay = Boolean((initial as { shouldPlay?: boolean }).shouldPlay);
    return {
      sound,
      status: { isLoaded: true, isPlaying: shouldPlay, shouldPlay, positionMillis: 0, durationMillis: 60_000 },
    } as unknown as Awaited<ReturnType<typeof createAsync>>;
  });
  return sound;
}

const wrapper = ({ children }: { children: ReactNode }) => <GlobalAudioProvider>{children}</GlobalAudioProvider>;

const claimFor = (id: string, extra: Partial<AudioClaim> = {}): AudioClaim => ({
  key: `${id}:vi`,
  audio: { audio: { url: `${id}.mp3`, mimeType: 'audio/mpeg' }, subtitle: null, transcript: null },
  track: { exhibitId: id, roomSlug: 'gom', exhibitTitle: `Hiện vật ${id}`, locale: 'vi' },
  ...extra,
});

async function setup() {
  const hook = renderHook(() => useOptionalGlobalAudio()!, { wrapper });
  await act(async () => undefined);
  return hook;
}

beforeEach(() => createAsync.mockReset());

it('is absent outside the provider so players keep their own session', () => {
  const { result } = renderHook(() => useOptionalGlobalAudio());
  expect(result.current).toBeNull();
});

it('preloads a claimed track without playing and releases it when the listener never pressed play', async () => {
  const sound = mockSound();
  const { result } = await setup();
  await act(async () => result.current.claim(claimFor('a')));
  expect(createAsync).toHaveBeenCalledWith({ uri: 'a.mp3' }, { shouldPlay: false }, expect.any(Function));
  expect(result.current.activeTrack?.exhibitTitle).toBe('Hiện vật a');
  expect(result.current.started).toBe(false);

  await act(async () => result.current.release('a:vi'));
  expect(result.current.activeKey).toBeNull();
  expect(sound.unloadAsync).toHaveBeenCalled();
});

it('keeps a started track alive after release and refuses a silent preload from another exhibit', async () => {
  const sound = mockSound();
  const { result } = await setup();
  await act(async () => result.current.claim(claimFor('a')));
  await act(async () => { await result.current.togglePlay(); });
  expect(sound.playAsync).toHaveBeenCalledTimes(1);
  expect(result.current.started).toBe(true);
  expect(result.current.state.playRequested).toBe(true);

  await act(async () => result.current.release('a:vi'));
  await act(async () => result.current.claim(claimFor('b')));
  expect(result.current.activeKey).toBe('a:vi');
  expect(sound.unloadAsync).not.toHaveBeenCalled();
  expect(createAsync).toHaveBeenCalledTimes(1);
});

it('switches to another exhibit when the listener presses play there, and starts it immediately', async () => {
  const first = mockSound();
  const { result } = await setup();
  await act(async () => result.current.claim(claimFor('a')));
  await act(async () => { await result.current.togglePlay(); });

  mockSound();
  await act(async () => result.current.claim(claimFor('b', { autoplay: true })));
  expect(first.unloadAsync).toHaveBeenCalled();
  expect(createAsync).toHaveBeenLastCalledWith({ uri: 'b.mp3' }, { shouldPlay: true }, expect.any(Function));
  expect(result.current.activeTrack?.exhibitId).toBe('b');
  expect(result.current.started).toBe(true);
});

it('pauses for AR and stops on close', async () => {
  const sound = mockSound();
  const { result } = await setup();
  await act(async () => result.current.claim(claimFor('a')));
  await act(async () => { await result.current.togglePlay(); });
  await act(async () => { await result.current.pause(); });
  expect(sound.pauseAsync).toHaveBeenCalledTimes(1);
  await act(async () => { await result.current.pause(); });
  expect(sound.pauseAsync).toHaveBeenCalledTimes(1);

  await act(async () => result.current.stop());
  expect(result.current.activeTrack).toBeNull();
  expect(sound.unloadAsync).toHaveBeenCalled();
});

it('updates the display label for the same track without reloading it', async () => {
  mockSound();
  const { result } = await setup();
  await act(async () => result.current.claim(claimFor('a')));
  await act(async () => result.current.claim(claimFor('a', {
    track: { exhibitId: 'a', exhibitTitle: 'Exhibit a', locale: 'vi' },
  })));
  expect(createAsync).toHaveBeenCalledTimes(1);
  expect(result.current.activeTrack?.exhibitTitle).toBe('Exhibit a');
});
