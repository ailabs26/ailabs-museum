import { IsRestoringProvider, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import { I18nProvider, useI18n } from '@/core/i18n/I18nProvider';
import { fetchUiStrings, translationsQueryKey } from '@/core/i18n/translations-api';
import { LOCALES } from '@/core/i18n/locales';
import { ThemeProvider } from '@/theme/ThemeProvider';
import RoomsScreen from '../../../app/(tabs)/tour';
import RoomCatalogueScreen from '../../../app/catalogue/[slug]';
import ExhibitDetailScreen from '../../../app/exhibit/[exhibitId]';
import { publicRoomApi } from '../scene3d/publicRoomApi';
import { roomKeys } from './room-queries';
import type { PublicRoomExhibitPayload } from '../scene3d/museumTypes';

const mockPush = jest.fn();
const mockExhibitId = '20000000-0000-4000-8000-000000000002';
const mockOfflineMount = jest.fn();
jest.mock('@/features/navigation/useVisitorLinkParams', () => ({
  useVisitorLinkParams: () => jest.requireMock('expo-router').useLocalSearchParams(),
}));
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  return {
    Link: ({ children, href }: { children: React.ReactElement; href: unknown }) =>
      cloneElement(children, { onPress: () => mockPush(href) }),
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: jest.requireActual('react').useEffect,
    useLocalSearchParams: () => ({ slug: 'room', exhibitId: mockExhibitId }),
  };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native/Libraries/AppState/AppState', () => ({
  currentState: 'active', addEventListener: () => ({ remove: jest.fn() }),
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/features/offline/OfflineRoomButton', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    OfflineRoomButton: ({ name }: { name: string }) => {
      jest.requireActual('react').useEffect(() => { mockOfflineMount(); }, []);
      return <Text>{`Offline: ${name}`}</Text>;
    },
  };
});
jest.mock('../scene3d/publicRoomApi', () => ({ publicRoomApi: { list: jest.fn(), detail: jest.fn() } }));
jest.mock('@/core/i18n/translations-api', () => ({
  ...jest.requireActual('@/core/i18n/translations-api'),
  fetchUiStrings: jest.fn(),
}));

const strings = {
  vi: ['Danh sách phòng', 'Mở ảnh toàn màn hình để phóng to', 'Báo cáo nội dung sai'],
  en: ['Room list', 'Open full-screen image', 'Report incorrect content'],
  fr: ['Liste des salles', 'Ouvrir l’image en plein écran', 'Signaler une erreur'],
  zh: ['展厅列表', '打开全屏图片', '举报错误内容'],
  ko: ['전시실 목록', '이미지를 전체 화면으로 열기', '잘못된 내용 신고'],
  ja: ['展示室一覧', '画像を全画面で開く', '誤った内容を報告'],
} as const;

const exhibit: PublicRoomExhibitPayload = {
  id: mockExhibitId, roomId: 'r1', name: 'Bình gốm', description: 'Văn bản nguồn', displayOrder: 0,
  placeholderShape: 'box', placeholderColor: '#fff', transcript: 'Bản gốc',
  i18n: { fr: { name: 'Vase', description: 'Texte publié', transcript: 'Texte audio' } },
  image: { id: 'image', url: 'https://example.test/image.png', mimeType: 'image/png', altText: { vi: 'Bình', en: 'Vase photograph' } },
};

function PickLocale() {
  const { setLocale } = useI18n();
  return <>{LOCALES.map(({ code }) => <Text key={code} onPress={() => setLocale(code)}>{code}</Text>)}</>;
}

