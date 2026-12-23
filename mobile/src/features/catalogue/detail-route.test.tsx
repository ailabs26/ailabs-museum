import { IsRestoringProvider, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { ApiException } from '@/core/api/api-error';
import { analytics } from '@/core/observability/analytics';
import { fetchExhibitLocation } from '@/features/navigation/exhibit-location-api';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import ExhibitDetailScreen from '../../../app/exhibit/[exhibitId]';
import ReportScreen from '../../../app/report/[exhibitId]';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';
import type { PublicRoomExhibitPayload, PublicRoomPayload } from '@/features/scene3d/museumTypes';
import { CatalogueSurface } from './CatalogueSurface';
import { ContentReportForm } from './ContentReportForm';
import { roomKeys } from './room-queries';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SavedProvider } from '@/features/saved/SavedProvider';
import { loadSavedState } from '@/features/saved/savedStore';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockLocation = jest.mocked(fetchExhibitLocation);
const exhibitId = '20000000-0000-4000-8000-000000000002';
const numberedExhibitId = (index: number) => `30000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
let mockParams: Record<string, string | string[] | undefined>;
let mockScene = true;
const clients = new Set<QueryClient>();
jest.mock('@/features/navigation/useVisitorLinkParams', () => ({
  useVisitorLinkParams: () => jest.requireMock('expo-router').useLocalSearchParams(),
}));
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return {
    Link: ({ href, children, replace }: { href: unknown; children: ReactNode; replace?: boolean }) =>
      <Slot onPress={() => (replace ? mockReplace : mockPush)(href)}>{children}</Slot>,
    useRouter: () => ({ push: mockPush }),
    useLocalSearchParams: () => mockParams,
    useFocusEffect: jest.requireActual('react').useEffect,
  };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native/Libraries/AppState/AppState', () => ({
  currentState: 'active', addEventListener: () => ({ remove: jest.fn() }),
}));
jest.mock('@/config/env', () => ({ ...jest.requireActual('@/config/env'), isFeatureEnabled: () => mockScene }));
jest.mock('@/features/navigation/exhibit-location-api', () => ({ fetchExhibitLocation: jest.fn() }));
jest.mock('@/features/scene3d/publicRoomApi', () => ({ publicRoomApi: { detail: jest.fn() } }));

const exhibit: PublicRoomExhibitPayload = {
  id: exhibitId, roomId: 'room-id', name: 'Bình gốm', description: 'Mô tả', displayOrder: 0,
  placeholderShape: 'box', placeholderColor: '#fff',
};
const room: PublicRoomPayload = { id: exhibit.roomId, slug: 'gom', name: 'Phòng gốm', description: null, exhibits: [exhibit] };

beforeEach(() => {
  mockParams = { exhibitId, slug: 'gom' };
  mockScene = true;
  mockPush.mockReset();
  mockReplace.mockReset();
  mockLocation.mockReset();
  jest.mocked(publicRoomApi.detail).mockReset();
});

afterEach(() => {
  cleanup();
  for (const client of clients) client.clear();
  clients.clear();
});

function setup(cached = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false, gcTime: Infinity } },
  });
  clients.add(client);
  if (cached) client.setQueryData(roomKeys.detail('gom'), room);
  const wrap = (node: ReactNode) => <QueryClientProvider client={client}>{node}</QueryClientProvider>;
  return { client, wrap };
}

it('uses the scoped detail surface without reserving space for the existing Stack header', () => {
  const { wrap } = setup();
  render(wrap(<ExhibitDetailScreen />));
  expect(screen.UNSAFE_getByType(CatalogueSurface).props.edges).toEqual(['bottom', 'left', 'right']);
  expect(screen.getByRole('header', { name: 'Bình gốm' })).toBeOnTheScreen();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('ghi một lượt xem trang 2D khi có nội dung, làm mới dữ liệu không tính thêm', async () => {
  const track = jest.spyOn(analytics, 'track').mockImplementation(() => {});
  try {
    let resolve!: (value: PublicRoomPayload) => void;
    jest.mocked(publicRoomApi.detail).mockReturnValue(new Promise((done) => { resolve = done; }));
    const { client, wrap } = setup(false);
    render(wrap(<ExhibitDetailScreen />));
    expect(track).not.toHaveBeenCalled();
    await act(async () => resolve(room));
    expect(await screen.findByRole('header', { name: 'Bình gốm' })).toBeOnTheScreen();
    act(() => {
      client.setQueryData(roomKeys.detail('gom'), { ...room, exhibits: [{ ...exhibit, name: 'Bình gốm mới' }] });
    });
    expect(await screen.findByRole('header', { name: 'Bình gốm mới' })).toBeOnTheScreen();
    expect(track.mock.calls).toEqual([['exhibit_view', { exhibitId, mode: 'detail' }]]);
  } finally {
    track.mockRestore();
  }
});

it('không ghi lượt xem khi hiện vật không có trong phòng', () => {
  const track = jest.spyOn(analytics, 'track').mockImplementation(() => {});
  try {
    const { client, wrap } = setup();
    client.setQueryData(roomKeys.detail('gom'), { ...room, exhibits: [] });
    render(wrap(<ExhibitDetailScreen />));
    expect(track).not.toHaveBeenCalled();
  } finally {
    track.mockRestore();
  }
});

it('uses the cached room context for the legacy roomSlug parameter', () => {
  mockParams = { exhibitId, roomSlug: 'gom' };
  const { wrap } = setup();
  render(wrap(<ExhibitDetailScreen />));
  expect(screen.getByText('Phòng gốm')).toBeOnTheScreen();
  expect(screen.getByText('Mô tả').props.numberOfLines).toBeUndefined();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('links to the matching catalogue and 3D room, and hides the 3D link when disabled', () => {
  const { wrap } = setup();
  const { rerender } = render(wrap(<ExhibitDetailScreen />));
  fireEvent.press(screen.getByRole('link', { name: 'Phòng gốm' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: 'gom' } });
  fireEvent.press(screen.getByRole('link', { name: 'Tham quan 3D' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: 'gom', exhibitId } });
  mockScene = false;
  rerender(wrap(<ExhibitDetailScreen />));
  expect(screen.queryByRole('link', { name: 'Tham quan 3D' })).toBeNull();
});

it('closes the viewer when the app goes to background and does not reopen it', () => {
  let appStateChange!: (state: AppStateStatus) => void;
  const remove = jest.fn();
  const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    appStateChange = handler;
    return { remove };
  });
  try {
    const { client, wrap } = setup();
    client.setQueryData(roomKeys.detail('gom'), { ...room, exhibits: [{
      ...exhibit, image: { id: 'image', url: 'https://example.test/photo.png', mimeType: 'image/png' },
    }] });
    const { unmount } = render(wrap(<ExhibitDetailScreen />));
    fireEvent.press(screen.getByRole('imagebutton'));
    expect(screen.getByTestId('image-viewer')).toBeOnTheScreen();
    act(() => appStateChange('background'));
    expect(screen.queryByTestId('image-viewer')).toBeNull();
    act(() => appStateChange('active'));
    expect(screen.queryByTestId('image-viewer')).toBeNull();
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  } finally {
    listen.mockRestore();
  }
});

const revisionId = '03123456-692b-4ab0-a257-ee69aac44880';

it('opens report with the published revision the visitor saw', () => {
  const { client, wrap } = setup();
  client.setQueryData(roomKeys.detail('gom'), { ...room, exhibits: [{ ...exhibit, revisionId }] });
  render(wrap(<ExhibitDetailScreen />));
  fireEvent.press(screen.getByRole('button', { name: 'Báo cáo nội dung sai' }));
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: '/report/[exhibitId]', params: { exhibitId, reportedRevisionId: revisionId },
  });
});

const revisionCases: [string | string[] | undefined, string | undefined][] = [
  [revisionId, revisionId], [undefined, undefined], ['invalid', undefined], [[revisionId], undefined],
];
it.each(revisionCases)('validates the optional report revision %p', (value, expected) => {
  mockParams = { exhibitId, reportedRevisionId: value };
  render(<ToastProvider><ReportScreen /></ToastProvider>);
  expect(screen.UNSAFE_getByType(ContentReportForm).props.reportedRevisionId).toBe(expected);
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('does not show not-found while restoring the cache', () => {
  const { wrap } = setup(false);
  render(wrap(<IsRestoringProvider value={true}><ExhibitDetailScreen /></IsRestoringProvider>));
  expect(screen.getByRole('progressbar', { name: 'Đang tải hiện vật…' })).toBeOnTheScreen();
  expect(screen.queryByText('Không tìm thấy hiện vật')).toBeNull();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('offers no retry for an uncached offline detail', () => {
  onlineManager.setOnline(false);
  try {
    const { wrap } = setup(false);
    render(wrap(<ExhibitDetailScreen />));
    expect(screen.getByText(/Bạn đang offline/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
    expect(publicRoomApi.detail).not.toHaveBeenCalled();
  } finally {
    cleanup();
    onlineManager.setOnline(true);
  }
});

it('does not query for an invalid route and offers a way back to Rooms', () => {
  mockParams = { exhibitId: [exhibitId, 'other'], slug: 'gom' };
  const { wrap } = setup(false);
  render(wrap(<ExhibitDetailScreen />));
  fireEvent.press(screen.getByRole('link', { name: 'Danh sách phòng' }));
  expect(mockReplace).toHaveBeenCalledWith('/rooms');
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('retries the matching room after a generic failure and keeps content when refreshing fails later', async () => {
  const { client, wrap } = setup(false);
  const detail = jest.mocked(publicRoomApi.detail);
  detail.mockRejectedValueOnce(new Error('Private API error')).mockResolvedValueOnce(room);
  render(wrap(<ExhibitDetailScreen />));
  expect(await screen.findByRole('alert', { name: 'Không tải được hiện vật' })).toBeOnTheScreen();
  expect(screen.queryByText('Private API error')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByRole('header', { name: 'Bình gốm' })).toBeOnTheScreen();
  expect(detail.mock.calls.map(([slug]) => slug)).toEqual(['gom', 'gom']);
  detail.mockRejectedValueOnce(new Error('Background refresh failed'));
  await act(async () => { await client.invalidateQueries({ queryKey: roomKeys.detail('gom') }); });
  expect(screen.getByRole('header', { name: 'Bình gốm' })).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('shows only the requested published detail in a large room and reuses the fetched room', async () => {
  const { wrap } = setup(false);
  const large = Array.from({ length: 150 }, (_, index) => ({
    ...exhibit, id: numberedExhibitId(index), displayOrder: index, name: `Hiện vật ${index}`,
  }));
  const detail = jest.mocked(publicRoomApi.detail).mockResolvedValue({ ...room, exhibits: large });
  mockParams = { exhibitId: numberedExhibitId(149), slug: 'gom' };
  const { rerender } = render(wrap(<ExhibitDetailScreen />));
  expect(await screen.findByRole('header', { name: 'Hiện vật 149' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Hiện vật 148' })).toBeNull();
  mockParams = { exhibitId: numberedExhibitId(148), slug: 'gom' };
  rerender(wrap(<ExhibitDetailScreen />));
  expect(screen.getByRole('header', { name: 'Hiện vật 148' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Hiện vật 149' })).toBeNull();
  expect(detail).toHaveBeenCalledTimes(1);
});


it('resolves an ID-only link with one location request and one target room request', async () => {
  mockParams = { exhibitId };
  const { wrap } = setup(false);
  mockLocation.mockResolvedValue({ exhibitId, roomSlug: 'gom' });
  const detail = jest.mocked(publicRoomApi.detail).mockResolvedValue(room);
  render(wrap(<ExhibitDetailScreen />));
  expect(await screen.findByRole('header', { name: 'Bình gốm' })).toBeOnTheScreen();
  expect(mockLocation.mock.calls.map(([id]) => id)).toEqual([exhibitId]);
  expect(detail.mock.calls.map(([slug]) => slug)).toEqual(['gom']);
});

it('waits for refreshed membership on an ID-only link even with a fresh cached room', async () => {
  mockParams = { exhibitId };
  const { wrap } = setup();
  mockLocation.mockResolvedValue({ exhibitId, roomSlug: 'gom' });
  let resolveRoom!: (next: PublicRoomPayload) => void;
  const detail = jest.mocked(publicRoomApi.detail).mockImplementationOnce(() =>
    new Promise((resolve) => { resolveRoom = resolve; }));
  render(wrap(<ExhibitDetailScreen />));
  await waitFor(() => expect(detail).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('header', { name: 'Bình gốm' })).toBeNull();
  await act(async () => { resolveRoom({ ...room, exhibits: [] }); });
  expect(await screen.findByRole('alert', { name: 'Không tìm thấy hiện vật' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Bình gốm' })).toBeNull();
});

it('does not expose cached membership after an ID-only location 404', async () => {
  mockParams = { exhibitId };
  const { wrap } = setup();
  mockLocation.mockRejectedValue(new ApiException('Private location error', 404));
  render(wrap(<ExhibitDetailScreen />));
  expect(await screen.findByRole('alert', { name: 'Không tìm thấy hiện vật' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Bình gốm' })).toBeNull();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('keeps a valid ID-only offline detail after restoration with no network requests', () => {
  onlineManager.setOnline(false);
  mockParams = { exhibitId };
  try {
    const { wrap } = setup();
    render(wrap(<ExhibitDetailScreen />));
    expect(screen.getByRole('header', { name: 'Bình gốm' })).toBeOnTheScreen();
    expect(mockLocation).not.toHaveBeenCalled();
    expect(publicRoomApi.detail).not.toHaveBeenCalled();
  } finally {
    cleanup();
    onlineManager.setOnline(true);
  }
});

it('records the opened exhibit in recent views and saves it from the hero', async () => {
  await AsyncStorage.clear();
  const { wrap } = setup();
  render(wrap(<SavedProvider><ExhibitDetailScreen /></SavedProvider>));
  await act(async () => undefined);
  await expect(loadSavedState()).resolves.toMatchObject({
    recent: [{ exhibitId, roomSlug: 'gom', name: 'Bình gốm' }], saved: [],
  });

  const save = screen.getByRole('button', { name: 'Lưu Bình gốm' });
  await act(async () => fireEvent.press(save));
  expect(screen.getByRole('button', { name: 'Bỏ lưu Bình gốm' }).props.accessibilityState).toMatchObject({ selected: true });
  await expect(loadSavedState()).resolves.toMatchObject({ saved: [{ exhibitId, roomSlug: 'gom' }] });
  await AsyncStorage.clear();
});
