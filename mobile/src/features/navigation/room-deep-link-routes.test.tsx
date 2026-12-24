import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { IsRestoringProvider, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import RoomsScreen from '../../../app/(tabs)/tour';
import RoomCatalogueScreen from '../../../app/catalogue/[slug]';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SavedProvider } from '@/features/saved/SavedProvider';
import { loadSavedState } from '@/features/saved/savedStore';
import RoomDetailScreen from '../../../app/room/[slug]';
import { ApiException } from '@/core/api/api-error';
import { clearArReturnState, peekArReturnState, saveArReturnState } from '@/features/ar/arReturnState';
import { roomKeys } from '@/features/catalogue/room-queries';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';
import type { PublicRoomPayload } from '@/features/scene3d/museumTypes';
import { ThemeProvider } from '@/theme/ThemeProvider';

type RouteParams = Record<string, string | string[] | undefined>;
let mockParams: RouteParams;
let mockSceneEnabled: boolean;
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
const mockRedirect = jest.fn();
const mockGalleryMount = jest.fn();

jest.mock('@/components/layout/NightStatusBar', () => ({ NightStatusBar: () => null }));
jest.mock('@/features/navigation/useVisitorLinkParams', () => ({
  useVisitorLinkParams: () => jest.requireMock('expo-router').useLocalSearchParams(),
}));
jest.mock('expo-router', () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: unknown }) => {
    const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
    return <Slot onPress={() => mockPush(href)}>{children}</Slot>;
  },
  Redirect: ({ href }: { href: unknown }) => {
    mockRedirect(href);
    return null;
  },
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, back: mockBack, replace: mockReplace, canGoBack: () => mockCanGoBack }),
  useFocusEffect(effect: () => void | (() => void)) {
    const { useEffect } = jest.requireActual('react') as typeof import('react');
    useEffect(effect, [effect]);
  },
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('@/config/env', () => ({ ...jest.requireActual('@/config/env'), isFeatureEnabled: () => mockSceneEnabled }));
jest.mock('@/core/observability/analytics', () => ({
  analytics: { track: jest.fn() },
  useTrackRoomView: jest.fn(),
}));
jest.mock('@/features/scene3d/publicRoomApi', () => ({ publicRoomApi: { detail: jest.fn(), list: jest.fn() } }));
jest.mock('@/features/offline/OfflineRoomButton', () => ({ OfflineRoomButton: () => null }));
jest.mock('@/features/scene3d/GalleryRoomView', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  const { useEffect, useState } = jest.requireActual('react') as typeof import('react');

  function GalleryRoomView({ initialExhibitId, initialHotspotId, initialMode, displays, onBack, onOpenDetail }: {
    initialExhibitId?: string | null;
    initialHotspotId?: string;
    initialMode?: '2d' | '3d';
    displays?: { id: string }[];
    onBack?: () => void;
    onOpenDetail?: (exhibit: { id: string }) => void;
  }) {
    const [selection] = useState(initialExhibitId);
    const [hotspot] = useState(initialHotspotId);
    const [mode] = useState(initialMode);
    const [camera, setCamera] = useState('original');
    useEffect(() => { mockGalleryMount(); }, []);
    return (
      <>
        <Text testID="selected-exhibit">{selection ?? (selection === null ? 'none' : 'default')}</Text>
        <Text testID="selected-hotspot">{hotspot ?? 'none'}</Text>
        <Text testID="gallery-mode">{mode ?? '3d'}</Text>
        <Pressable accessibilityRole="button" onPress={() => setCamera('moved')}>
          <Text>{camera}</Text>
        </Pressable>
        {onBack ? (
          <Pressable testID="mock-room-back" accessibilityRole="button" onPress={onBack}>
            <Text>Back</Text>
          </Pressable>
        ) : null}
        {onOpenDetail && displays?.[0] ? (
          <Pressable testID="mock-room-detail" accessibilityRole="button" onPress={() => onOpenDetail(displays[0]!)}>
            <Text>Detail</Text>
          </Pressable>
        ) : null}
      </>
    );
  }
  return { GalleryRoomView };
});

const exhibitA = '10000000-0000-4000-8000-000000000001';
const exhibitB = '10000000-0000-4000-8000-000000000002';
const foreignId = '10000000-0000-4000-8000-000000000003';
const hotspotA = '20000000-0000-4000-8000-000000000001';
const hotspotB = '20000000-0000-4000-8000-000000000002';
const roomId = '30000000-0000-4000-8000-000000000001';

