import { useLayoutEffect, useRef, useState } from 'react';
import { Audio, type AVPlaybackStatus } from 'expo-av';

export interface AudioGuideState {
  isLoaded: boolean;
  isPlaying: boolean;
  playRequested: boolean;
  hasEnded: boolean;
  positionMillis: number;
  durationMillis: number;
  error: boolean;
}

const IDLE: AudioGuideState = {
  isLoaded: false,
  isPlaying: false,
  playRequested: false,
  hasEnded: false,
  positionMillis: 0,
  durationMillis: 0,
  error: false,
};

type AudioOptions = { active?: boolean; sessionKey?: string; retryKey?: number };
type PlaybackSession = {
  identity: string;
  sound?: Audio.Sound;
  state: AudioGuideState;
  busy: boolean;
};

async function disposeSound(sound: Audio.Sound) {
  // Unload marks the Sound unloaded before expo-av detaches and checks native status.
  const unload = sound.unloadAsync().catch(() => undefined);
  sound.setOnPlaybackStatusUpdate(null);
  await unload;
}

const millis = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

export function useAudioGuide(
  uri: string | undefined,
  { active = true, sessionKey = '', retryKey = 0 }: AudioOptions = {},
) {
  const source = active ? uri : undefined;
  const identity = JSON.stringify([source, sessionKey, retryKey]);
  const owner = useRef<PlaybackSession | null>(null);
  const [snapshot, setSnapshot] = useState({ identity, state: IDLE });

  function publish(session: PlaybackSession, state: AudioGuideState) {
    if (owner.current !== session) return;
    session.state = state;
    setSnapshot({ identity: session.identity, state });
  }

  useLayoutEffect(() => {
    const session: PlaybackSession = { identity, state: IDLE, busy: false };
    owner.current = session;
    publish(session, IDLE);
    let earlyStatus: AVPlaybackStatus | undefined;

    const onStatus = (status: AVPlaybackStatus) => {
      if (owner.current !== session) return;
      if (!session.sound) {
        earlyStatus = status;
        return;
      }
      if (!status.isLoaded) {
        publish(session, {
          ...session.state, isLoaded: false, isPlaying: false, playRequested: false, hasEnded: false, error: Boolean(status.error),
        });
        return;
      }
      const positionMillis = millis(status.positionMillis);
      const durationMillis = millis(status.durationMillis);
      const hasEnded = Boolean(status.didJustFinish) || (durationMillis > 0 && positionMillis >= durationMillis);
      publish(session, {
        isLoaded: true,
        isPlaying: status.isPlaying,
        playRequested: !hasEnded && Boolean(status.isPlaying || status.shouldPlay),
        hasEnded,
        positionMillis,
        durationMillis,
        error: false,
      });
    };

    const load = async (audioUri: string) => {
      try {
        await Audio.setAudioModeAsync({ playsInSilentModeIOS: true }).catch(() => undefined);
        if (owner.current !== session) return;
        const { sound, status } = await Audio.Sound.createAsync({ uri: audioUri }, { shouldPlay: false }, onStatus);
        if (owner.current !== session) {
          await disposeSound(sound);
          return;
        }
        session.sound = sound;
        const firstStatus = earlyStatus ?? status;
        if (firstStatus) onStatus(firstStatus);
      } catch {
        publish(session, { ...session.state, error: true });
      }
    };

    if (source) void load(source);

    return () => {
      owner.current = null;
      if (session.sound) void disposeSound(session.sound);
    };
  }, [identity, source]);

  async function command(run: (sound: Audio.Sound, state: AudioGuideState) => Promise<unknown>) {
    const session = owner.current;
    if (!session?.sound || session.identity !== identity || session.busy || !session.state.isLoaded) return;
    session.busy = true;
    try {
      await run(session.sound, session.state);
    } catch {
      publish(session, { ...session.state, error: true });
    } finally {
      session.busy = false;
    }
  }

  const togglePlay = () => command((sound, state) => {
    if (state.playRequested) return sound.pauseAsync();
    if (state.hasEnded) return sound.replayAsync();
    return sound.playAsync();
  });
  const seekBy = (deltaMillis: number) => command((sound, state) => sound.setPositionAsync(
    Math.max(0, Math.min(state.positionMillis + deltaMillis, state.durationMillis || Infinity)),
  ));

  return { ...(snapshot.identity === identity ? snapshot.state : IDLE), togglePlay, seekBy };
}
