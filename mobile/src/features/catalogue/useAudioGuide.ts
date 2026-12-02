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

/**
 * Điều khiển một track audio guide qua expo-av (MOB-E5-02).
 * Tự nạp/giải phóng Sound khi `uri` đổi (đổi ngôn ngữ), cập nhật vị trí phát,
 * và dọn tài nguyên khi unmount để tránh rò rỉ bộ nhớ.
 */
export function useAudioGuide(uri: string | undefined) {
  const soundRef = useRef<Audio.Sound | null>(null);
  const [state, setState] = useState<AudioGuideState>(IDLE);

  const onStatus = useCallback((status: AVPlaybackStatus) => {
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
  }, []);

  useEffect(() => {
    let active = true;
    const unload = async () => {
      const current = soundRef.current;
      soundRef.current = null;
      if (current) await current.unloadAsync().catch(() => undefined);
    };

    (async () => {
      await unload();
      if (!uri) {
        setState(IDLE);
        return;
      }
      setState(IDLE);
      try {
        // Phát được cả khi iOS ở chế độ im lặng — audio guide là nội dung chính.
        await Audio.setAudioModeAsync({ playsInSilentModeIOS: true }).catch(() => undefined);
        const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: false }, onStatus);
        if (!active) {
          await sound.unloadAsync().catch(() => undefined);
          return;
        }
        soundRef.current = sound;
      } catch {
        if (active) setState((prev) => ({ ...prev, error: true }));
      }
    })();

    return () => {
      active = false;
      void unload();
    };
  }, [uri, onStatus]);

  const togglePlay = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    if (state.isPlaying) {
      await sound.pauseAsync();
    } else if (state.durationMillis > 0 && state.positionMillis >= state.durationMillis) {
      await sound.replayAsync();
    } else {
      await sound.playAsync();
    }
  }, [state.isPlaying, state.positionMillis, state.durationMillis]);

  const seekBy = useCallback(
    async (deltaMillis: number) => {
      const sound = soundRef.current;
      if (!sound) return;
      const target = Math.max(0, Math.min(state.positionMillis + deltaMillis, state.durationMillis || Infinity));
      await sound.setPositionAsync(target);
    },
    [state.positionMillis, state.durationMillis],
  );

  return { ...state, togglePlay, seekBy };
}
