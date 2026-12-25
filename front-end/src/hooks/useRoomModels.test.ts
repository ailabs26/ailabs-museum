import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMuseumModel } from '@/helpers/loadMuseumModel';
import { ModelAssetError } from '@/helpers/modelDiagnostics';
import type { LoadedModel } from '@/helpers/roomModelAssets';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import type { PublicModel } from '@/validations/roomSchema';
import { cleanupHooks, installDom, renderHook, settle, waitUntil } from './renderHook.testHelper';
import { uuid } from './roomFixtures.testHelper';
import { useRoomModels } from './useRoomModels';

vi.mock('@/helpers/loadMuseumModel', () => ({ loadMuseumModel: vi.fn() }));
const load = vi.mocked(loadMuseumModel);

const checksum = (letter: string) => letter.repeat(64);
const model = (letter: string): PublicModel => ({
  id: uuid(1), storageKey: `models/${letter}.glb`, sizeBytes: 8, checksumSha256: checksum(letter),
  url: `/rooms/phong-1/exhibits/${uuid(101)}/model?version=${checksum(letter)}`,
});
const display = (id: string, letter?: string, extra: Partial<MuseumDisplay> = {}) =>
  ({ id, roomId: 'r1', title: id, model: letter ? model(letter) : null, ...extra }) as MuseumDisplay;
const asset = () => ({ scene: {}, scenes: [], normalization: {} }) as unknown as LoadedModel;

describe('useRoomModels', () => {
  beforeEach(() => {
    installDom();
    load.mockReset().mockImplementation(async () => asset());
  });
  afterEach(() => {
    cleanupHooks();
    vi.restoreAllMocks();
  });

  const mount = (displays: readonly MuseumDisplay[]) => renderHook((value: readonly MuseumDisplay[]) => useRoomModels(value), { props: displays });
  const loadedKeys = () => load.mock.calls.map(([source]) => source.checksumSha256[0]);

  it('hai hiện vật dùng chung file chỉ tải một lần; bỏ hiện vật ngoài phòng và không có model', async () => {
    const { result } = mount([display('1', 'a'), display('2', 'a'), display('3', 'b', { isOutsideRoom: true }), display('4')]);
    await waitUntil(() => result.current.models[checksum('a')]?.status === 'ready');
    expect(loadedKeys()).toEqual(['a']);
    expect(Object.keys(result.current.models)).toEqual([checksum('a')]);
  });

  it('render lại với danh sách mới nhưng cùng model → không tải lại', async () => {
    const view = mount([display('1', 'a')]);
    await waitUntil(() => view.result.current.models[checksum('a')]?.status === 'ready');
    const before = view.result.current.models;
    view.rerender([display('1', 'a', { title: 'Tên mới' })]);
    await settle();
    expect(loadedKeys()).toEqual(['a']);
    expect(view.result.current.models).toBe(before);
  });

  it('đổi phòng → hủy tải dở, không còn thấy model phòng cũ', async () => {
    load.mockImplementation((source) => (source.checksumSha256 === checksum('a') ? new Promise(() => undefined) : Promise.resolve(asset())));
    const view = mount([display('1', 'a')]);
    const signal = load.mock.calls[0][1];
    expect(signal.aborted).toBe(false);
    view.rerender([display('2', 'b')]);
    expect(signal.aborted).toBe(true);
    await waitUntil(() => view.result.current.models[checksum('b')]?.status === 'ready');
    expect(Object.keys(view.result.current.models)).toEqual([checksum('b')]);
  });

  it('rời trang → hủy tải', () => {
    const view = mount([display('1', 'a')]);
    view.unmount();
    expect(load.mock.calls[0][1].aborted).toBe(true);
  });

  it('tải lỗi → ghi nhận cho từng hiện vật dùng file đó, thử lại được', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    load.mockRejectedValueOnce(new ModelAssetError('download', 'network'));
    const { result } = mount([display('1', 'a'), display('2', 'a')]);
    await waitUntil(() => result.current.models[checksum('a')]?.status === 'error');
    expect(warn.mock.calls.map(([, event]) => event)).toEqual([
      expect.objectContaining({ artifactId: '1', roomId: 'r1', category: 'network', attempt: 1 }),
      expect.objectContaining({ artifactId: '2', roomId: 'r1', category: 'network', attempt: 1 }),
    ]);
    act(() => { result.current.retry(checksum('a')); });
    await waitUntil(() => result.current.models[checksum('a')]?.status === 'ready');
    expect(load).toHaveBeenCalledTimes(2);
  });
});
