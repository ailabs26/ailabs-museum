import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SavedProvider, useOptionalSaved } from './SavedProvider';
import { SAVED_STORAGE_KEY, loadSavedState } from './savedStore';

let clock = 0;
const wrapper = ({ children }: { children: ReactNode }) => (
  <SavedProvider now={() => (clock += 1)}>{children}</SavedProvider>
);
const ref = (id: string) => ({ exhibitId: id, roomSlug: 'gom', name: `Hiện vật ${id}` });

beforeEach(async () => {
  clock = 0;
  await AsyncStorage.clear();
});

it('is absent outside the provider', () => {
  expect(renderHook(() => useOptionalSaved()).result.current).toBeNull();
});

it('loads stored items, then saves, records views and persists every change', async () => {
  await AsyncStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify({
    saved: [{ ...ref('old'), savedAt: 0 }], recent: [],
  }));
  const { result } = renderHook(() => useOptionalSaved()!, { wrapper });
  expect(result.current.ready).toBe(false);
  await act(async () => undefined);
  expect(result.current.ready).toBe(true);
  expect(result.current.isSaved('old')).toBe(true);

  await act(async () => {
    result.current.toggleSaved(ref('a'));
    result.current.recordView(ref('a'));
    result.current.recordView(ref('b'));
  });
  expect(result.current.saved.map((item) => item.exhibitId)).toEqual(['a', 'old']);
  expect(result.current.recent.map((item) => item.exhibitId)).toEqual(['b', 'a']);

  await act(async () => {
    result.current.removeSaved('old');
    result.current.removeRecent('b');
  });
  await expect(loadSavedState()).resolves.toMatchObject({
    saved: [{ exhibitId: 'a' }],
    recent: [{ exhibitId: 'a' }],
  });

  await act(async () => result.current.clearRecent());
  await expect(loadSavedState()).resolves.toMatchObject({ recent: [] });
});

it('applies changes made before storage finished loading on top of the stored lists', async () => {
  await AsyncStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify({
    saved: [{ ...ref('old'), savedAt: 0 }], recent: [{ ...ref('seen'), viewedAt: 0 }],
  }));
  const { result } = renderHook(() => useOptionalSaved()!, { wrapper });
  act(() => {
    result.current.toggleSaved(ref('early'));
    result.current.recordView(ref('early'));
  });
  await act(async () => undefined);
  expect(result.current.saved.map((item) => item.exhibitId)).toEqual(['early', 'old']);
  expect(result.current.recent.map((item) => item.exhibitId)).toEqual(['early', 'seen']);
  await expect(loadSavedState()).resolves.toMatchObject({
    saved: [{ exhibitId: 'early' }, { exhibitId: 'old' }],
  });
});
