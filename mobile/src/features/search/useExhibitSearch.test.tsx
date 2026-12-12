
import { QueryClient, QueryClientProvider, IsRestoringProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { ApiException } from '@/core/api/api-error';
import { searchExhibits } from './search-api';
import { useExhibitSearch } from './useExhibitSearch';

jest.mock('./search-api', () => ({ searchExhibits: jest.fn() }));
const search = jest.mocked(searchExhibits);
const firstPage = { items: [], page: 1, pageSize: 12, total: 0 };

beforeEach(() => {
  jest.useFakeTimers();
  search.mockReset().mockResolvedValue(firstPage);
});
afterEach(() => jest.useRealTimers());

function setup(isRestoring = false) {
  const client = new QueryClient();
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <IsRestoringProvider value={isRestoring}>{children}</IsRestoringProvider>
    </QueryClientProvider>
  );
  const hook = renderHook(({ focused }) => useExhibitSearch({ locale: 'vi', roomId: null, focused }), {
    wrapper, initialProps: { focused: true },
  });
  return { ...hook, client };
}

it('waits exactly 300ms, allows one CJK character and keeps result keys off disk', async () => {
  const { result, client } = setup();
  expect(search).not.toHaveBeenCalled();
  act(() => result.current.setRaw('  陶  '));
  act(() => jest.advanceTimersByTime(299));
  expect(search).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(search).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledWith({ q: '陶', locale: 'vi', roomId: null }, 1, expect.anything());
  expect(client.getQueryCache().find({ queryKey: ['visitor-search', 'vi', null, '陶'] }))
    .toMatchObject({ meta: { persist: false }, gcTime: 120000 });
  act(() => result.current.clear());
  expect(result.current.items).toEqual([]);
  expect(result.current.raw).toBe('');
});

it('submits immediately and aborts a request when the tab blurs', async () => {
  search.mockImplementationOnce(() => new Promise(() => {}));
  const { result, rerender } = setup();
  act(() => result.current.setRaw('Gốm'));
  act(() => result.current.commit());
  expect(search).toHaveBeenCalledTimes(1);
  const signal = search.mock.calls[0]?.[2];
  rerender({ focused: false });
  expect(signal?.aborted).toBe(true);
});

it('does not automatically retry a rate-limited query when returning to the tab', async () => {
  search.mockRejectedValueOnce(new ApiException('Rate limited', 429, [], 60000));
  const { result, rerender } = setup();
  act(() => result.current.setRaw('Gốm'));
  await act(async () => { result.current.commit(); });
  await act(async () => { jest.advanceTimersByTime(10); });
  expect(search).toHaveBeenCalledTimes(1);
  rerender({ focused: false });
  rerender({ focused: true });
  await act(async () => { jest.advanceTimersByTime(10); });
  expect(search).toHaveBeenCalledTimes(1);
});

it('keeps search disabled while restoring persisted cache', () => {
  const { result } = setup(true);
  act(() => result.current.setRaw('Gốm'));
  act(() => jest.advanceTimersByTime(300));
  expect(search).not.toHaveBeenCalled();
});

it('submits a recent term immediately without waiting for the debounce', async () => {
  const { result } = setup();
  await act(async () => result.current.submit('  bình gốm '));
  expect(result.current.raw).toBe('  bình gốm ');
  expect(result.current.committed).toBe('bình gốm');
  expect(search).toHaveBeenCalledWith({ q: 'bình gốm', locale: 'vi', roomId: null }, 1, expect.anything());
});
