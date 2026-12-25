import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { reportError } from '@/core/observability/sentry';
import { GlbLoadError, type LoadedGlbAsset, type LoadGlbOptions } from './glbLoader';
import * as glbValidation from './glbValidation';
import type { MuseumDisplay } from './museumTypes';
import { RoomModelManager } from './roomModelManager';

jest.mock('@/core/observability/sentry', () => ({ reportError: jest.fn() }));

let warn: jest.SpyInstance;
beforeEach(() => { warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined); });
afterEach(() => warn.mockRestore());

function createExhibitWithModel(id: string, checksumChar: string): MuseumDisplay {
  const sha = checksumChar.repeat(64);
  return {
    id,
    title: id,
    description: '',
    position: [0, 0, -2],
    shape: 'cube',
    color: '#0F766E',
    model: {
      id: '10000000-0000-4000-8000-000000000001',
      storageKey: `models/${id}.glb`,
      sizeBytes: 1024,
      checksumSha256: sha,
      url: `/rooms/demo/exhibits/10000000-0000-4000-8000-000000000001/model?version=${sha}`,
    },
  };
}

function makeFakeAsset(checksumSha256: string): LoadedGlbAsset {
  const scene = new Group();
  scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
  return {
    modelId: '10000000-0000-4000-8000-000000000001',
    checksumSha256,
    scene,
    scenes: [scene],
    normalization: {
      scale: 1,
      offset: [0, 0, 0],
      size: [1, 1, 1],
      center: [0, 0.5, 0],
      radius: 0.86,
    },
    quarantinedMeshCount: 0,
    source: 'cache',
    sizeBytes: 1024,
    loadDurationMs: 5,
  };
}

describe('RoomModelManager (MOB-E6-04)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('gộp checksum trùng, giới hạn đồng thời maxConcurrent = 2, cô lập lỗi và giải phóng GPU khi dispose', async () => {
    let activeNow = 0;
    let peakActive = 0;
    let calls = 0;
    const disposeSpy = jest.spyOn(glbValidation, 'disposeModel');

    const loaderImpl = async (options: LoadGlbOptions): Promise<LoadedGlbAsset> => {
      calls += 1;
      activeNow += 1;
      peakActive = Math.max(peakActive, activeNow);
      await new Promise((resolve) => setTimeout(resolve, 15));
      activeNow -= 1;

      if (options.model.checksumSha256.startsWith('e')) {
        throw new GlbLoadError('download', 'missing', 'Mô hình đã bị gỡ.');
      }
      return makeFakeAsset(options.model.checksumSha256);
    };

    const displays: MuseumDisplay[] = [
      createExhibitWithModel('ex-1', 'a'),
      createExhibitWithModel('ex-2', 'a'), // trùng checksum 'a' với ex-1 -> không tải lại!
      createExhibitWithModel('ex-3', 'b'),
      createExhibitWithModel('ex-4', 'c'),
      createExhibitWithModel('ex-5', 'e'), // lỗi 404 -> không ảnh hưởng các hiện vật khác
    ];

    const manager = new RoomModelManager({ maxConcurrent: 2, loaderImpl });
    const states = await manager.loadRoomDisplays(displays);

    // 4 checksum khác nhau (a, b, c, e) -> chỉ tải đúng 4 lần thay vì 5.
    expect(calls).toBe(4);
    expect(peakActive).toBeLessThanOrEqual(2);
    expect(states.get('ex-1')?.status).toBe('ready');
    expect(states.get('ex-2')?.status).toBe('ready');
    expect(states.get('ex-3')?.status).toBe('ready');
    expect(states.get('ex-4')?.status).toBe('ready');
    expect(states.get('ex-5')).toMatchObject({ status: 'error', category: 'missing' });

    // Khi rời phòng -> giải phóng GPU cho đúng 3 asset thành công (a, b, c).
    manager.dispose();
    expect(disposeSpy).toHaveBeenCalledTimes(3);
  });
});

