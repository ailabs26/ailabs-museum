import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  getPreferences,
  hydratePreferences,
  resetPreferencesForTests,
  setPreference,
  usePreferences,
} from './preferencesStore';

beforeEach(async () => {
  await AsyncStorage.clear();
  resetPreferencesForTests();
});

it('starts from defaults and sanitizes stored values', async () => {
  expect(getPreferences()).toEqual(DEFAULT_PREFERENCES);
  await AsyncStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ haptics: false, quality: 'ultra' }));
  await hydratePreferences();
  expect(getPreferences()).toEqual({ haptics: false, quality: 'auto' });
});

it('ignores corrupt storage', async () => {
  await AsyncStorage.setItem(PREFERENCES_STORAGE_KEY, '{nope');
  await hydratePreferences();
  expect(getPreferences()).toEqual(DEFAULT_PREFERENCES);
});

it('persists changes and keeps a choice made before hydration finished', async () => {
  await AsyncStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ haptics: true, quality: 'high' }));
  setPreference('quality', 'low');
  await hydratePreferences();
  expect(getPreferences().quality).toBe('low');
  await expect(AsyncStorage.getItem(PREFERENCES_STORAGE_KEY))
    .resolves.toBe(JSON.stringify({ haptics: true, quality: 'low' }));
});

it('re-renders hook consumers on change', async () => {
  const { result } = renderHook(() => usePreferences());
  await act(async () => undefined);
  expect(result.current.haptics).toBe(true);
  act(() => setPreference('haptics', false));
  expect(result.current.haptics).toBe(false);
});
