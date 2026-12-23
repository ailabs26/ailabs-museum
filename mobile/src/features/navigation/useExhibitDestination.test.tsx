import { IsRestoringProvider, QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { ApiException } from '@/core/api/api-error';
import type { ExhibitIntent } from './deepLinkParams';
import { fetchExhibitLocation } from './exhibit-location-api';
import { createQueryClient, shouldPersistQuery } from '@/core/query/query-client';
import { useExhibitDestination } from './useExhibitDestination';

jest.mock('./exhibit-location-api', () => ({ fetchExhibitLocation: jest.fn() }));

const first = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const second = '11111111-2222-4333-8444-555555555555';
const api = jest.mocked(fetchExhibitLocation);
const clients = new Set<QueryClient>();
const lookup = (exhibitId: string = first): ExhibitIntent => ({ kind: 'lookup', exhibitId });
const key = ['visitor-exhibit-location', first];
const room = (slug: string, roomId: string) => ({ id: roomId, slug, exhibits: [{ id: first, roomId }] });

function setup(intent: ExhibitIntent = lookup(), options: { restoring?: boolean; client?: QueryClient } = {}) {
  const client = options.client ?? new QueryClient();
  clients.add(client);
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <IsRestoringProvider value={options.restoring ?? false}>{children}</IsRestoringProvider>
    </QueryClientProvider>
  );
  return {
    client,
    ...renderHook(({ intent, focused }) => useExhibitDestination(intent, focused), {
      wrapper, initialProps: { intent, focused: true },
    }),
  };
}

beforeEach(() => {
  onlineManager.setOnline(true);
  api.mockReset();
});
afterEach(() => {
  cleanup();
  for (const client of clients) client.clear();
  clients.clear();
  onlineManager.setOnline(true);
});

it('never looks up explicit or invalid routes and waits for restore', () => {
  const explicit = setup({ kind: 'explicit', exhibitId: first, slug: 'ceramics' });
  expect(explicit.result.current).toEqual({ status: 'ready', exhibitId: first, slug: 'ceramics' });
  expect(setup({ kind: 'invalid' }).result.current.status).toBe('invalid');
  expect(setup(lookup(), { restoring: true }).result.current.status).toBe('loading');
  expect(api).not.toHaveBeenCalled();
});

it('queries a fresh location instead of showing stale data, and never falls back after 404', async () => {
  const client = new QueryClient();
  client.setQueryData(key, { exhibitId: first, roomSlug: 'old' });
  client.setQueryData(['rooms', 'detail', 'old'], room('old', second));
  let fail!: (error: Error) => void;
  api.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  const { result } = setup(lookup(), { client });
  expect(result.current.status).toBe('loading');
  await act(async () => fail(new ApiException('not published', 404)));
  await waitFor(() => expect(result.current.status).toBe('not-found'));
  expect(api).toHaveBeenCalledTimes(1);
  expect(client.getQueryCache().find({ queryKey: key })?.meta).toEqual({ persist: false });
});

it('uses a short-lived location entry excluded from the persisted cache', async () => {
  api.mockResolvedValueOnce({ exhibitId: first, roomSlug: 'ceramics' });
  const client = createQueryClient();
  const { result } = setup(lookup(), { client });
  await waitFor(() => expect(result.current.status).toBe('ready'));
  const entry = client.getQueryCache().find({ queryKey: key, exact: true });
  if (!entry) throw new Error('Missing location query');
  expect(entry.gcTime).toBe(120000);
  expect(shouldPersistQuery(entry)).toBe(false);
});

it('only resolves offline from one matching cached room and revalidates upon reconnect', async () => {
  onlineManager.setOnline(false);
  const { client, result } = setup();
  expect(result.current.status).toBe('offline');
  act(() => client.setQueryData(['rooms', 'detail', 'ceramics'], room('ceramics', second)));
  expect(result.current).toEqual({ status: 'ready', slug: 'ceramics', exhibitId: first });
  act(() => client.setQueryData(['rooms', 'detail', 'history'], room('history', first)));
  expect(result.current.status).toBe('offline');
  expect(api).not.toHaveBeenCalled();

  act(() => client.removeQueries({queryKey: ['rooms', 'detail', 'history'], exact: true}));
  api.mockResolvedValueOnce({ exhibitId: first, roomSlug: 'new-room' });
  act(() => onlineManager.setOnline(true));
  expect(result.current.status).toBe('loading');
  await waitFor(() => expect(result.current).toEqual({ status: 'ready', slug: 'new-room', exhibitId: first }));
  expect(api).toHaveBeenCalledTimes(1);
});

it('deduplicates a shared ID and ignores the late result after switching IDs', async () => {
  let resolveFirst!: (location: {exhibitId: string; roomSlug: string}) => void;
  api.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }));
  api.mockResolvedValueOnce({ exhibitId: second, roomSlug: 'history' });
  const { client, result, rerender } = setup();
  const other = setup(lookup(), { client });
  expect(api).toHaveBeenCalledTimes(1);
  const signal = api.mock.calls[0]?.[1];
  other.unmount();
  expect(signal?.aborted).toBe(false);
  rerender({ intent: lookup(second), focused: true });
  await waitFor(() => expect(signal?.aborted).toBe(true));
  await waitFor(() => expect(result.current).toEqual({ status: 'ready', slug: 'history', exhibitId: second }));
  await act(async () => resolveFirst({ exhibitId: first, roomSlug: 'old' }));
  expect(result.current).toEqual({ status: 'ready', slug: 'history', exhibitId: second });
});

it('disables retry after 429 until the server deadline and does not auto-fetch on return', async () => {
  api.mockRejectedValueOnce(new ApiException('Rate limited', 429, [], 60000));
  const { result, client, rerender } = setup();
  await waitFor(() => expect(result.current).toEqual({ status: 'error', retry: undefined }));
  rerender({ intent: lookup(), focused: false });
  rerender({ intent: lookup(), focused: true });
  expect(api).toHaveBeenCalledTimes(1);
  const cached = client.getQueryCache().find({ queryKey: key, exact: true });
  act(() => cached?.setState({ errorUpdatedAt: Date.now() - 60001 }));
  await waitFor(() => expect(result.current).toEqual({ status: 'error', retry: expect.any(Function) }));
  expect(api).toHaveBeenCalledTimes(1);
  api.mockResolvedValueOnce({ exhibitId: first, roomSlug: 'ceramics' });
  act(() => { if (result.current.status === 'error') result.current.retry?.(); });
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(api).toHaveBeenCalledTimes(2);
});
