import type { Group } from 'three';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import type { ModelLoadState, ModelSnapshot } from './roomModelAssets';
import { orientedNormalization } from './modelNormalization';

/** Keep focus bounds stable across progress updates without retaining retired LOD scenes. */
export function createDisplayModels() {
  const cache = new WeakMap<Group, Map<string, ModelLoadState>>();

  function forDisplay(state: ModelLoadState | undefined, rotation: MuseumDisplay['rotation']) {
    if (state?.status !== 'ready' || !rotation?.some(Boolean)) return state;
    const { scene } = state.asset;
    const key = rotation.join(',');
    let variants = cache.get(scene);
    if (!variants) {
      variants = new Map();
      cache.set(scene, variants);
    }
    const cached = variants.get(key);
    if (cached) return cached;

    let result: ModelLoadState;
    try {
      const normalization = orientedNormalization(scene, rotation);
      result = { ...state, asset: { ...state.asset, normalization } };
    } catch {
      // Reloading the same bytes cannot fix a transform outside the supported scale range.
      result = { status: 'error', stage: 'normalize', category: 'format', attempt: 1,
        retryAt: 0, retriesRemaining: 0, message: 'Lỗi hiển thị mô hình.' };
    }
    variants.set(key, result);
    return result;
  }

  return (displays: readonly Pick<MuseumDisplay, 'id' | 'model' | 'rotation'>[], models: ModelSnapshot) =>
    new Map(displays.map(display => [display.id, display.model
      ? forDisplay(models[display.model.checksumSha256], display.rotation) : undefined]));
}
