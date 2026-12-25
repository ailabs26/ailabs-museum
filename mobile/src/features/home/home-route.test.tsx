import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import HomeScreen from '../../../app/(tabs)/index';
import { I18nProvider, useI18n } from '@/core/i18n/I18nProvider';
import { LOCALES } from '@/core/i18n/locales';
import { fetchUiStrings, translationsQueryKey } from '@/core/i18n/translations-api';
import { roomKeys } from '@/features/catalogue/room-queries';
import { publicRoomApi } from '@/features/scene3d/publicRoomApi';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SavedProvider } from '@/features/saved/SavedProvider';
import { SAVED_STORAGE_KEY, loadSavedState } from '@/features/saved/savedStore';
import { detail, exhibit, firstRoom, image, rooms, track } from './homeFixtures';

const mockNavigate = jest.fn();
let mockScene = true;
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return {
    Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
      <Slot onPress={() => mockNavigate(href)}>{children}</Slot>,
    useRouter: () => ({ push: mockNavigate }),
  };
});
jest.mock('@/components/layout/NightStatusBar', () => ({ NightStatusBar: () => null }));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('@/config/env', () => ({
  ...jest.requireActual('@/config/env'), isFeatureEnabled: () => mockScene,
}));
jest.mock('@/features/scene3d/publicRoomApi', () => ({ publicRoomApi: { list: jest.fn(), detail: jest.fn() } }));
jest.mock('@/features/ai/aiApi', () => ({ aiApi: { status: async () => ({ enabled: false }) } }));
jest.mock('@/features/posts/postsApi', () => ({ postsApi: { list: async () => ({ items: [], meta: { page: 1, limit: 3, total: 0, totalPages: 0 } }) } }));
jest.mock('@/core/i18n/translations-api', () => ({
  ...jest.requireActual('@/core/i18n/translations-api'), fetchUiStrings: jest.fn(),
}));

beforeEach(() => {
  onlineManager.setOnline(true);
  mockScene = true;
  mockNavigate.mockClear();
  jest.mocked(publicRoomApi.list).mockReset().mockResolvedValue(rooms);
  jest.mocked(publicRoomApi.detail).mockReset().mockResolvedValue(detail);
  jest.mocked(fetchUiStrings).mockReset().mockResolvedValue({});
});
afterEach(() => onlineManager.setOnline(true));

function renderHome(cached = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, retry: false } },
  });
  if (cached) {
    client.setQueryData(roomKeys.list(), rooms);
    client.setQueryData(roomKeys.detail(firstRoom.slug), detail);
  }
  render(<QueryClientProvider client={client}><I18nProvider initialLocale="vi"><HomeScreen /></I18nProvider></QueryClientProvider>);
  return client;
}

it('keeps a working rooms link during loading and shows a published poster when ready', async () => {
  renderHome();
  expect(screen.queryByText(/Khung ứng dụng mobile|Môi trường/)).toBeNull();
  const browse = screen.getByRole('link', { name: 'Khám phá bộ sưu tập' });
  fireEvent.press(browse);
  expect(mockNavigate).toHaveBeenLastCalledWith('/collection');
  await waitFor(() => expect(screen.getByRole('link', { name: /Xem chi tiết.*Hiện vật c/ })).toBeOnTheScreen());
  expect(publicRoomApi.list).toHaveBeenCalledTimes(1);
  expect(publicRoomApi.detail).toHaveBeenCalledTimes(1);
});

