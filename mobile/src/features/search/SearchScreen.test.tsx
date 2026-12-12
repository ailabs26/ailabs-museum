
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { RECENT_SEARCH_STORAGE_KEY, loadRecentSearches } from './recentSearchStore';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SearchScreen } from './SearchScreen';
import { searchExhibits } from './search-api';

jest.mock('@/components/ui/VisitorIcon', () => ({ VisitorIcon: () => null }));

const mockPush = jest.fn();
const mockRoom = { id: 'room-a', slug: 'gom', name: 'Gốm', description: null };
const mockLink = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return {
    Link: ({ href, children }: { href: unknown; children: React.ReactNode }) =>
      <Slot onPress={() => mockLink(href)}>{children}</Slot>,
    useRouter: () => ({ push: mockPush }),
  };
});
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@/features/catalogue/room-queries', () => ({
  roomKeys: jest.requireActual('@/features/catalogue/room-queries').roomKeys,
  useRoomsQuery: () => ({ data: [mockRoom], isSuccess: true, isFetching: false }),
}));
jest.mock('./search-api', () => ({ searchExhibits: jest.fn() }));
const search = jest.mocked(searchExhibits);

it('keeps blank searches idle, submits and counts server results, and opens the exhibit with its room slug', async () => {
  search.mockResolvedValue({ items: [{ id: 'e1', roomId: 'room-a', name: 'Bình', description: '', image: null }], total: 19, page: 1, pageSize: 12 });
  const client = new QueryClient();
  const { unmount } = render(<SafeAreaProvider initialMetrics={{
    frame: { x: 0, y: 0, width: 320, height: 700 },
    insets: { top: 0, left: 0, bottom: 0, right: 0 },
  }}><QueryClientProvider client={client}><SearchScreen /></QueryClientProvider></SafeAreaProvider>);
  expect(search).not.toHaveBeenCalled();
  const input = screen.getByLabelText('Tìm kiếm hiện vật');
  fireEvent.changeText(input, 'Bình');
  fireEvent(input, 'submitEditing');
  fireEvent.press(await screen.findByText('Bình'));
  expect(screen.getByText('19 hiện vật')).toBeTruthy();
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'e1', slug: 'gom' } });
  fireEvent.press(screen.getByRole('button', { name: 'Xóa từ khóa' }));
  expect(screen.queryByRole('button', { name: 'Bình, Gốm' })).toBeNull();
  // Từ khóa vừa có kết quả được giữ lại thành chip "Tìm kiếm gần đây".
  expect(within(screen.getByTestId('search-recent')).getByRole('button', { name: 'Bình' })).toBeOnTheScreen();
  unmount();
  client.clear();
});

it('offers recent searches, room shortcuts and the QR scanner while idle', async () => {
  await AsyncStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(['trống đồng', 'gốm']));
  search.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 12 });
  const client = new QueryClient();
  const { unmount } = render(<SafeAreaProvider initialMetrics={{
    frame: { x: 0, y: 0, width: 320, height: 700 },
    insets: { top: 0, left: 0, bottom: 0, right: 0 },
  }}><QueryClientProvider client={client}><SearchScreen /></QueryClientProvider></SafeAreaProvider>);
  await act(async () => undefined);
  expect(screen.getByRole('header', { name: 'Khám phá di sản' })).toBeOnTheScreen();

  fireEvent.press(screen.getByRole('link', { name: 'Quét mã QR hiện vật' }));
  expect(mockLink).toHaveBeenLastCalledWith('/scan');
  fireEvent.press(within(screen.getByTestId('search-rooms')).getByRole('link', { name: 'Gốm' }));
  expect(mockLink).toHaveBeenLastCalledWith({ pathname: '/catalogue/[slug]', params: { slug: 'gom' } });

  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Xóa “gốm” khỏi tìm kiếm gần đây' })));
  await expect(loadRecentSearches()).resolves.toEqual(['trống đồng']);

  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'trống đồng' })));
  expect(search).toHaveBeenCalledWith({ q: 'trống đồng', locale: 'vi', roomId: null }, 1, expect.anything());
  expect(screen.getByLabelText('Tìm kiếm hiện vật').props.value).toBe('trống đồng');
  unmount();
  client.clear();
  await AsyncStorage.clear();
});
