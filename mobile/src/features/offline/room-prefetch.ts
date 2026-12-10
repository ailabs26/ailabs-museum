import type { QueryClient } from '@tanstack/react-query';
import { roomKeys } from '@/features/catalogue/room-queries';
import { ExpoFileSystemGlbCache, type GlbCacheAdapter } from '@/features/scene3d/glbCache';
import { GlbLoadError, loadGlbModel } from '@/features/scene3d/glbLoader';
import type { PublicModel } from '@/features/scene3d/glbSchema';
import { disposeModel } from '@/features/scene3d/glbValidation';
import type { PublicRoomPayload } from '@/features/scene3d/museumTypes';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';

/**
 * Tải trước một phòng để xem offline (MOB-E12-02): nội dung phòng (react-query, lưu đĩa) + model 3D.
 * Không tải ảnh hay audio. Model phải vào `glbCache` vì màn 3D và AR chỉ đọc ở đó.
 * Lỗi trả về dạng mã (`PrefetchFailureReason`, `OfflinePrefetchError`) để UI dịch theo locale.
 */
export const OFFLINE_STATUS_KEY = ['offline-status'] as const;

/** File lớn trên mạng di động: lâu hơn mặc định 25s của màn xem. */
const MODEL_TIMEOUT_MS = 5 * 60_000;

export interface OfflineModelCache extends GlbCacheAdapter {
  has(checksumSha256: string, sizeBytes: number): Promise<boolean>;
}

// Cùng thư mục với cache mặc định của glbLoader/arModelSource.
export const offlineModelCache: OfflineModelCache = new ExpoFileSystemGlbCache();

/** Model của phòng, mỗi checksum một lần. */
export function roomModels(room: PublicRoomPayload): PublicModel[] {
  const unique = new Map<string, PublicModel>();
  for (const { model } of room.exhibits) if (model) unique.set(model.checksumSha256, model);
  return [...unique.values()];
}

export async function isRoomAvailableOffline(room: PublicRoomPayload, cache = offlineModelCache): Promise<boolean> {
  for (const model of roomModels(room)) {
    if (!(await cache.has(model.checksumSha256, model.sizeBytes))) return false;
  }
  return true;
}

/** Nhóm lỗi của một model, đủ để báo khách cách xử lý mà không lộ chi tiết kỹ thuật. */
export type PrefetchFailureReason = 'network' | 'storage' | 'server' | 'invalid' | 'unknown';

/** Lỗi làm dừng cả lần tải phòng (không phải lỗi từng model). */
export class OfflinePrefetchError extends Error {
  constructor(
    readonly code: 'too-large',
    readonly requiredBytes: number,
    readonly maxBytes: number,
  ) {
    super(`Room needs ${requiredBytes} bytes, model cache holds ${maxBytes}.`);
    this.name = 'OfflinePrefetchError';
  }
}

class ModelStoreError extends Error {
  constructor() {
    super('Model was not written to the device cache.');
    this.name = 'ModelStoreError';
  }
}

export function failureReason(error: unknown): PrefetchFailureReason {
  if (error instanceof ModelStoreError) return 'storage';
  if (!(error instanceof GlbLoadError)) return 'unknown';
  switch (error.category) {
    case 'network':
    case 'timeout':
    case 'rate_limit':
      return 'network';
    case 'server':
    case 'permission':
    case 'missing':
      return 'server';
    case 'format':
    case 'checksum':
    case 'mesh':
      return 'invalid';
    default:
      return 'unknown';
  }
}

