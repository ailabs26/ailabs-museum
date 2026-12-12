import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getPreferences, PREFERENCES_STORAGE_KEY, resetPreferencesForTests } from '@/core/preferences/preferencesStore';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { PreferencesSettings } from './PreferencesSettings';

beforeEach(async () => {
  await AsyncStorage.clear();
  resetPreferencesForTests();
});

const view = async () => {
  render(<ThemeProvider><PreferencesSettings /></ThemeProvider>);
  await act(async () => undefined);
};

it('shows saved preferences and toggles haptics', async () => {
  await AsyncStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ haptics: false, quality: 'balanced' }));
  await view();
  expect(screen.getByRole('header', { name: 'Trải nghiệm' })).toBeOnTheScreen();
  const toggle = screen.getByLabelText('Phản hồi rung');
  expect(toggle.props.value).toBe(false);
  expect(screen.getByRole('radio', { name: 'Trung bình' }).props.accessibilityState).toMatchObject({ checked: true });

  fireEvent(toggle, 'valueChange', true);
  expect(getPreferences().haptics).toBe(true);
  expect(screen.getByLabelText('Phản hồi rung').props.value).toBe(true);
});

it('chooses the default 3D quality', async () => {
  await view();
  expect(screen.getByRole('radio', { name: 'Tự động' }).props.accessibilityState).toMatchObject({ checked: true });
  fireEvent.press(screen.getByRole('radio', { name: 'Thấp' }));
  expect(getPreferences().quality).toBe('low');
  expect(screen.getByRole('radio', { name: 'Thấp' }).props.accessibilityState).toMatchObject({ checked: true });
  expect(screen.getAllByRole('radio')).toHaveLength(4);
});