const room: PublicRoomPayload = {
  id: roomId, slug: 'ceramics', name: 'Ceramics', description: null,
  exhibits: [exhibitA, exhibitB].map((id, index) => ({
    id, roomId, name: index === 0 ? 'Vase' : 'Bowl', description: '', displayOrder: index,
    placeholderShape: 'box', placeholderColor: '#000',
    hotspots: [{
      id: index === 0 ? hotspotA : hotspotB, label: '', body: '',
      positionX: 0, positionY: 0, positionZ: 0, displayOrder: 0,
    }],
  })),
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(publicRoomApi.detail).mockReset();
  mockParams = { slug: room.slug };
  mockSceneEnabled = true;
  mockCanGoBack = true;
  clearArReturnState();
  onlineManager.setOnline(true);
});

afterEach(() => {
  clearArReturnState();
  onlineManager.setOnline(true);
});

function renderRoute(Route: ComponentType, { cached, restoring = false, withSaved = false }: {
  cached?: PublicRoomPayload;
  restoring?: boolean;
  withSaved?: boolean;
} = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false, gcTime: Infinity } },
  });
  if (cached) {
    client.setQueryData(roomKeys.detail(room.slug), cached);
    client.setQueryData(roomKeys.list(), [cached]);
  }
  const route = () => (
    <QueryClientProvider client={client}>
      <IsRestoringProvider value={restoring}>
        <ThemeProvider>{withSaved ? <SavedProvider><Route /></SavedProvider> : <Route />}</ThemeProvider>
      </IsRestoringProvider>
    </QueryClientProvider>
  );
  const result = render(route());
  return { client, rerender: () => result.rerender(route()), unmount: result.unmount };
}

it.each([
  ['catalogue', RoomCatalogueScreen],
  ['room', RoomDetailScreen],
] as const)('rejects invalid %s slugs before any room request', (_label, Route) => {
  mockParams = { slug: ['ceramics'] };
  const route = renderRoute(Route);
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
  expect(mockGalleryMount).not.toHaveBeenCalled();
  expect(mockRedirect).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  route.unmount();
});

it.each([
  ['catalogue', RoomCatalogueScreen],
  ['room', RoomDetailScreen],
] as const)('never renders another room in the %s route', (_label, Route) => {
  const route = renderRoute(Route, { cached: { ...room, slug: 'paintings' } });
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  expect(screen.queryByText('Ceramics')).toBeNull();
  expect(mockGalleryMount).not.toHaveBeenCalled();
  route.unmount();
});

it('waits for room cache restore instead of displaying an offline error', () => {
  onlineManager.setOnline(false);
  const route = renderRoute(RoomDetailScreen, { restoring: true });
  expect(screen.getByRole('progressbar', { name: 'Đang tải phòng trưng bày…' })).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
  route.unmount();
});

it('hides cached room content after a confirmed public 404', async () => {
  const route = renderRoute(RoomCatalogueScreen, { cached: room });
  expect(screen.getByRole('header', { name: 'Ceramics' })).toBeOnTheScreen();
  jest.mocked(publicRoomApi.detail).mockRejectedValueOnce(new ApiException('private message', 404));
  await act(async () => { await route.client.invalidateQueries({ queryKey: roomKeys.detail(room.slug) }); });
  expect(await screen.findByText('Không tìm thấy phòng trưng bày')).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Ceramics' })).toBeNull();
  expect(screen.queryByText('private message')).toBeNull();
  route.unmount();
});

it('selects a new exhibit and hotspot on a warm link and retains camera on a room refresh', () => {
  mockParams = { slug: room.slug, exhibitId: exhibitA, hotspotId: hotspotA };
  const route = renderRoute(RoomDetailScreen, { cached: room });
  expect(screen.getByTestId('selected-exhibit')).toHaveTextContent(exhibitA);
  expect(screen.getByTestId('selected-hotspot')).toHaveTextContent(hotspotA);

  mockParams = { slug: room.slug, exhibitId: exhibitB, hotspotId: hotspotB };
  route.rerender();
  expect(screen.getByTestId('selected-exhibit')).toHaveTextContent(exhibitB);
  expect(screen.getByTestId('selected-hotspot')).toHaveTextContent(hotspotB);
  expect(mockGalleryMount).toHaveBeenCalledTimes(2);

  fireEvent.press(screen.getByRole('button', { name: 'original' }));
  act(() => route.client.setQueryData(roomKeys.detail(room.slug), { ...room, name: 'Ceramics Collection' }));
  route.rerender();
  expect(screen.getByRole('button', { name: 'moved' })).toBeOnTheScreen();
  expect(mockGalleryMount).toHaveBeenCalledTimes(2);
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
  route.unmount();
});

it('does not select a cross-room target and keeps the exhibit for an unrelated hotspot', () => {
  mockParams = { slug: room.slug, exhibitId: foreignId };
  const route = renderRoute(RoomDetailScreen, { cached: room });
  expect(screen.getByTestId('selected-exhibit')).toHaveTextContent('none');
  expect(screen.getByRole('alert')).toBeOnTheScreen();

  mockParams = { slug: room.slug, exhibitId: exhibitA, hotspotId: hotspotB };
  route.rerender();
  expect(screen.getByTestId('selected-exhibit')).toHaveTextContent(exhibitA);
  expect(screen.getByTestId('selected-hotspot')).toHaveTextContent('none');
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  route.unmount();
});

