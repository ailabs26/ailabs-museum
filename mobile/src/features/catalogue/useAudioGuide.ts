import { useCallback, useEffect, useRef, useState } from 'react';
import { Audio, type AVPlaybackStatus } from 'expo-av';

export interface AudioGuideState {
  isLoaded: boolean;
  isPlaying: boolean;
  positionMillis: number;
  durationMillis: number;
  error: boolean;
}

const IDLE: AudioGuideState = {
  isLoaded: false,
  isPlaying: false,
  positionMillis: 0,
  durationMillis: 0,
  error: false,
};

async function disposeSound(sound: Audio.Sound) {
  // expo-av marks the sound unloaded synchronously, so detaching skips its native status query.
  const unload = sound.unloadAsync().catch(() => undefined);
  sound.setOnPlaybackStatusUpdate(null);
  await unload;
}

/**
 * Điều khiển một track audio guide qua expo-av (MOB-E5-02).
 * Tự nạp/giải phóng Sound khi `uri` đổi (đổi ngôn ngữ), cập nhật vị trí phát,
 * và dọn tài nguyên khi unmount để tránh rò rỉ bộ nhớ.
 */
export function useAudioGuide(uri: string | undefined, { retryKey = 0 }: { retryKey?: number } = {}) {
  const soundRef = useRef<Audio.Sound | null>(null);
  const [state, setState] = useState<AudioGuideState>(IDLE);

  useEffect(() => {
    let active = true;
    let ownedSound: Audio.Sound | undefined;

    const onStatus = (status: AVPlaybackStatus) => {
      if (!active) return;
      if (!status.isLoaded) {
        setState((prev) => ({ ...prev, isLoaded: false, isPlaying: false, error: Boolean(status.error) }));
        return;
      }
      setState({
        isLoaded: true,
        isPlaying: status.isPlaying,
        positionMillis: status.positionMillis,
        durationMillis: status.durationMillis ?? 0,
        error: false,
      });
    };

    setState(IDLE);
    if (!uri) return;

    const load = async () => {
      try {
        // Phát được cả khi iOS ở chế độ im lặng — audio guide là nội dung chính.
        await Audio.setAudioModeAsync({ playsInSilentModeIOS: true }).catch(() => undefined);
        if (!active) return;

        const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: false }, onStatus);
        if (!active) {
          await disposeSound(sound);
          return;
        }
        ownedSound = sound;
        soundRef.current = sound;
      } catch {
        if (active) setState((prev) => ({ ...prev, error: true }));
      }
    };

    void load();
    return () => {
      active = false;
      soundRef.current = null;
      if (ownedSound) void disposeSound(ownedSound);
    };
  }, [uri, retryKey]);

  const togglePlay = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      if (state.isPlaying) {
        await sound.pauseAsync();
      } else if (state.durationMillis > 0 && state.positionMillis >= state.durationMillis) {
        await sound.replayAsync();
      } else {
        await sound.playAsync();
      }
    } catch {
      if (soundRef.current === sound) setState((prev) => ({ ...prev, error: true }));
    }
  }, [state.isPlaying, state.positionMillis, state.durationMillis]);

  const seekBy = useCallback(
    async (deltaMillis: number) => {
      const sound = soundRef.current;
      if (!sound) return;
      const target = Math.max(0, Math.min(state.positionMillis + deltaMillis, state.durationMillis || Infinity));
      try {
        await sound.setPositionAsync(target);
      } catch {
        if (soundRef.current === sound) setState((prev) => ({ ...prev, error: true }));
      }
    },
    [state.positionMillis, state.durationMillis],
  );

  return { ...state, togglePlay, seekBy };
}
