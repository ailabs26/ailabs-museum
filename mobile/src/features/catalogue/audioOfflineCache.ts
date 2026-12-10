import { ApiException } from '@/core/api/api-error';
import { CACHE_LIMITS } from '@/core/cache/cache-policy';
import { fileCache, type FileCache } from '@/core/cache/file-cache';
import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';

/**
 * Bản thu thuyết minh tải về máy theo yêu cầu của khách (MOB-E3-05, E5-02, MD-08).
 *
 * Hợp đồng cache: loại `audio` của `fileCache` dùng chung (hạn mức và LRU theo `cache-policy.ts`),
 * khóa = mã media của bản thu. Media không đổi nội dung theo mã: revision mới hoặc bản thu VI/EN khác
 * là mã khác → không bao giờ phát nhầm file. File hợp lệ khi kích thước đúng `sizeBytes` của API.
 * Không tự tải: chỉ `downloadAudio` (khách bấm) mới gọi mạng.
 */
export type AudioDownloadError = 'network' | 'server' | 'storage' | 'invalid' | 'too-large';

export class AudioCacheError extends Error {
  constructor(readonly code: AudioDownloadError) {
    super(`Audio download failed: ${code}`);
    this.name = 'AudioCacheError';
  }
}

export interface CacheableAudio {
  key: string;
  url: string;
  sizeBytes: number;
}

const SAFE_KEY = /^[A-Za-z0-9_-]{1,128}$/;

/** Bản thu đủ thông tin để cache; null nếu thiếu mã media hoặc kích thước (payload cũ). */
export function cacheableAudio(audio: Partial<PublicExhibitAudioTrack['audio']> | null | undefined): CacheableAudio | null {
  const url = audio?.url?.trim();
  if (!audio || !url || typeof audio.id !== 'string' || !SAFE_KEY.test(audio.id)) return null;
  const { sizeBytes } = audio;
  if (typeof sizeBytes !== 'number' || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) return null;
  return { key: audio.id, url, sizeBytes };
}

/** Báo cho player khi cache audio đổi (tải xong, bị xóa ở Cài đặt) để kiểm lại file. */
const listeners = new Set<() => void>();
export function subscribeAudioCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export function notifyAudioCacheChanged(): void {
  for (const listener of [...listeners]) listener();
}

/** `file://` của bản thu đã tải và còn nguyên; null nếu chưa có, đã bị dọn hoặc sai kích thước. */
export async function findCachedAudio(audio: CacheableAudio, cache: FileCache = fileCache): Promise<string | null> {
  if (!cache.enabled) return null;
  const entry = await cache.get('audio', audio.key);
  if (!entry) return null;
  if (entry.sizeBytes !== audio.sizeBytes) {
    await cache.remove('audio', audio.key);
    return null;
  }
  return entry.uri;
}

/** Tải một bản thu xuống cache; hủy thì ném `AbortError`, lỗi khác ném `AudioCacheError`. */
export async function downloadAudio(
  audio: CacheableAudio,
  { signal, onProgress, cache = fileCache, maxBytes = CACHE_LIMITS.audio }: {
    signal?: AbortSignal;
    onProgress?: (ratio: number) => void;
    cache?: FileCache;
    maxBytes?: number;
  } = {},
): Promise<string> {
  // Lớn hơn cả hạn mức thì LRU sẽ đẩy các bản thu khác ra: từ chối trước khi tải.
  if (audio.sizeBytes > maxBytes) throw new AudioCacheError('too-large');
  let file;
  try {
    file = await cache.getOrDownload(audio.url, {
      kind: 'audio',
      key: audio.key,
      signal,
      onProgress: (written) => onProgress?.(Math.min(written / audio.sizeBytes, 1)),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    if (error instanceof ApiException) throw new AudioCacheError(error.status === 0 ? 'network' : 'server');
    throw new AudioCacheError('storage');
  }
  if (file.sizeBytes !== audio.sizeBytes) {
    await cache.remove('audio', audio.key).catch(() => undefined);
    throw new AudioCacheError('invalid');
  }
  notifyAudioCacheChanged();
  return file.uri;
}
