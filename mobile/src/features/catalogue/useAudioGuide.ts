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

type AudioOptions = {
  active?: boolean;
  sessionKey?: string;
  retryKey?: number;
  /** Phát ngay khi nạp xong (khách bấm Phát cho bản thu chưa nạp). Không thuộc định danh phiên: đổi cờ không nạp lại. */
  autoplay?: boolean;
};
type PlaybackSession = {
  identity: string;
  /** Định danh bản thu, không gồm nguồn; vắng khi chưa có nguồn hoặc nơi gọi không đặt `sessionKey`. */
  recording?: string;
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

/** Tốc độ phát hỗ trợ trên trình phát thuyết minh (0,8× chậm cho người mới học, 1,5× nghe nhanh). */
export const PLAYBACK_RATES = [0.8, 1, 1.25, 1.5] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

/** Trạng thái nạp: giữ `{ shouldPlay: false }` ở tốc độ chuẩn, thêm tốc độ + giữ cao độ giọng khi khác 1×. */
function initialStatus(rate: number, shouldPlay: boolean, positionMillis: number) {
  const start = positionMillis > 0 ? { shouldPlay, positionMillis } : { shouldPlay };
  if (rate === 1) return start;
  return {
    ...start, rate, shouldCorrectPitch: true,
    pitchCorrectionQuality: Audio.PitchCorrectionQuality?.High,
  };
}

const millis = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

export function useAudioGuide(
  uri: string | undefined,
  { active = true, sessionKey = '', retryKey = 0, autoplay = false }: AudioOptions = {},
) {
  const source = active ? uri : undefined;
  const identity = JSON.stringify([source, sessionKey, retryKey]);
  const recording = source && sessionKey ? JSON.stringify([sessionKey, retryKey]) : undefined;
  const owner = useRef<PlaybackSession | null>(null);
  const previous = useRef<PlaybackSession | null>(null);
  const [snapshot, setSnapshot] = useState({ identity, state: IDLE });
  // Tốc độ là lựa chọn của khách cho cả phiên nghe: đổi track/thử lại vẫn giữ, không nạp lại bản thu.
  const [rate, setRateState] = useState<PlaybackRate>(1);
  const rateRef = useRef<PlaybackRate>(1);
  const autoplayRef = useRef(autoplay);
  autoplayRef.current = autoplay;

  function publish(session: PlaybackSession, state: AudioGuideState) {
    if (owner.current !== session) return;
    session.state = state;
    setSnapshot({ identity: session.identity, state });
  }

  useLayoutEffect(() => {
    // Cùng bản thu, chỉ đổi nguồn (stream sang file đã tải khi mất mạng): nghe tiếp ở chỗ đang dở.
    // Stream đã báo lỗi thì chỉ giữ vị trí, không tự phát: khách có thể đã thôi nghe từ lâu.
    const last = previous.current;
    const resume = recording && last?.sound && last.recording === recording ? last.state : undefined;
    const session: PlaybackSession = { identity, recording, state: IDLE, busy: false };
    owner.current = session;
    previous.current = session;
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
        const { sound, status } = await Audio.Sound.createAsync(
          { uri: audioUri },
          initialStatus(
            rateRef.current,
            resume ? resume.playRequested : autoplayRef.current,
            resume && !resume.hasEnded ? resume.positionMillis : 0,
          ),
          onStatus,
        );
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
  }, [identity, recording, source]);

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

  const setRate = (next: PlaybackRate) => {
    rateRef.current = next;
    setRateState(next);
    // Chưa nạp xong thì tốc độ áp dụng ở lần nạp; đã nạp thì đổi ngay, giữ cao độ giọng đọc.
    return command((sound) => sound.setRateAsync(next, true, Audio.PitchCorrectionQuality?.High));
  };

  return { ...(snapshot.identity === identity ? snapshot.state : IDLE), rate, togglePlay, seekBy, setRate };
}
