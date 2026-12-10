
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SearchScreen } from './SearchScreen';
import { searchExhibits } from './search-api';

jest.mock('@/components/ui/VisitorIcon', () => ({ VisitorIcon: () => null }));

const mockPush = jest.fn();
const mockRoom = { id: 'room-a', slug: 'gom', name: 'Gốm', description: null };
jest.mock('expo-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => children, useRouter: () => ({ push: mockPush }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@/features/catalogue/room-queries', () => ({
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
  expect(screen.queryByText('Bình')).toBeNull();
  unmount();
  client.clear();
});
