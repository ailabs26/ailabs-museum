import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fileCache } from '@/core/cache/file-cache';
import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';
import {
  AudioCacheError,
  cacheableAudio,
  downloadAudio,
  findCachedAudio,
  subscribeAudioCache,
  type AudioDownloadError,
} from './audioOfflineCache';

/**
 * Nút Hủy hiện đúng chỗ nút Tải vừa bấm: chạm thứ hai của double-tap không được hủy lần tải vừa bắt đầu.
 * (Cùng quy tắc với nút tải phòng offline.)
 */
export const AUDIO_CANCEL_GUARD_MS = 400;

export interface OfflineAudioState {
  /** Bản thu có thể tải (đủ mã media + kích thước, có file system). */
  canDownload: boolean;
  sizeBytes: number;
  /** Đã kiểm xong cache cho bản thu hiện tại (luôn true nếu không cache được). */
  checked: boolean;
  /** `file://` hợp lệ của bản thu hiện tại, null nếu chưa tải. */
  cachedUri: string | null;
  /** 0..1 khi đang tải bản thu hiện tại. */
  progress: number | null;
  error: AudioDownloadError | null;
  start: () => void;
  cancel: () => void;
}

/** Trạng thái tải về máy của một bản thu (MD-08). Không tự tải; mọi state gắn với khóa của bản thu. */
export function useOfflineAudio(track: PublicExhibitAudioTrack | null | undefined): OfflineAudioState {
  const id = track?.audio.id;
  const url = track?.audio.url;
  const size = track?.audio.sizeBytes;
  const audio = useMemo(
    () => (fileCache.enabled ? cacheableAudio({ url, id, sizeBytes: size }) : null),
    [id, url, size],
  );
  const key = audio?.key ?? null;

  const [version, setVersion] = useState(0);
  const [check, setCheck] = useState<{ key: string; uri: string | null } | null>(null);
  const [download, setDownload] = useState<{ key: string; ratio: number } | null>(null);
  const [error, setError] = useState<{ key: string; code: AudioDownloadError } | null>(null);
  const running = useRef<{ key: string; controller: AbortController; startedAt: number } | null>(null);

  useEffect(() => subscribeAudioCache(() => setVersion((value) => value + 1)), []);

  useEffect(() => {
    if (!audio) return undefined;
    let current = true;
    void findCachedAudio(audio)
      .catch(() => null)
      .then((uri) => current && setCheck({ key: audio.key, uri }));
    return () => {
      current = false;
    };
  }, [audio, version]);

  // Đổi bản thu (ngôn ngữ, revision, hiện vật) hoặc rời màn: hủy lần tải đang chạy của bản thu cũ.
  useEffect(
    () => () => {
      if (!running.current) return;
      running.current.controller.abort();
      running.current = null;
      setDownload(null);
    },
    [key],
  );

  const start = useCallback(() => {
    if (!audio || running.current) return;
    const entry = { key: audio.key, controller: new AbortController(), startedAt: Date.now() };
    running.current = entry;
    const owns = () => running.current === entry && !entry.controller.signal.aborted;
    setError(null);
    setDownload({ key: audio.key, ratio: 0 });
    void downloadAudio(audio, {
      signal: entry.controller.signal,
      onProgress: (ratio) => owns() && setDownload({ key: audio.key, ratio }),
    })
      .then((uri) => owns() && setCheck({ key: audio.key, uri }))
      .catch((cause: unknown) => {
        if (owns()) setError({ key: audio.key, code: cause instanceof AudioCacheError ? cause.code : 'storage' });
      })
      .finally(() => {
        if (running.current !== entry) return;
        running.current = null;
        setDownload(null);
      });
  }, [audio]);

  const cancel = useCallback(() => {
    const entry = running.current;
    if (!entry || Date.now() - entry.startedAt < AUDIO_CANCEL_GUARD_MS) return;
    entry.controller.abort();
    running.current = null;
    setDownload(null);
  }, []);

  return {
    canDownload: Boolean(audio),
    sizeBytes: audio?.sizeBytes ?? 0,
    checked: !audio || check?.key === key,
    cachedUri: key && check?.key === key ? check.uri : null,
    progress: key && download?.key === key ? download.ratio : null,
    error: key && error?.key === key ? error.code : null,
    start,
    cancel,
  };
}