// Dựng cùng lúc Phòng + Bộ sưu tập + Chi tiết rồi đổi qua 6 ngôn ngữ: ~1,5s khi chạy riêng nhưng có thể
// vượt 5s mặc định khi cả bộ test chia CPU, nên nới riêng cho test tích hợp này.
it('updates the mounted rooms, catalogue and detail in all six locales using cached content', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, gcTime: Infinity } } });
  const room = {
    id: 'r1', slug: 'room', name: 'Gốm', description: 'Đồ gốm', exhibits: [exhibit],
    i18n: { fr: { name: 'Céramique', description: 'Objets en céramique' } },
  };
  client.setQueryData(roomKeys.list(), [
    room, { id: 'r2', slug: 'other-room', name: 'Tranh', description: null },
  ]);
  client.setQueryData(roomKeys.detail('room'), room);
  LOCALES.forEach(({ code: locale }) => {
    const [rooms, imageHint, report] = strings[locale as keyof typeof strings];
    client.setQueryData(translationsQueryKey(locale), {
      'ui.mobile.rooms.heading': rooms,
      'ui.mobile.catalogue.count': locale === 'fr' ? 'Objets : {count}' : '{count} hiện vật',
      'ui.mobile.exhibit.image-hint': imageHint,
      'ui.mobile.exhibit.report': report,
    });
  });
  render(<QueryClientProvider client={client}><I18nProvider initialLocale="vi"><ThemeProvider>
    <PickLocale />
    <View testID="rooms"><RoomsScreen /></View>
    <View testID="catalogue"><RoomCatalogueScreen /></View>
    <View testID="detail"><ExhibitDetailScreen /></View>
  </ThemeProvider></I18nProvider></QueryClientProvider>);
  await act(async () => {});
  const rooms = within(screen.getByTestId('rooms'));
  const catalogue = within(screen.getByTestId('catalogue'));
  const detail = within(screen.getByTestId('detail'));
  LOCALES.forEach(({ code: locale }) => {
    fireEvent.press(screen.getByText(locale));
    const [roomsTitle, imageHint, report] = strings[locale as keyof typeof strings];
    expect(rooms.getByRole('header', { name: roomsTitle })).toBeOnTheScreen();
    expect(rooms.getAllByRole('header').map((header) => header.props.children)).toEqual([
      roomsTitle, locale === 'fr' ? 'Céramique' : 'Gốm', 'Tranh',
    ]);
    expect(rooms.getByText(locale === 'fr' ? 'Objets en céramique' : 'Đồ gốm')).toBeOnTheScreen();
    expect(catalogue.getByRole('header', { name: locale === 'fr' ? 'Céramique' : 'Gốm' })).toBeOnTheScreen();
    expect(catalogue.getByText(locale === 'fr' ? 'Objets : 1' : '1 hiện vật')).toBeOnTheScreen();
    expect(catalogue.getByRole('button', { name: locale === 'fr' ? 'Vase' : 'Bình gốm' })).toBeOnTheScreen();
    expect(detail.getByRole('header', { name: locale === 'fr' ? 'Vase' : 'Bình gốm' })).toBeOnTheScreen();
    expect(detail.getByA11yHint(imageHint)).toBeOnTheScreen();
    expect(detail.getByRole('button', { name: report })).toBeOnTheScreen();
    expect(detail.getByText(locale === 'fr' ? 'Texte audio' : 'Bản gốc')).toBeOnTheScreen();
    expect(detail.getByRole('imagebutton', { name: locale === 'en' ? 'Vase photograph' : 'Bình' })).toBeOnTheScreen();
  });
  fireEvent.press(rooms.getByRole('link', { name: 'Khám phá bộ sưu tập · Gốm' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: 'room' } });
  fireEvent.press(rooms.getByRole('link', { name: 'Tham quan 3D · Tranh' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: 'other-room' } });
  expect(mockOfflineMount).toHaveBeenCalledTimes(2);
  fireEvent.press(catalogue.getByRole('link', { name: 'Tham quan 3D' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/room/[slug]', params: { slug: 'room' } });
  fireEvent.press(catalogue.getByRole('button', { name: 'Bình gốm' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: mockExhibitId, slug: 'room' } });
  fireEvent.press(detail.getByRole('imagebutton', { name: 'Bình' }));
  await act(async () => {});
  expect(screen.getByTestId('image-viewer')).toBeOnTheScreen();
  fireEvent.press(screen.getByText('fr', { includeHiddenElements: true }));
  expect(screen.getByTestId('image-viewer')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Đóng ảnh phóng to' }));
  fireEvent.press(detail.getByRole('button', { name: 'Signaler une erreur' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/report/[exhibitId]', params: { exhibitId: mockExhibitId } });
  expect(publicRoomApi.list).not.toHaveBeenCalled();
  expect(publicRoomApi.detail).not.toHaveBeenCalled();
  expect(fetchUiStrings).not.toHaveBeenCalled();
}, 15_000);

it('uses localized catalogue feedback and retries without exposing server details', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  client.setQueryData(translationsQueryKey('en'), {
    'ui.mobile.offline.not-cached': 'Offline and not downloaded',
    'ui.exhibit.loading': 'Loading the exhibit…',
    'ui.mobile.exhibit.load-error': 'Could not load exhibits',
    'ui.common.load-failed-detail': 'Check your connection',
    'ui.common.retry': 'Try again',
    'ui.rooms.no-exhibits': 'No published exhibits',
  });
  const request = jest.mocked(publicRoomApi.detail);
  let reject!: (reason: Error) => void;
  request.mockReset().mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }))
    .mockResolvedValueOnce({ id: 'r1', slug: 'room', name: 'Gốm', description: null, exhibits: [] });
  onlineManager.setOnline(false);
  try {
    render(<QueryClientProvider client={client}><I18nProvider initialLocale="en"><ThemeProvider>
      <RoomCatalogueScreen />
    </ThemeProvider></I18nProvider></QueryClientProvider>);
    expect(screen.getByText('Offline and not downloaded')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await act(async () => { onlineManager.setOnline(true); });
    expect(await screen.findByRole('progressbar', { name: 'Loading the exhibit…' })).toBeOnTheScreen();
    reject(new Error('Private server error'));
    expect(await screen.findByText('Check your connection')).toBeOnTheScreen();
    expect(screen.queryByText('Private server error')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No published exhibits')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Gốm' })).toBeOnTheScreen();
    // Phòng chưa có hiện vật thì không mời vào tham quan 3D.
    expect(screen.queryByRole('link', { name: 'Tham quan 3D' })).toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    onlineManager.setOnline(true);
  }
});

