import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useIsOnline } from '@/core/network/online-status';
import { useAudioGuide, type AudioGuideState, type PlaybackRate } from '@/features/catalogue/useAudioGuide';
import { useAudioSource } from '@/features/catalogue/useAudioSource';
import { useOfflineAudio } from '@/features/catalogue/useOfflineAudio';
import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';

/** Thông tin hiển thị của bản thu đang giữ phiên phát (thanh mini, mở lại trang chi tiết). */
export interface ActiveAudioTrack {
  exhibitId: string;
  roomSlug?: string;
  exhibitTitle: string;
  imageUrl?: string;
  locale: string;
  subtitleUrl?: string;
}

/** Một yêu cầu giữ phiên phát: `key` định danh bản thu (hiện vật + revision + ngôn ngữ + mã media). */
export interface AudioClaim {
  key: string;
  audio: PublicExhibitAudioTrack;
  track: ActiveAudioTrack;
  /** Phát ngay khi nạp xong (khách bấm Phát trong lúc bản thu khác đang giữ phiên). */
  autoplay?: boolean;
}

export interface GlobalAudioValue {
  /** Khóa của bản thu đang giữ phiên; null khi không có. */
  activeKey: string | null;
  activeTrack: ActiveAudioTrack | null;
  /** Khách đã bấm phát bản thu này ít nhất một lần (chỉ khi đó mới hiện thanh mini). */
  started: boolean;
  state: AudioGuideState;
  /** Mất mạng mà bản thu đang giữ phiên chưa tải về: không phát stream, chỉ dừng được phần đã đệm. */
  needsNetwork: boolean;
  rate: PlaybackRate;
  claim: (next: AudioClaim) => void;
  /** Nhả phiên nếu `key` đang giữ và khách chưa từng phát (bản nạp trước khi rời màn hình). */
  release: (key: string) => void;
  /** Nạp lại bản thu đang giữ phiên sau khi lỗi; không tự phát. */
  retry: () => void;
  togglePlay: () => Promise<void>;
  seekBy: (deltaMillis: number) => Promise<void>;
  setRate: (rate: PlaybackRate) => Promise<void>;
  /** Tạm dừng nếu đang phát (ví dụ khi mở AR). */
  pause: () => Promise<void>;
  /** Dừng hẳn và giải phóng bản thu. */
  stop: () => void;
}

const GlobalAudioContext = createContext<GlobalAudioValue | null>(null);

type Session = AudioClaim & { started: boolean; retryKey: number };

/**
 * Giữ đúng một phiên `Audio.Sound` cho toàn app (Phase 5): thuyết minh tiếp tục khi khách rời trang
 * chi tiết để xem hiện vật/phòng khác. Trình phát ở trang chi tiết "nhận" phiên qua `claim`. Phiên sống
 * lâu hơn trang nên nguồn phát (file đã tải hay stream) và lần thử lại do provider giữ, không do trang.
 */
export function GlobalAudioProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const online = useIsOnline();
  const offline = useOfflineAudio(session?.audio);
  const source = useAudioSource(session && `${session.key}:${session.retryKey}`, session?.audio, offline);
  const engine = useAudioGuide(source, {
    sessionKey: session?.key ?? '',
    retryKey: session?.retryKey ?? 0,
    autoplay: session?.autoplay ?? false,
  });
  const needsNetwork = session !== null && !online && !offline.cachedUri;

  const claim = useCallback((next: AudioClaim) => {
    setSession((current) => {
      if (current?.key === next.key) {
        // Bản thu đang giữ phiên (mở lại trang, đổi ngôn ngữ app): không nạp lại, chỉ cập nhật nhãn hiển thị
        // và URL mới nhất cho lần thử lại. Muốn phát thì gọi `togglePlay`, không `claim` lại.
        return { ...current, audio: next.audio, track: next.track };
      }
      // Thuyết minh của hiện vật khác đang nghe dở thì không giành phiên khi chỉ nạp trước (không autoplay).
      // Cùng hiện vật (đổi ngôn ngữ bản thu) thì nạp bản mới như trước.
      if (!next.autoplay && current?.started && current.track.exhibitId !== next.track.exhibitId) return current;
      return { ...next, started: Boolean(next.autoplay), retryKey: 0 };
    });
  }, []);

  const release = useCallback((key: string) => {
    setSession((current) => (current?.key === key && !current.started ? null : current));
  }, []);

  const retry = useCallback(() => {
    setSession((current) => current && { ...current, retryKey: current.retryKey + 1, autoplay: false });
  }, []);

  const stop = useCallback(() => setSession(null), []);

  const { togglePlay: engineToggle, seekBy, setRate, playRequested } = engine;
  const togglePlay = useCallback(async () => {
    if (!playRequested) setSession((current) => (current && !current.started ? { ...current, started: true } : current));
    await engineToggle();
  }, [engineToggle, playRequested]);

  const pause = useCallback(async () => {
    if (playRequested) await engineToggle();
  }, [engineToggle, playRequested]);

  const { rate, isLoaded, isPlaying, hasEnded, positionMillis, durationMillis, error } = engine;
  const value = useMemo<GlobalAudioValue>(() => ({
    activeKey: session?.key ?? null,
    activeTrack: session?.track ?? null,
    started: session?.started ?? false,
    state: { isLoaded, isPlaying, playRequested, hasEnded, positionMillis, durationMillis, error },
    needsNetwork,
    rate,
    claim,
    release,
    retry,
    togglePlay,
    seekBy,
    setRate,
    pause,
    stop,
  }), [session, isLoaded, isPlaying, playRequested, hasEnded, positionMillis, durationMillis, error, needsNetwork, rate,
    claim, release, retry, togglePlay, seekBy, setRate, pause, stop]);

  return <GlobalAudioContext.Provider value={value}>{children}</GlobalAudioContext.Provider>;
}

/** Null khi nằm ngoài provider (test đơn lẻ): trình phát tự quản lý phiên riêng như trước. */
export function useOptionalGlobalAudio(): GlobalAudioValue | null {
  return useContext(GlobalAudioContext);
}

/** Ngôn ngữ bản thu của hiện vật này mà khách đang nghe dở (kể cả đang tạm dừng); null khi không có. */
export function useListeningLocale(exhibitId: string): string | null {
  const audio = useOptionalGlobalAudio();
  return audio?.started && audio.activeTrack?.exhibitId === exhibitId ? audio.activeTrack.locale : null;
}