it('selects the linked exhibit when a refresh confirms membership missing from the old cache', () => {
  mockParams = { slug: room.slug, exhibitId: exhibitB, hotspotId: hotspotB };
  const route = renderRoute(RoomDetailScreen, { cached: { ...room, exhibits: room.exhibits.slice(0, 1) } });
  expect(screen.getByTestId('selected-exhibit')).toHaveTextContent('none');

  act(() => route.client.setQueryData(roomKeys.detail(room.slug), room));
  route.rerender();
  expect(screen.getByTestId('selected-exhibit')).toHaveTextContent(exhibitB);
  expect(screen.getByTestId('selected-hotspot')).toHaveTextContent(hotspotB);
  route.unmount();
});

it('restores a matching AR snapshot until a new explicit target takes priority', () => {
  saveArReturnState({ roomSlug: room.slug, exhibitId: exhibitA, hotspotId: hotspotA, viewMode: '2d' });
  mockParams = { slug: room.slug, exhibitId: exhibitA, hotspotId: hotspotA };
  const route = renderRoute(RoomDetailScreen, { cached: room });
  expect(screen.getByTestId('selected-exhibit')).toHaveTextContent(exhibitA);
  expect(screen.getByTestId('selected-hotspot')).toHaveTextContent(hotspotA);
  expect(screen.getByTestId('gallery-mode')).toHaveTextContent('2d');
  expect(peekArReturnState()).toBeNull();
  route.rerender();
  expect(mockGalleryMount).toHaveBeenCalledTimes(1);

  mockParams = { slug: room.slug, exhibitId: exhibitB };
  route.rerender();
  expect(screen.getByTestId('selected-exhibit')).toHaveTextContent(exhibitB);
  expect(screen.getByTestId('selected-hotspot')).toHaveTextContent('none');
  expect(screen.getByTestId('gallery-mode')).toHaveTextContent('3d');
  route.unmount();
});

it('routes 3D-off links to catalogue or to a verified exhibit without mounting the gallery', () => {
  mockSceneEnabled = false;
  const route = renderRoute(RoomDetailScreen, { cached: room });
  expect(mockRedirect).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: room.slug } });

  mockParams = { slug: room.slug, exhibitId: exhibitA };
  route.rerender();
  expect(mockRedirect).toHaveBeenLastCalledWith({
    pathname: '/exhibit/[exhibitId]', params: { slug: room.slug, exhibitId: exhibitA },
  });

  mockParams = { slug: room.slug, exhibitId: foreignId };
  route.rerender();
  expect(mockRedirect).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: room.slug } });
  expect(mockGalleryMount).not.toHaveBeenCalled();
  route.unmount();
});

it('keeps room retry unavailable until Retry-After expires', async () => {
  const api = jest.mocked(publicRoomApi.detail);
  api.mockRejectedValueOnce(new ApiException('rate limit', 429, [], 60000));
  const route = renderRoute(RoomCatalogueScreen);
  try {
    await screen.findByRole('alert');
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
    expect(api).toHaveBeenCalledTimes(1);
    const query = route.client.getQueryCache().find({ queryKey: roomKeys.detail(room.slug), exact: true });
    act(() => query?.setState({ errorUpdatedAt: Date.now() - 60001 }));
    api.mockResolvedValueOnce(room);
    fireEvent.press(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('header', { name: 'Ceramics' })).toBeOnTheScreen();
    expect(api).toHaveBeenCalledTimes(2);
  } finally {
    route.unmount();
    route.client.clear();
  }
});

it.each([false, true])('offers 3D from the Rooms tab only when scene3d=%s', (enabled) => {
  mockSceneEnabled = enabled;
  renderRoute(RoomsScreen, { cached: room });

  const action3d = screen.queryByRole('link', { name: 'Tham quan 3D · Ceramics' });
  if (enabled) {
    expect(action3d).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('link', { name: 'Tham quan 3D · Ceramics' }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: room.slug } });
  } else {
    expect(action3d).toBeNull();
  }
  fireEvent.press(screen.getByRole('link', { name: 'Khám phá bộ sưu tập · Ceramics' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: room.slug } });
});

it.each([false, true])('offers 3D from the Catalogue only when scene3d=%s', (enabled) => {
  mockSceneEnabled = enabled;
  renderRoute(RoomCatalogueScreen, { cached: room });

  const action3d = screen.queryByRole('link', { name: 'Tham quan 3D' });
  if (enabled) {
    expect(action3d).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('link', { name: 'Tham quan 3D' }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: room.slug } });
  } else {
    expect(action3d).toBeNull();
  }
  fireEvent.press(screen.getByRole('button', { name: 'Vase' }));
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: '/exhibit/[exhibitId]', params: { exhibitId: exhibitA, slug: room.slug },
  });
});

