import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen } from '@testing-library/react-native';
import { SavedProvider } from '@/features/saved/SavedProvider';
import { SAVED_STORAGE_KEY } from '@/features/saved/savedStore';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { SavedShortcut } from './SavedShortcut';

beforeEach(() => AsyncStorage.clear());

it('is hidden without the saved store', () => {
  render(<ThemeProvider><SavedShortcut /></ThemeProvider>);
  expect(screen.queryByTestId('settings-saved')).toBeNull();
});

it('links to My exhibits with saved and recent counts', async () => {
  await AsyncStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify({
    saved: [{ exhibitId: 'a', roomSlug: 'gom', name: 'A', savedAt: 1 }],
    recent: [
      { exhibitId: 'a', roomSlug: 'gom', name: 'A', viewedAt: 2 },
      { exhibitId: 'b', roomSlug: 'gom', name: 'B', viewedAt: 1 },
    ],
  }));
  render(<ThemeProvider><SavedProvider><SavedShortcut /></SavedProvider></ThemeProvider>);
  await act(async () => undefined);
  expect(screen.getByRole('header', { name: 'Thư viện của bạn' })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Hiện vật đã lưu & lịch sử · 1 đã lưu · 2 đã xem gần đây' })).toBeOnTheScreen();
});
