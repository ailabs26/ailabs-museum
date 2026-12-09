import { IsRestoringProvider, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { roomKeys } from '@/features/catalogue/room-queries';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';
import { detail, firstRoom, rooms, secondRoom } from './homeFixtures';
import { useHomeContent } from './useHomeContent';

jest.mock('@/features/scene3d/publicRoomApi', () => ({ publicRoomApi: { list: jest.fn(), detail: jest.fn() } }));
const list = jest.mocked(publicRoomApi.list);
const roomDetail = jest.mocked(publicRoomApi.detail);

function setup(restoring = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <IsRestoringProvider value={restoring}>{children}</IsRestoringProvider>
    </QueryClientProvider>
  );
  return { client, wrapper };
}

beforeEach(() => {
  onlineManager.setOnline(true);
  list.mockReset().mockResolvedValue(rooms);
  roomDetail.mockReset().mockResolvedValue(detail);
});
afterEach(() => onlineManager.setOnline(true));

it('loads only the list and first detail for nine rooms', async () => {
  const { wrapper } = setup();
  const { result } = renderHook(useHomeContent, { wrapper });
  expect(roomDetail).not.toHaveBeenCalled();
  await waitFor(() => expect(result.current.featuredState).toBe('ready'));
  expect(result.current.rooms).toEqual([firstRoom, secondRoom]);
  expect(list).toHaveBeenCalledTimes(1);
  expect(roomDetail).toHaveBeenCalledTimes(1);
  expect(roomDetail).toHaveBeenCalledWith(firstRoom.slug, expect.anything());
});

it('keeps restoration loading, pauses offline, and treats an empty response as empty', async () => {
  const restoring = renderHook(useHomeContent, { wrapper: setup(true).wrapper });
  expect(restoring.result.current.roomsState).toBe('loading');
  expect(list).not.toHaveBeenCalled();
  restoring.unmount();

  onlineManager.setOnline(false);
  list.mockResolvedValue([]);
  const { result } = renderHook(useHomeContent, { wrapper: setup().wrapper });
  expect(result.current.roomsState).toBe('offline');
  await act(async () => { onlineManager.setOnline(true); });
  await waitFor(() => expect(result.current.roomsState).toBe('empty'));
  expect(roomDetail).not.toHaveBeenCalled();
});

it('keeps cached data after a failed refresh and retries only the selected query', async () => {
  const { client, wrapper } = setup();
  client.setQueryData(roomKeys.list(), rooms);
  client.setQueryData(roomKeys.detail(firstRoom.slug), detail);
  const { result } = renderHook(useHomeContent, { wrapper });
  roomDetail.mockRejectedValueOnce(new Error('server error'));
  await act(async () => { result.current.retryFeatured(); });
  await waitFor(() => expect(client.getQueryState(roomKeys.detail(firstRoom.slug))?.status).toBe('error'));
  expect(result.current.featuredState).toBe('ready');
  expect(result.current.hero?.exhibit.id).toBe('c');
  expect(list).not.toHaveBeenCalled();
  expect(roomDetail).toHaveBeenCalledTimes(1);
  await act(async () => { result.current.retryRooms(); });
  await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
});

it('ignores a delayed previous detail and flags a settled identity mismatch', async () => {
  const { client, wrapper } = setup();
  const otherDetail = { ...secondRoom, exhibits: [] };
  let finishPrevious!: (value: typeof detail) => void;
  roomDetail.mockImplementationOnce(() => new Promise((resolve) => { finishPrevious = resolve; }));
  roomDetail.mockResolvedValueOnce(otherDetail);
  const { result } = renderHook(useHomeContent, { wrapper });
  await waitFor(() => expect(roomDetail).toHaveBeenCalledTimes(1));
  act(() => { client.setQueryData(roomKeys.list(), [secondRoom, firstRoom]); });
  await waitFor(() => expect(result.current.featuredState).toBe('empty'));
  await act(async () => { finishPrevious(detail); });
  expect(result.current.firstRoom?.slug).toBe(secondRoom.slug);
  expect(result.current.hero).toBeUndefined();
  act(() => { client.setQueryData(roomKeys.detail(secondRoom.slug), { ...detail, slug: secondRoom.slug }); });
  await waitFor(() => expect(result.current.featuredState).toBe('error'));
  expect(result.current.featured).toEqual([]);
});

it('shows offline when refreshing unusable cached detail is paused', async () => {
  const { client, wrapper } = setup();
  client.setQueryData(roomKeys.list(), rooms);
  client.setQueryData(roomKeys.detail(firstRoom.slug), { ...detail, id: secondRoom.id });
  const { result } = renderHook(useHomeContent, { wrapper });
  expect(result.current.featuredState).toBe('error');
  onlineManager.setOnline(false);
  await act(async () => { result.current.retryFeatured(); });
  await waitFor(() => expect(result.current.featuredState).toBe('offline'));
  expect(result.current.hero).toBeUndefined();
});
