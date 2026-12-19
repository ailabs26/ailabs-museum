import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { SavedProvider } from './SavedProvider';
import { SavedScreen } from './SavedScreen';
import { SAVED_STORAGE_KEY, loadSavedState } from './savedStore';

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View testID="saved-thumb" {...props} /> };
});

const item = (id: string, name: string, extra: Record<string, unknown> = {}) =>
  ({ exhibitId: id, roomSlug: 'phong-gom', name, ...extra });

async function view(stored?: object, initialTab?: 'saved' | 'recent') {
  if (stored) await AsyncStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(stored));
  render(<ThemeProvider><SavedProvider><SavedScreen initialTab={initialTab} /></SavedProvider></ThemeProvider>);
  await act(async () => undefined);
}

beforeEach(() => AsyncStorage.clear());

it('lists saved exhibits with counts, opens them and removes one', async () => {
  await view({
    saved: [item('a', 'Bình gốm', { savedAt: 2, imageUrl: 'https://cdn/a.jpg' }), item('b', 'Trống đồng', { savedAt: 1 })],
    recent: [item('c', 'Chuông', { viewedAt: 1 })],
  });
  expect(screen.getByRole('header', { name: 'Hiện vật của tôi' })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Đã lưu · 2' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByRole('tab', { name: 'Đã xem gần đây · 1' })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Bình gốm' })).toBeOnTheScreen();
  expect(screen.getAllByTestId('saved-thumb')).toHaveLength(1);

  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Bỏ lưu Trống đồng' })));
  expect(screen.queryByTestId('saved-item-b')).toBeNull();
  await expect(loadSavedState()).resolves.toMatchObject({ saved: [{ exhibitId: 'a' }] });
});

it('switches to recent views, removes one and clears the history', async () => {
  await view({ saved: [], recent: [item('c', 'Chuông', { viewedAt: 2 }), item('d', 'Tượng', { viewedAt: 1 })] });
  fireEvent.press(screen.getByTestId('saved-tab-recent'));
  expect(screen.getByRole('tab', { name: 'Đã xem gần đây · 2' }).props.accessibilityState).toMatchObject({ selected: true });

  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Xóa Chuông khỏi lịch sử' })));
  expect(screen.queryByTestId('saved-item-c')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('saved-clear-recent')));
  expect(screen.getByTestId('saved-empty-recent')).toBeOnTheScreen();
  expect(screen.getByText('Chưa xem hiện vật nào')).toBeOnTheScreen();
});

it('guides an empty visitor to the rooms and can open on the recent tab', async () => {
  await view(undefined, 'recent');
  expect(screen.getByTestId('saved-empty-recent')).toBeOnTheScreen();
  expect(screen.queryByTestId('saved-clear-recent')).toBeNull();
  fireEvent.press(screen.getByTestId('saved-tab-saved'));
  expect(screen.getByText('Chưa lưu hiện vật nào')).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Khám phá các phòng' })).toBeOnTheScreen();
});