it('hides the 3D actions with the flag off and retains the rooms link offline', () => {
  mockScene = false;
  onlineManager.setOnline(false);
  renderHome();
  expect(screen.queryByRole('link', { name: /Tham quan 3D/ })).toBeNull();
  expect(screen.getByText(/Bạn đang offline/)).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Khám phá bộ sưu tập' })).toBeOnTheScreen();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('previews two cached rooms without fetching detail for each card', () => {
  mockScene = false;
  renderHome(true);
  expect(screen.getAllByTestId(/^room-card-/)).toHaveLength(2);
  expect(screen.queryByRole('link', { name: /Tham quan 3D/ })).toBeNull();
  expect(publicRoomApi.list).not.toHaveBeenCalled();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('opens the published exhibit with narration from the experience section', () => {
  renderHome(true);
  fireEvent.press(screen.getByRole('link', { name: 'Xem hiện vật có thuyết minh' }));
  expect(mockNavigate).toHaveBeenLastCalledWith({
    pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'b', slug: firstRoom.slug },
  });
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
});

it('retries the failed room detail on its own and opens an item without an image', async () => {
  jest.mocked(publicRoomApi.detail).mockRejectedValueOnce(new Error('private API error'));
  renderHome();
  expect(await screen.findByRole('alert', { name: 'Không tải được hiện vật nổi bật' })).toBeOnTheScreen();
  expect(screen.queryByText('private API error')).toBeNull();
  expect(screen.getAllByTestId(/^room-card-/)).toHaveLength(2);
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  const item = await screen.findByRole('button', { name: 'Hiện vật a' });
  fireEvent.press(item);
  expect(mockNavigate).toHaveBeenLastCalledWith({
    pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'a', slug: firstRoom.slug },
  });
  expect(publicRoomApi.list).toHaveBeenCalledTimes(1);
  expect(publicRoomApi.detail).toHaveBeenCalledTimes(2);
});

const languageCopy = {
  vi: ['Chạm vào di sản.', 'Khám phá bộ sưu tập', 'Phòng gốm', 'Hiện vật c'],
  en: ['Touch heritage.', 'Explore the collection', 'Ceramics room', 'Vase'],
  fr: ['Touchez le patrimoine.', 'Explorer la collection', 'Salle des céramiques', 'Vase en céramique'],
  zh: ['触摸文化遗产。', '探索馆藏', '陶瓷展厅', '陶瓷花瓶'],
  ko: ['문화유산을 만나보세요.', '소장품 둘러보기', '도자기 전시실', '도자기 꽃병'],
  ja: ['文化遺産に触れる。', 'コレクションを見る', '陶磁器展示室', '陶磁器の花瓶'],
} as const;

it('uses the mobile CMS copy when web overrides describe the browser experience', async () => {
  jest.mocked(fetchUiStrings).mockResolvedValue({
    'ui.home.badge': 'WebXR dành cho trình duyệt',
    'ui.home.intro': 'Mở WebXR ngay trên trình duyệt.',
    'ui.mobile.home.badge': 'Di sản trên Mobile',
    'ui.mobile.home.intro': 'Chọn cách tham quan bạn thích.',
  });
  renderHome(true);
  expect(await screen.findByText('AURA MUSEUM · DI SẢN TRÊN MOBILE')).toBeOnTheScreen();
  expect(screen.getByText('Chọn cách tham quan bạn thích.')).toBeOnTheScreen();
  expect(screen.queryByText(/WebXR|trình duyệt/)).toBeNull();
});

function LocalePicker() {
  const { setLocale } = useI18n();
  return <>{LOCALES.map(({ code }) => <Text key={code} onPress={() => setLocale(code)}>{code}</Text>)}</>;
}

it('updates all six locales from the cache without refetching rooms or resetting the failed poster', () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, retry: false } } });
  const exhibitCopy = Object.fromEntries(LOCALES.map(({ code }) => [code, {
    name: languageCopy[code][3], description: null,
  }]));
  const roomCopy = Object.fromEntries(LOCALES.map(({ code }) => [code, {
    name: languageCopy[code][2], description: null,
  }]));
  client.setQueryData(roomKeys.list(), [{ ...firstRoom, i18n: roomCopy }, ...rooms.slice(1)]);
  client.setQueryData(roomKeys.detail(firstRoom.slug), {
    ...detail, exhibits: detail.exhibits.map((item) => item.id === 'c' ? { ...item, i18n: exhibitCopy } : item),
  });
  for (const { code } of LOCALES) {
    const [heading, browse] = languageCopy[code];
    client.setQueryData(translationsQueryKey(code), {
      'ui.home.title.first': heading,
      'ui.home.title.second': '   ',
      'ui.mobile.home.explore': browse,
    });
  }
  onlineManager.setOnline(false);
  render(<QueryClientProvider client={client}><I18nProvider initialLocale="vi">
    <LocalePicker /><HomeScreen />
  </I18nProvider></QueryClientProvider>);
  fireEvent(screen.getByTestId('home-hero-image'), 'error', { nativeEvent: { error: '404' } });

  for (const { code } of LOCALES) {
    const [heading, browse, roomName, exhibitName] = languageCopy[code];
    fireEvent.press(screen.getByText(code, { exact: true }));
    expect(screen.getByRole('header', { name: `${heading} Khám phá theo cách của bạn.` })).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: browse })).toBeOnTheScreen();
    const roomCard = within(screen.getByTestId(`room-card-${firstRoom.id}`));
    expect(roomCard.getByRole('header', { name: roomName })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: exhibitName })).toBeOnTheScreen();
    expect(screen.queryByTestId('home-hero-image')).toBeNull();
    fireEvent.press(screen.getByRole('link', { name: `Xem chi tiết · ${exhibitName}` }));
    expect(mockNavigate).toHaveBeenLastCalledWith({
      pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'c', slug: firstRoom.slug },
    });
  }
  expect(publicRoomApi.list).not.toHaveBeenCalled();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
  expect(fetchUiStrings).not.toHaveBeenCalled();
});

