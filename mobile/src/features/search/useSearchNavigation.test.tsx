
import { act, renderHook } from '@testing-library/react-native';
import { http } from '@/core/api/http-client';
import { useSearchNavigation } from './useSearchNavigation';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/core/api/http-client', () => ({ http: { get: jest.fn() } }));
const get = jest.mocked(http.get);
const id = 'c8a43701-5f82-4cb1-9d60-a82170000001';
const item = { id, name: 'Bình', roomId: 'room', description: '', image: null };

beforeEach(() => jest.clearAllMocks());

it('uses the known room without a network lookup', async () => {
  const { result } = renderHook(() => useSearchNavigation({
    rooms: new Map([['room', { slug: 'gom' }]]), identity: 'one', focused: true, online: true,
  }));
  await act(async () => { await result.current.openExhibit(item); });
  expect(get).not.toHaveBeenCalled();
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: id, slug: 'gom' } });
});

it('looks up at most once and discards late locations after the search changes', async () => {
  let complete!: (value: unknown) => void;
  get.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }) as never);
  const { result, rerender } = renderHook(({ identity }) => useSearchNavigation({
    rooms: new Map(), identity, focused: true, online: true,
  }), { initialProps: { identity: 'one' } });
  act(() => {
    void result.current.openExhibit(item);
    void result.current.openExhibit(item);
  });
  expect(get).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledWith(`/public/exhibits/${id}/location`, { signal: expect.anything() });
  const signal = get.mock.calls[0]?.[1]?.signal;
  rerender({ identity: 'two' });
  expect(signal?.aborted).toBe(true);
  await act(async () => complete({ exhibitId: id, roomSlug: 'gom' }));
  expect(mockPush).not.toHaveBeenCalled();
});

it('rejects a mismatched published location and allows retry', async () => {
  get.mockResolvedValueOnce({ exhibitId: 'c8a43701-5f82-4cb1-9d60-a82170000002', roomSlug: 'wrong' })
    .mockResolvedValueOnce({ exhibitId: id, roomSlug: 'gom' });
  const { result } = renderHook(() => useSearchNavigation({
    rooms: new Map(), identity: 'one', focused: true, online: true,
  }));
  await act(async () => { await result.current.openExhibit(item); });
  expect(mockPush).not.toHaveBeenCalled();
  expect(result.current.failedItem).toEqual(item);
  await act(async () => result.current.retry());
  expect(mockPush).toHaveBeenCalledTimes(1);
});