it('shows room-shaped skeletons under a light header while the rooms list loads', () => {
  jest.mocked(publicRoomApi.list).mockReturnValue(new Promise(() => undefined));
  renderRoute(RoomsScreen);
  expect(screen.getByRole('header', { name: 'Danh sách phòng' }).props.testID).toBe('rooms-heading');
  expect(screen.getByTestId('catalogue-skeleton-room')).toBeOnTheScreen();
  expect(screen.queryByTestId('catalogue-hero-motif', { includeHiddenElements: true })).toBeNull();
});

it('refetches the rooms list on pull-to-refresh and stops the spinner', async () => {
  jest.mocked(publicRoomApi.list).mockResolvedValue([{ ...room, name: 'Ceramics (updated)' }]);
  renderRoute(RoomsScreen, { cached: room });
  expect(publicRoomApi.list).not.toHaveBeenCalled();
  const control = () => screen.getByTestId('rooms-scroll').props.refreshControl;
  await act(async () => { await control().props.onRefresh(); });
  expect(publicRoomApi.list).toHaveBeenCalledTimes(1);
  expect(control().props.refreshing).toBe(false);
  expect(screen.getByRole('header', { name: 'Ceramics (updated)' })).toBeOnTheScreen();
});

it('narrows the catalogue by capability and in-room search, and clears filters from the empty state', () => {
  renderRoute(RoomCatalogueScreen, { cached: room });
  expect(screen.getByRole('button', { name: 'Vase' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Bowl' })).toBeOnTheScreen();

  fireEvent.changeText(screen.getByLabelText('Tìm trong phòng này'), 'bowl');
  expect(screen.queryByRole('button', { name: 'Vase' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Bowl' })).toBeOnTheScreen();
  expect(screen.getByText('1 kết quả')).toBeOnTheScreen();

  fireEvent.press(screen.getByRole('button', { name: 'Có thuyết minh' }));
  expect(screen.getByText('Không có hiện vật phù hợp bộ lọc.')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
  expect(screen.getByRole('button', { name: 'Tất cả' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Vase' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Bowl' })).toBeOnTheScreen();

  fireEvent.press(screen.getByRole('button', { name: 'Điểm khám phá' }));
  expect(screen.getByRole('button', { name: 'Vase' })).toBeOnTheScreen();
});

it('shows exhibit skeletons while loading and refetches the room on pull-to-refresh', async () => {
  jest.mocked(publicRoomApi.detail).mockReturnValueOnce(new Promise(() => undefined));
  const loading = renderRoute(RoomCatalogueScreen);
  expect(screen.getByTestId('catalogue-skeleton-exhibit')).toBeOnTheScreen();
  loading.unmount();

  jest.mocked(publicRoomApi.detail).mockResolvedValue({ ...room, name: 'Ceramics (updated)' });
  renderRoute(RoomCatalogueScreen, { cached: room });
  const list = () => screen.UNSAFE_getByType(jest.requireActual('react-native').FlatList);
  await act(async () => { await list().props.refreshControl.props.onRefresh(); });
  expect(publicRoomApi.detail).toHaveBeenCalledWith(room.slug, expect.anything());
  expect(list().props.refreshControl.props.refreshing).toBe(false);
  expect(screen.getByRole('header', { name: 'Ceramics (updated)' })).toBeOnTheScreen();
});

it('saves a catalogue exhibit from its heart button', async () => {
  await AsyncStorage.clear();
  renderRoute(RoomCatalogueScreen, { cached: room, withSaved: true });
  await act(async () => undefined);
  const heart = screen.getByRole('button', { name: 'Lưu Vase' });
  await act(async () => fireEvent.press(heart));
  expect(screen.getByRole('button', { name: 'Bỏ lưu Vase' })).toBeSelected();
  await expect(loadSavedState()).resolves.toMatchObject({ saved: [{ name: 'Vase', roomSlug: room.slug }] });
  await AsyncStorage.clear();
});

it('wires floating HUD back and exhibit detail actions from the full-bleed room route', () => {
  renderRoute(RoomDetailScreen, { cached: room });
  fireEvent.press(screen.getByTestId('mock-room-detail'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/exhibit/[exhibitId]',
    params: { exhibitId: exhibitA, slug: room.slug },
  });

  fireEvent.press(screen.getByTestId('mock-room-back'));
  expect(mockBack).toHaveBeenCalledTimes(1);

  mockCanGoBack = false;
  fireEvent.press(screen.getByTestId('mock-room-back'));
  expect(mockReplace).toHaveBeenCalledWith('/tour');
});