/** Tải, kiểm SHA-256 và lưu một model; lỗi nếu không chắc chắn đã ghi xuống đĩa. */
async function storeModel(model: PublicModel, cache: OfflineModelCache, signal: AbortSignal, load: typeof loadGlbModel) {
  const beforeParse = new AbortController();
  const onAbort = () => beforeParse.abort();
  signal.addEventListener('abort', onAbort, { once: true });
  // loadGlbModel bỏ qua lỗi ghi cache (chỉ cần để xem ngay) → giữ lại lỗi để báo người dùng.
  let writeError: unknown = null;
  const recording: GlbCacheAdapter = {
    getBuffer: (key) => cache.getBuffer(key),
    putBuffer: (key, buffer) =>
      cache.putBuffer(key, buffer).catch((error: unknown) => {
        writeError = error;
        throw error;
      }),
    remove: (key) => cache.remove(key),
    clear: () => cache.clear(),
    getStats: () => cache.getStats(),
  };
  try {
    const asset = await load({
      model,
      cache: recording,
      signal: beforeParse.signal,
      timeoutMs: MODEL_TIMEOUT_MS,
      // >= 0.85: đã kiểm và lưu xong, sắp giải mã — chỉ cần file nên dừng ở đây.
      onProgress: (ratio) => ratio >= 0.85 && beforeParse.abort(),
    });
    disposeModel(asset.scenes);
  } catch (error) {
    const stoppedOnPurpose = error instanceof GlbLoadError && error.category === 'aborted' && !signal.aborted;
    if (!stoppedOnPurpose) throw error;
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
  if (writeError || !(await cache.has(model.checksumSha256, model.sizeBytes))) {
    throw new ModelStoreError();
  }
}

export interface PrefetchResult {
  total: number;
  failed: number;
  /** Nhóm lỗi của model lỗi đầu tiên. */
  reason: PrefetchFailureReason | null;
}

export interface PrefetchDeps {
  cache?: OfflineModelCache;
  load?: typeof loadGlbModel;
}

/**
 * Tải nội dung rồi lần lượt từng model (tuần tự: mỗi model nằm trọn trong RAM khi tải).
 * Một model lỗi không dừng các model còn lại; gọi lại chỉ tải phần thiếu. Hủy thì ném `AbortError`.
 */
export function prefetchRoom(...args: Parameters<typeof runPrefetch>): Promise<PrefetchResult> {
  // Từng phòng một: index của glbCache không có khóa, và tải song song nhân đôi RAM.
  const run = queue.then(() => runPrefetch(...args));
  queue = run.catch(() => undefined);
  return run;
}

let queue: Promise<unknown> = Promise.resolve();

async function runPrefetch(
  client: QueryClient,
  slug: string,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
  { cache = offlineModelCache, load = loadGlbModel }: PrefetchDeps = {},
): Promise<PrefetchResult> {
  const throwIfAborted = () => {
    if (signal.aborted) throw Object.assign(new Error('Room download cancelled.'), { name: 'AbortError' });
  };
  throwIfAborted();
  const room = await client.fetchQuery({
    queryKey: roomKeys.detail(slug),
    queryFn: ({ signal: querySignal }) => publicRoomApi.detail(slug, querySignal),
    staleTime: 0,
  });
  throwIfAborted();

  const models = roomModels(room);
  const bytes = models.reduce((sum, model) => sum + model.sizeBytes, 0);
  const { maxBytes } = await cache.getStats();
  // Vượt hạn mức thì LRU xóa chính các model vừa tải của phòng này.
  if (bytes > maxBytes) {
    throw new OfflinePrefetchError('too-large', bytes, maxBytes);
  }

  let failed = 0;
  let reason: PrefetchFailureReason | null = null;
  for (const [index, model] of models.entries()) {
    throwIfAborted();
    onProgress(index, models.length);
    try {
      // Đọc lại cả model đã có: cập nhật thời điểm dùng để LRU không xóa khi tải model sau, và kiểm hash.
      await storeModel(model, cache, signal, load);
    } catch (error) {
      throwIfAborted();
      failed += 1;
      reason ??= failureReason(error);
    }
  }
  throwIfAborted();
  onProgress(models.length, models.length);
  return { total: models.length, failed, reason };
}
