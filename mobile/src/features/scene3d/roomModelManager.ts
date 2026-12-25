import { reportError } from '@/core/observability/sentry';
import type { MuseumDisplay } from './museumTypes';
import type { GlbCacheAdapter } from './glbCache';
import {
  GlbLoadError,
  loadGlbModel,
  type GlbErrorCategory,
  type LoadedGlbAsset,
  type LoadGlbOptions,
} from './glbLoader';
import { disposeModel, orientedNormalization } from './glbValidation';

export type RoomModelState =
  | { status: 'loading'; progress: number }
  | { status: 'ready'; asset: LoadedGlbAsset }
  | { status: 'error'; message: string; category: string };

/** The current exhibit revision is ready when its model bytes match the rendered asset. */
export function getReadyDisplayAsset(
  display: MuseumDisplay,
  state: RoomModelState | undefined,
): LoadedGlbAsset | undefined {
  if (state?.status === 'ready' && state.asset.checksumSha256 === display.model?.checksumSha256) {
    return state.asset;
  }
  return undefined;
}

export interface RoomModelManagerOptions {
  /** Số lượng GLB tải/giải mã đồng thời tối đa để bảo vệ RAM thiết bị di động (mặc định 2). */
  maxConcurrent?: number;
  apiBaseUrl?: string;
  cache?: GlbCacheAdapter;
  fetchImpl?: LoadGlbOptions['fetchImpl'];
  sha256Impl?: LoadGlbOptions['sha256Impl'];
  loaderImpl?: (options: LoadGlbOptions) => Promise<LoadedGlbAsset>;
}

/** Lỗi thường tự hết sau vài giây. Quá thời gian thì không tự thử: khách đã chờ đủ lâu. */
const TRANSIENT_CATEGORIES: ReadonlySet<GlbErrorCategory> = new Set(['network', 'server', 'rate_limit']);
const NETWORK_CATEGORIES: ReadonlySet<string> = new Set([...TRANSIENT_CATEGORIES, 'timeout', 'aborted']);
const RETRY_DELAY_MS = 2_000;
const MAX_RETRY_DELAY_MS = 15_000;

function normalizeConcurrency(value = 2): number {
  return Math.max(1, Math.floor(value));
}

/**
 * Bộ quản lý tải nhiều hiện vật GLB trong một phòng trưng bày (MOB-E6-04):
 * - Gộp yêu cầu trùng `checksumSha256` để không tải/giải mã 2 lần.
 * - Giới hạn số lượng tải đồng thời (`maxConcurrent`) tránh đột biến RAM trên điện thoại yếu.
 * - Cô lập lỗi từng hiện vật (1 mô hình hỏng không ảnh hưởng các bục còn lại).
 * - Hủy toàn bộ yêu cầu đang chạy và giải phóng GPU `disposeModel` khi rời phòng.
 */
export class RoomModelManager {
  private maxConcurrent: number;
  private readonly options: RoomModelManagerOptions;
  private readonly assetsByChecksum = new Map<string, LoadedGlbAsset>();
  private readonly statesByExhibit = new Map<string, RoomModelState>();
  private controller: AbortController | null = null;
  /** Mỗi phần tử là các hiện vật dùng chung một tệp GLB. */
  private queue: MuseumDisplay[][] = [];
  private groups: MuseumDisplay[][] = [];
  private active = 0;
  /** Tệp gặp lỗi tạm thời, đang chờ tự tải lại. */
  private readonly waiting = new Set<ReturnType<typeof setTimeout>>();
  private readonly retried = new Set<MuseumDisplay[]>();
  private onUpdate: ((states: ReadonlyMap<string, RoomModelState>) => void) | undefined;
  private onIdle: (() => void)[] = [];

  constructor(options: RoomModelManagerOptions = {}) {
    this.options = options;
    this.maxConcurrent = normalizeConcurrency(options.maxConcurrent);
  }

  getStates(): ReadonlyMap<string, RoomModelState> {
    return new Map(this.statesByExhibit);
  }

  /** Đổi số tệp tải cùng lúc mà không bỏ mô hình đã tải hay đang tải. */
  setMaxConcurrent(value: number): void {
    this.maxConcurrent = normalizeConcurrency(value);
    this.pump();
  }

  /** Đưa hiện vật khách đang chọn lên đầu hàng chờ; mô hình đang tải dở vẫn tải tiếp. */
  prioritize(exhibitId: string): void {
    const index = this.queue.findIndex((group) => group.some(({ id }) => id === exhibitId));
    if (index > 0) this.queue.unshift(...this.queue.splice(index, 1));
  }

  async loadRoomDisplays(
    displays: readonly MuseumDisplay[],
    onUpdate?: (states: ReadonlyMap<string, RoomModelState>) => void,
    firstExhibitId?: string | null,
  ): Promise<ReadonlyMap<string, RoomModelState>> {
    this.dispose();
    this.controller = new AbortController();
    this.onUpdate = onUpdate;

    // Nhóm các hiện vật dùng chung checksum để chỉ tải 1 lần.
    const groups = new Map<string, MuseumDisplay[]>();
    for (const display of displays) {
      if (!display.model || display.isOutsideRoom) continue;
      const checksum = display.model.checksumSha256;
      const existing = groups.get(checksum);
      if (existing) existing.push(display);
      else groups.set(checksum, [display]);
      this.statesByExhibit.set(display.id, { status: 'loading', progress: 0 });
    }

    this.groups = Array.from(groups.values());
    this.queue = [...this.groups];
    if (firstExhibitId) this.prioritize(firstExhibitId);
    this.notify();
    if (this.queue.length === 0) return this.getStates();
    const idle = new Promise<void>((resolve) => this.onIdle.push(resolve));
    this.pump();
    await idle;
    return this.getStates();
  }

