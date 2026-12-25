import { act, renderHook } from '@testing-library/react-native';
import type { LoadGlbOptions, LoadedGlbAsset } from './glbLoader';
import type { MuseumDisplay } from './museumTypes';
import { useRoomModels } from './useRoomModels';

const display = (id: string, char: string): MuseumDisplay => {
  const sha = char.repeat(64);
  return {
    id, title: id, description: '', position: [0, 0, 0], shape: 'cube', color: '#000',
    model: { id: '10000000-0000-4000-8000-000000000001', storageKey: `models/${id}.glb`, sizeBytes: 1, checksumSha256: sha, url: `/model?version=${sha}` },
  };
};
const asset = (checksumSha256: string) => ({ checksumSha256, scenes: [] }) as unknown as LoadedGlbAsset;

function setup(displays: MuseumDisplay[], loaderImpl: (options: LoadGlbOptions) => Promise<LoadedGlbAsset>) {
  const context = { roomId: 'room', displays, managerOptions: { loaderImpl } };
  return renderHook(({ max }: { max: number }) => useRoomModels(context, max), { initialProps: { max: 3 } });
}

it('đổi mức chất lượng trong phòng giữ nguyên mô hình đã tải, không tải lại', async () => {
  const loaderImpl = jest.fn(async ({ model }: LoadGlbOptions) => asset(model.checksumSha256));
  const { result, rerender } = setup([display('a', 'a'), display('b', 'b')], loaderImpl);
  await act(async () => {});
  expect(result.current.get('a')?.status).toBe('ready');

  rerender({ max: 1 });
  expect(result.current.get('a')?.status).toBe('ready');
  await act(async () => {});
  expect(result.current.get('b')?.status).toBe('ready');
  expect(loaderImpl).toHaveBeenCalledTimes(2);
});

it('rời phòng thì hủy các lượt tải đang chạy', () => {
  const signals: (AbortSignal | undefined)[] = [];
  const { unmount } = setup([display('a', 'a')], ({ signal }) => {
    signals.push(signal);
    return new Promise(() => {});
  });
  expect(signals[0]?.aborted).toBe(false);
  unmount();
  expect(signals[0]?.aborted).toBe(true);
});