it('keeps the request and render budgets with nine rooms of 150 exhibits each', async () => {
  const largeRooms = rooms.map((room) => ({
    ...room,
    exhibits: Array.from({ length: 150 }, (_, index) => exhibit(`item-${index}`, index, {
      roomId: room.id,
      image: index === 0 ? image : undefined,
      audio: index === 1 ? { vi: track, en: null } : undefined,
    })),
  }));
  jest.mocked(publicRoomApi.detail).mockImplementation(async (slug) => {
    const room = largeRooms.find((entry) => entry.slug === slug);
    if (!room) throw new Error('Unknown room fixture');
    return room;
  });
  renderHome();
  expect(await screen.findByRole('button', { name: 'Hiện vật item-2' })).toBeOnTheScreen();
  expect(screen.getAllByTestId(/^room-card-/)).toHaveLength(2);
  expect(screen.getAllByRole('button', { name: /^Hiện vật item-/ })).toHaveLength(3);
  expect(screen.getAllByTestId('home-hero-frame')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Hiện vật item-3' })).toBeNull();
  expect(publicRoomApi.list).toHaveBeenCalledTimes(1);
  expect(publicRoomApi.detail).toHaveBeenCalledTimes(1);
  expect(publicRoomApi.detail).toHaveBeenLastCalledWith(firstRoom.slug, expect.anything());
});

it('pulls to refresh both the room list and the featured room', async () => {
  renderHome(true);
  const scroll = screen.getByTestId('home-scroll');
  expect(scroll.props.refreshControl.props.refreshing).toBe(false);
  await act(async () => scroll.props.refreshControl.props.onRefresh());
  await waitFor(() => expect(publicRoomApi.list).toHaveBeenCalledTimes(1));
  expect(publicRoomApi.detail).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('home-scroll').props.refreshControl.props.refreshing).toBe(false);
  expect(screen.getByRole('header', { name: 'AURA MUSEUM' })).toBeOnTheScreen();
});

it('shows scan and saved shortcuts, continues recent visits and saves a featured exhibit', async () => {
  await AsyncStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify({
    saved: [], recent: [{ exhibitId: 'z', roomSlug: firstRoom.slug, name: 'Hiện vật đã xem', viewedAt: 1 }],
  }));
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, retry: false } } });
  client.setQueryData(roomKeys.list(), rooms);
  client.setQueryData(roomKeys.detail(firstRoom.slug), detail);
  render(<QueryClientProvider client={client}><I18nProvider initialLocale="vi"><SavedProvider>
    <HomeScreen />
  </SavedProvider></I18nProvider></QueryClientProvider>);
  await act(async () => undefined);

  fireEvent.press(screen.getByTestId('home-scan'));
  expect(mockNavigate).toHaveBeenLastCalledWith('/scan');
  expect(screen.getByTestId('continue-z')).toBeOnTheScreen();

  const heart = screen.getAllByTestId(/^save-exhibit-/)[0]!;
  const id = heart.props.testID.replace('save-exhibit-', '');
  await act(async () => fireEvent.press(heart));
  expect(screen.getByRole('link', { name: 'Hiện vật đã lưu: 1' })).toBeOnTheScreen();
  await expect(loadSavedState()).resolves.toMatchObject({ saved: [{ exhibitId: id, roomSlug: firstRoom.slug }] });
  await AsyncStorage.clear();
});

it('leaves room for the keyboard so the newsletter field stays visible on iPhone', async () => {
  renderHome(true);
  expect(await screen.findByTestId('home-scroll')).toHaveProp('automaticallyAdjustKeyboardInsets', true);
});
