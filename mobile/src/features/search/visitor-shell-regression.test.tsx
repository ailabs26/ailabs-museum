import { dehydrate, onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { ApiException } from '@/core/api/api-error';
import { createQueryClient, shouldPersistQuery } from '@/core/query/query-client';
import { countCatalogue } from '@/features/settings/storage-usage';
import { searchExhibits, type SearchItem } from './search-api';
import { useExhibitSearch } from './useExhibitSearch';

jest.mock('./search-api', () => ({ searchExhibits: jest.fn() }));
const api = jest.mocked(searchExhibits);
const total = 150;
const pageSize = 12;

function exhibit(id: number): SearchItem {
  return { id: String(id), roomId: 'room-a', name: `Exhibit ${id}`, description: '', image: null };
}

function setup() {
  const client = createQueryClient();
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = renderHook(({ focused, locale, roomId }: { focused: boolean; locale: 'vi' | 'fr'; roomId: string | null }) =>
    useExhibitSearch({ locale, roomId, focused }), {
    initialProps: { locale: 'vi', focused: true, roomId: 'room-a' }, wrapper,
  });
  return { ...hook, client, dispose: () => { hook.unmount(); client.clear(); } };
}

beforeEach(() => {
  api.mockReset();
  onlineManager.setOnline(true);
});

it('requests only explicit pages, retries the failed page, deduplicates and keeps search out of offline storage', async () => {
  let pageTwoCalls = 0;
  api.mockImplementation(async (_params, page) => {
    if (page === 2 && ++pageTwoCalls === 1) throw new ApiException('Rate limited', 429, [], 60_000);
    const start = (page - 1) * pageSize + 1;
    const items = page === 3 ? [] : Array.from({length: pageSize}, (_, i) => exhibit(page === 2 ? start + i - 1 : start + i));
    return { items, page, pageSize, total };
  });
  const { result, rerender, client, dispose } = setup();
  try {
    client.setQueryData(['rooms', 'list'], []);
    act(() => result.current.setRaw('  gốm  '));
    act(() => result.current.commit());
    await waitFor(() => expect(result.current.items).toHaveLength(12));
    expect(api.mock.calls.map(([, page]) => page)).toEqual([1]);
    await act(async () => {
      const request = result.current.loadMore();
      await result.current.loadMore();
      await request;
    });
    await waitFor(() => expect(result.current.query.isFetchNextPageError).toBe(true));
    expect(result.current.items).toHaveLength(12);
    expect(api.mock.calls.map(([, page]) => page)).toEqual([1, 2]);
    await act(async () => { await result.current.loadMore(); });
    expect(api.mock.calls.map(([, page]) => page)).toEqual([1, 2]);
    const cacheEntry = client.getQueryCache().find({ queryKey: ['visitor-search', 'vi', 'room-a', 'gốm'] });
    act(() => cacheEntry?.setState({ errorUpdatedAt: Date.now() - 60_001 }));
    await waitFor(() => expect(result.current.retryAt).toBeLessThan(Date.now()));
    await act(async () => { await result.current.loadMore(); });
    await waitFor(() => expect(result.current.items.map(({ id }) => id)).toEqual(Array.from({ length: 23 }, (_, i) => String(i + 1))));
    await act(async () => { await result.current.loadMore(); });
    await waitFor(() => expect(result.current.query.data?.pages).toHaveLength(3));
    expect(result.current.query.hasNextPage).toBe(true);
    expect(api.mock.calls.map(([, page]) => page)).toEqual([1, 2, 2, 3]);
    expect(countCatalogue(client)).toBe(1);
    expect(JSON.stringify(dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery }))).not.toContain('visitor-search');
    rerender({ focused: false, locale: 'fr', roomId: 'room-a' });
    expect(api).toHaveBeenCalledTimes(4);
    rerender({ focused: true, locale: 'fr', roomId: 'room-a' });
    await waitFor(() => expect(api).toHaveBeenLastCalledWith({ q: 'gốm', roomId: 'room-a', locale: 'fr' }, 1, expect.anything()));
    expect(result.current.raw).toBe('  gốm  ');
  } finally {
    dispose();
  }
});

it('drops results from a canceled earlier term even when its transport resolves later', async () => {
  let late!: (value: { items: SearchItem[]; page: number; pageSize: number; total: number }) => void;
  api.mockImplementationOnce(() => new Promise((resolve) => { late = resolve; }))
    .mockResolvedValueOnce({ items: [exhibit(2)], page: 1, pageSize, total: 1 });
  const { result, dispose } = setup();
  try {
    act(() => result.current.setRaw('gốm'));
    act(() => result.current.commit());
    const canceled = api.mock.calls[0]?.[2];
    act(() => result.current.setRaw('sứ'));
    expect(canceled?.aborted).toBe(true);
    act(() => result.current.commit());
    await waitFor(() => expect(result.current.items).toEqual([exhibit(2)]));
    await act(async () => late({ items: [exhibit(1)], page: 1, pageSize, total: 1 }));
    expect(result.current.items).toEqual([exhibit(2)]);
  } finally {
    dispose();
  }
});
