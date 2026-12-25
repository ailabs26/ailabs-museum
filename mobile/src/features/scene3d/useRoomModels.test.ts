import { onlineManager } from '@tanstack/react-query';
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

function setup(
  displays: MuseumDisplay[],
  loaderImpl: (options: LoadGlbOptions) => Promise<LoadedGlbAsset>,
  initial: { max?: number; selected?: string } = {},
) {
  const context = { roomId: 'room', displays, managerOptions: { loaderImpl } };
  return renderHook(({ max, selected }: { max: number; selected: string | null }) => useRoomModels(context, max, selected), {
    initialProps: { max: 3, selected: null as string | null, ...initial },
  });
}

it('đổi mức chất lượng trong phòng giữ nguyên mô hình đã tải, không tải lại', async () => {
  const loaderImpl = jest.fn(async ({ model }: LoadGlbOptions) => asset(model.checksumSha256));
  const { result, rerender } = setup([display('a', 'a'), display('b', 'b')], loaderImpl);
  await act(async () => {});
  expect(result.current.states.get('a')?.status).toBe('ready');

  rerender({ max: 1, selected: null });
  expect(result.current.states.get('a')?.status).toBe('ready');
  await act(async () => {});
  expect(result.current.states.get('b')?.status).toBe('ready');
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

it('tải hiện vật đang chọn trước, rồi tới hiện vật khách vừa chọn', async () => {
  const order: string[] = [];
  const finish: (() => void)[] = [];
  const { rerender } = setup(
    ['a', 'b', 'c', 'd'].map((id) => display(id, id)),
    ({ model }) => new Promise((resolve) => {
      order.push(model.checksumSha256[0]!);
      finish.push(() => resolve(asset(model.checksumSha256)));
    }),
    { max: 1, selected: 'c' },
  );
  expect(order).toEqual(['c']);
  rerender({ max: 1, selected: 'd' });
  await act(async () => finish[0]!());
  expect(order).toEqual(['c', 'd']);
  await act(async () => finish[1]!());
  expect(order).toEqual(['c', 'd', 'a']);
});

it('có mạng trở lại thì tự tải nốt mô hình bị lỗi', async () => {
  let online = false;
  const loaderImpl = jest.fn(async ({ model }: LoadGlbOptions) => {
    if (!online) throw new Error('offline');
    return asset(model.checksumSha256);
  });
  act(() => onlineManager.setOnline(false));
  const { result } = setup([display('a', 'a')], loaderImpl);
  await act(async () => {});
  expect(result.current.states.get('a')?.status).toBe('error');
  online = true;
  await act(async () => onlineManager.setOnline(true));
  expect(result.current.states.get('a')?.status).toBe('ready');
});