  /** Tải lại các mô hình đang lỗi; có `exhibitId` thì chỉ tải lại tệp của hiện vật đó. */
  retryFailed(exhibitId?: string): void {
    const failed = this.groups.filter((group) =>
      group.some(({ id }) => {
        const state = this.statesByExhibit.get(id);
        // Góc đặt sai là lỗi dữ liệu, tải lại cùng một tệp không giúp gì.
        return state?.status === 'error' && state.category !== 'normalize';
      }) && (!exhibitId || group.some(({ id }) => id === exhibitId)),
    );
    if (failed.length === 0) return;
    for (const group of failed) {
      for (const { id } of group) this.statesByExhibit.set(id, { status: 'loading', progress: 0 });
    }
    for (const group of failed) this.retried.delete(group);
    this.queue.push(...failed);
    this.notify();
    this.pump();
  }

  private notify(): void {
    this.onUpdate?.(this.getStates());
  }

  private pump(): void {
    const controller = this.controller;
    if (!controller) return;
    while (this.active < this.maxConcurrent) {
      const group = this.queue.shift();
      if (!group) break;
      this.active += 1;
      void this.loadGroup(group, controller).finally(() => {
        // Lượt tải của phòng trước kết thúc muộn không được tính vào phòng hiện tại.
        if (this.controller !== controller) return;
        this.active -= 1;
        this.pump();
      });
    }
    if (this.active === 0 && this.waiting.size === 0) this.settle();
  }

  private settle(): void {
    for (const resolve of this.onIdle.splice(0)) resolve();
  }

  private async loadGroup(group: MuseumDisplay[], controller: AbortController): Promise<void> {
    const model = group[0]?.model;
    if (!model) return;
    const { signal } = controller;
    const loader = this.options.loaderImpl ?? loadGlbModel;
    try {
      const asset = await loader({
        model,
        apiBaseUrl: this.options.apiBaseUrl,
        cache: this.options.cache,
        fetchImpl: this.options.fetchImpl,
        sha256Impl: this.options.sha256Impl,
        signal,
        onProgress: (ratio) => {
          if (signal.aborted) return;
          for (const { id } of group) {
            this.statesByExhibit.set(id, { status: 'loading', progress: ratio });
          }
          this.notify();
        },
      });

      if (signal.aborted) {
        disposeModel(asset.scenes);
        return;
      }

      this.assetsByChecksum.set(model.checksumSha256, asset);
      for (const { id, rotation } of group) {
        if (!rotation?.some(Boolean)) {
          this.statesByExhibit.set(id, { status: 'ready', asset });
          continue;
        }
        try {
          const normalization = orientedNormalization(asset.scene, rotation);
          this.statesByExhibit.set(id, { status: 'ready', asset: { ...asset, normalization } });
        } catch {
          this.statesByExhibit.set(id, { status: 'error', category: 'normalize', message: 'Góc đặt mô hình không hợp lệ.' });
        }
      }
    } catch (error) {
      if (signal.aborted) return;
      if (this.scheduleRetry(group, error)) return;
      const known = error instanceof GlbLoadError;
      const message = known ? error.message : 'Không thể tải mô hình 3D của hiện vật.';
      const category = known ? error.category : 'unknown';
      const stage = known ? error.stage : 'unknown';
      console.warn(`[glb] ${category} ở bước ${stage}, mô hình ${model.id}`);
      // Mạng và máy chủ đã có nhật ký API; ở đây chỉ báo tệp hỏng để người quản trị sửa dữ liệu.
      if (!NETWORK_CATEGORIES.has(category)) {
        reportError(error, { glb_category: category, glb_stage: stage, glb_model: model.id });
      }
      for (const { id } of group) {
        this.statesByExhibit.set(id, { status: 'error', message, category });
      }
    }
    this.notify();
  }

  /** Lỗi tạm thời thì tự tải lại một lần, trong lúc chờ nhường chỗ cho mô hình khác. */
  private scheduleRetry(group: MuseumDisplay[], error: unknown): boolean {
    if (!(error instanceof GlbLoadError) || !TRANSIENT_CATEGORIES.has(error.category)) return false;
    const delay = error.retryAfterSeconds === undefined ? RETRY_DELAY_MS : error.retryAfterSeconds * 1000;
    if (this.retried.has(group) || delay > MAX_RETRY_DELAY_MS) return false;
    this.retried.add(group);
    const timer = setTimeout(() => {
      this.waiting.delete(timer);
      this.queue.push(group);
      this.pump();
    }, delay);
    this.waiting.add(timer);
    return true;
  }

  /** Hủy mọi tải đang chạy và giải phóng GPU của toàn bộ mô hình đã tải trong phòng. */
  dispose(): void {
    this.controller?.abort();
    this.controller = null;
    this.queue = [];
    this.groups = [];
    for (const timer of this.waiting) clearTimeout(timer);
    this.waiting.clear();
    this.retried.clear();
    this.active = 0;
    this.onUpdate = undefined;
    for (const asset of this.assetsByChecksum.values()) {
      disposeModel(asset.scenes);
    }
    this.assetsByChecksum.clear();
    this.statesByExhibit.clear();
    this.settle();
  }
}
