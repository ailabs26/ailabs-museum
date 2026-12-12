import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  EMPTY_SAVED_STATE,
  RECENT_LIMIT,
  SAVED_STORAGE_KEY,
  clearRecent,
  isSaved,
  loadSavedState,
  persistSavedState,
  recordRecent,
  removeRecent,
  removeSaved,
  toggleSaved,
  type ExhibitRef,
} from './savedStore';

const ref = (id: string, extra: Partial<ExhibitRef> = {}): ExhibitRef => ({
  exhibitId: id, roomSlug: 'gom', name: `Hiện vật ${id}`, ...extra,
});

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.restoreAllMocks();
});

it('toggles a saved exhibit newest-first and keeps only display fields', () => {
  const withExtra = { ...ref('a'), imageUrl: 'https://cdn/a.jpg', description: 'bỏ qua' } as ExhibitRef;
  let state = toggleSaved(EMPTY_SAVED_STATE, withExtra, 1);
  state = toggleSaved(state, ref('b'), 2);
  expect(state.saved).toEqual([
    { exhibitId: 'b', roomSlug: 'gom', name: 'Hiện vật b', savedAt: 2 },
    { exhibitId: 'a', roomSlug: 'gom', name: 'Hiện vật a', imageUrl: 'https://cdn/a.jpg', savedAt: 1 },
  ]);
  expect(isSaved(state, 'a')).toBe(true);
  state = toggleSaved(state, ref('a'), 3);
  expect(isSaved(state, 'a')).toBe(false);
  expect(removeSaved(state, 'b').saved).toEqual([]);
});

it('records recent views without duplicates and caps the history', () => {
  let state = EMPTY_SAVED_STATE;
  for (let i = 0; i < RECENT_LIMIT + 3; i += 1) state = recordRecent(state, ref(`e${i}`), i);
  expect(state.recent).toHaveLength(RECENT_LIMIT);
  expect(state.recent[0]?.exhibitId).toBe(`e${RECENT_LIMIT + 2}`);

  state = recordRecent(state, ref('e5', { name: 'Tên mới' }), 100);
  expect(state.recent.filter((item) => item.exhibitId === 'e5')).toHaveLength(1);
  expect(state.recent[0]).toMatchObject({ exhibitId: 'e5', name: 'Tên mới', viewedAt: 100 });
  expect(removeRecent(state, 'e5').recent.some((item) => item.exhibitId === 'e5')).toBe(false);
  expect(clearRecent(state).recent).toEqual([]);
});

it('persists and reloads the saved state', async () => {
  const state = recordRecent(toggleSaved(EMPTY_SAVED_STATE, ref('a'), 1), ref('b'), 2);
  await expect(persistSavedState(state)).resolves.toBe(true);
  await expect(loadSavedState()).resolves.toEqual(state);
});

it('falls back to empty lists for missing, corrupt or failing storage and drops malformed items only', async () => {
  await expect(loadSavedState()).resolves.toEqual(EMPTY_SAVED_STATE);

  await AsyncStorage.setItem(SAVED_STORAGE_KEY, '{not json');
  await expect(loadSavedState()).resolves.toEqual(EMPTY_SAVED_STATE);

  await AsyncStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify({
    saved: [{ exhibitId: 'a', roomSlug: 'gom', name: 'A', savedAt: 1, imageUrl: '' }, { exhibitId: '' }],
    recent: 'broken',
  }));
  await expect(loadSavedState()).resolves.toEqual({
    saved: [{ exhibitId: 'a', roomSlug: 'gom', name: 'A', savedAt: 1 }],
    recent: [],
  });

  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
  await expect(loadSavedState()).resolves.toEqual(EMPTY_SAVED_STATE);
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
  await expect(persistSavedState(EMPTY_SAVED_STATE)).resolves.toBe(false);
});
