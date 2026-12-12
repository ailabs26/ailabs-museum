import { act, renderHook } from '@testing-library/react-native';
import { usePullRefresh } from './usePullRefresh';

it('shows the spinner only while the pull runs and ignores a second pull meanwhile', async () => {
  let finish: () => void = () => undefined;
  const refresh = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
  const { result } = renderHook(() => usePullRefresh(refresh));
  expect(result.current.refreshing).toBe(false);

  let first: Promise<void> | undefined;
  act(() => { first = result.current.onRefresh(); });
  expect(result.current.refreshing).toBe(true);
  await act(async () => { await result.current.onRefresh(); });
  expect(refresh).toHaveBeenCalledTimes(1);

  await act(async () => { finish(); await first; });
  expect(result.current.refreshing).toBe(false);
});

it('turns the spinner off when the refresh fails', async () => {
  const { result } = renderHook(() => usePullRefresh(() => Promise.reject(new Error('offline'))));
  await act(async () => { await result.current.onRefresh(); });
  expect(result.current.refreshing).toBe(false);
});