it('grounds each rotation independently when exhibits share a GLB', async () => {
  const first = createExhibitWithModel('a', 'b');
  const second = createExhibitWithModel('b', 'b');
  second.rotation = [0, 0, Math.PI / 2];
  const asset = makeFakeAsset(first.model!.checksumSha256);
  asset.scene.children[0]!.scale.set(2, 1, 1);
  const loaderImpl = jest.fn(async () => asset);
  const manager = new RoomModelManager({ loaderImpl });
  const states = await manager.loadRoomDisplays([first, second]);
  expect(loaderImpl).toHaveBeenCalledTimes(1);
  expect(states.get('a')).toMatchObject({ status: 'ready', asset: { normalization: asset.normalization } });
  const state = states.get('b');
  if (state?.status !== 'ready') throw Error('missing rotated model');
  expect(state.asset.scene).toBe(asset.scene);
  expect(state.asset.normalization.rotation).toEqual(second.rotation);
  expect(state.asset.normalization.size[1]).toBeCloseTo(2.2);
  expect(asset.normalization.rotation).toBeUndefined();
  manager.dispose();
});

/** Loader do test điều khiển: mỗi lần gọi chờ tới khi `finish` hoặc `fail` theo chữ đầu của checksum. */
function manualLoader() {
  const calls: { key: string; signal?: AbortSignal; finish: () => void; fail: (error: Error) => void }[] = [];
  const loaderImpl = (options: LoadGlbOptions) =>
    new Promise<LoadedGlbAsset>((resolve, reject) => {
      const checksum = options.model.checksumSha256;
      calls.push({
        key: checksum[0]!,
        signal: options.signal,
        finish: () => resolve(makeFakeAsset(checksum)),
        fail: reject,
      });
    });
  return { calls, loaderImpl, keys: () => calls.map((call) => call.key) };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

it('đổi số lượt tải cùng lúc: tăng thì tải thêm ngay, giảm thì chờ bớt, không tải lại', async () => {
  const { calls, loaderImpl, keys } = manualLoader();
  const manager = new RoomModelManager({ maxConcurrent: 1, loaderImpl });
  const done = manager.loadRoomDisplays(['a', 'b', 'c', 'd'].map((key) => createExhibitWithModel(key, key)));
  expect(keys()).toEqual(['a']);

  manager.setMaxConcurrent(2);
  expect(keys()).toEqual(['a', 'b']);

  manager.setMaxConcurrent(1);
  calls[0]!.finish();
  await flush();
  expect(keys()).toEqual(['a', 'b']);
  calls[1]!.finish();
  await flush();
  expect(keys()).toEqual(['a', 'b', 'c']);
  calls[2]!.finish();
  await flush();
  calls[3]!.finish();
  const states = await done;
  expect([...states.values()].map((state) => state.status)).toEqual(['ready', 'ready', 'ready', 'ready']);
  expect(calls.some((call) => call.signal?.aborted)).toBe(false);
  manager.dispose();
});

it('mô hình của phòng trước về muộn thì bỏ, không lẫn vào phòng mới', async () => {
  const disposeSpy = jest.spyOn(glbValidation, 'disposeModel');
  const { calls, loaderImpl, keys } = manualLoader();
  const manager = new RoomModelManager({ maxConcurrent: 1, loaderImpl });
  void manager.loadRoomDisplays([createExhibitWithModel('old', 'a')]);
  const next = manager.loadRoomDisplays([createExhibitWithModel('new', 'b'), createExhibitWithModel('new-2', 'c')]);
  expect(calls[0]!.signal?.aborted).toBe(true);
  calls[0]!.finish();
  await flush();
  expect(disposeSpy).toHaveBeenCalledTimes(1);
  expect(keys()).toEqual(['a', 'b']);
  calls[1]!.finish();
  await flush();
  calls[2]!.finish();
  expect([...(await next).keys()]).toEqual(['new', 'new-2']);
  manager.dispose();
  disposeSpy.mockRestore();
});

it('thử lại chỉ tải các mô hình lỗi, có thể chọn một hiện vật; góc đặt sai thì không tải lại', async () => {
  const { calls, loaderImpl, keys } = manualLoader();
  const tilted = { ...createExhibitWithModel('d', 'd'), rotation: [Infinity, 0, 0] as [number, number, number] };
  const manager = new RoomModelManager({ maxConcurrent: 4, loaderImpl });
  const done = manager.loadRoomDisplays([
    createExhibitWithModel('a', 'a'), createExhibitWithModel('b', 'b'), createExhibitWithModel('c', 'c'), tilted,
  ]);
  calls[0]!.finish();
  calls[1]!.fail(new GlbLoadError('download', 'missing', ''));
  calls[2]!.fail(new GlbLoadError('download', 'missing', ''));
  calls[3]!.finish();
  await done;
  expect(manager.getStates().get('d')).toMatchObject({ status: 'error', category: 'normalize' });

  manager.retryFailed('c');
  expect(keys()).toEqual(['a', 'b', 'c', 'd', 'c']);
  expect(manager.getStates().get('c')?.status).toBe('loading');
  calls[4]!.finish();
  await flush();
  expect(manager.getStates().get('c')?.status).toBe('ready');

  manager.retryFailed();
  expect(keys()).toEqual(['a', 'b', 'c', 'd', 'c', 'b']);
  manager.dispose();
});

describe('tự tải lại khi lỗi tạm thời', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const load = (fail: () => GlbLoadError) => {
    const loaderImpl = jest.fn(async ({ model }: LoadGlbOptions) => {
      if (loaderImpl.mock.calls.length <= 1) throw fail();
      return makeFakeAsset(model.checksumSha256);
    });
    const manager = new RoomModelManager({ loaderImpl });
    void manager.loadRoomDisplays([createExhibitWithModel('a', 'a')]);
    return { loaderImpl, manager, status: () => manager.getStates().get('a')?.status };
  };

  it('mất mạng thoáng qua: vẫn báo đang tải, sau 2 giây tải lại và hiện mô hình', async () => {
    const { loaderImpl, manager, status } = load(() => new GlbLoadError('download', 'network', ''));
    await jest.advanceTimersByTimeAsync(1_999);
    expect(status()).toBe('loading');
    expect(loaderImpl).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(status()).toBe('ready');
    manager.dispose();
  });

  it('máy chủ yêu cầu chờ: chờ đúng thời gian; chờ quá lâu thì báo lỗi để khách tự thử lại', async () => {
    const short = load(() => new GlbLoadError('download', 'rate_limit', '', 10));
    await jest.advanceTimersByTimeAsync(9_999);
    expect(short.loaderImpl).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(short.status()).toBe('ready');
    short.manager.dispose();

    const long = load(() => new GlbLoadError('download', 'rate_limit', '', 60));
    await jest.advanceTimersByTimeAsync(0);
    expect(long.status()).toBe('error');
    long.manager.dispose();
  });

  it('chỉ tự thử một lần, và không thử với tệp hỏng', async () => {
    const loaderImpl = jest.fn(async () => { throw new GlbLoadError('download', 'server', ''); });
    const manager = new RoomModelManager({ loaderImpl });
    void manager.loadRoomDisplays([createExhibitWithModel('a', 'a')]);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(loaderImpl).toHaveBeenCalledTimes(2);
    expect(manager.getStates().get('a')?.status).toBe('error');
    manager.dispose();

    const broken = load(() => new GlbLoadError('verify', 'checksum', ''));
    await jest.advanceTimersByTimeAsync(60_000);
    expect(broken.loaderImpl).toHaveBeenCalledTimes(1);
    broken.manager.dispose();
  });

  it('rời phòng trong lúc chờ thì không tải nữa', async () => {
    const { loaderImpl, manager } = load(() => new GlbLoadError('download', 'network', ''));
    await jest.advanceTimersByTimeAsync(0);
    manager.dispose();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(loaderImpl).toHaveBeenCalledTimes(1);
  });
});

it('tệp hỏng được báo kèm loại lỗi, bước lỗi và mã mô hình; lỗi mạng chỉ ghi ở máy', async () => {
  jest.mocked(reportError).mockClear();
  const failWith = async (error: GlbLoadError) => {
    const manager = new RoomModelManager({ loaderImpl: async () => { throw error; } });
    await manager.loadRoomDisplays([createExhibitWithModel('a', 'a')]);
    manager.dispose();
  };
  await failWith(new GlbLoadError('download', 'timeout', ''));
  expect(warn).toHaveBeenCalledTimes(1);
  expect(reportError).not.toHaveBeenCalled();

  const broken = new GlbLoadError('verify', 'checksum', '');
  await failWith(broken);
  expect(reportError).toHaveBeenCalledWith(broken, {
    glb_category: 'checksum', glb_stage: 'verify', glb_model: '10000000-0000-4000-8000-000000000001',
  });
});