it('keeps the room header and cached exhibits visible when refreshing fails', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const key = roomKeys.detail('room');
  client.setQueryData(key, { id: 'r1', slug: 'room', name: 'Gốm', description: null, exhibits: [exhibit] });
  jest.mocked(publicRoomApi.detail).mockReset().mockRejectedValue(new Error('Private server error'));
  render(<QueryClientProvider client={client}><ThemeProvider><RoomCatalogueScreen /></ThemeProvider></QueryClientProvider>);
  await act(async () => { await client.invalidateQueries({ queryKey: key }); });
  expect(client.getQueryState(key)?.status).toBe('error');
  expect(screen.getByRole('header', { name: 'Gốm' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Bình gốm' })).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('shows loading instead of empty content until the persisted room cache is restored', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  render(
    <QueryClientProvider client={client}>
      <IsRestoringProvider value={true}>
        <ThemeProvider>
          <RoomsScreen />
          <RoomCatalogueScreen />
        </ThemeProvider>
      </IsRestoringProvider>
    </QueryClientProvider>,
  );
  expect(screen.getByRole('progressbar', { name: 'Đang tải danh sách phòng…' })).toBeOnTheScreen();
  expect(screen.getByRole('progressbar', { name: 'Đang tải hiện vật…' })).toBeOnTheScreen();
  expect(screen.queryByText('Chưa có phòng trưng bày công khai.')).toBeNull();
  expect(screen.queryByText('Phòng này chưa có hiện vật được xuất bản.')).toBeNull();
});
