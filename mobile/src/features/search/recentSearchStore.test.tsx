import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import {
  RECENT_SEARCH_STORAGE_KEY,
  addRecentSearch,
  loadRecentSearches,
  persistRecentSearches,
  removeRecentSearch,
  useRecentSearches,
} from './recentSearchStore';

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.restoreAllMocks();
});

it('keeps the six newest distinct terms, ignoring case and blank input', () => {
  let list: string[] = [];
  for (const term of ['gốm', 'đồng', 'tượng', 'tranh', 'vải', 'ngọc', 'bạc']) list = addRecentSearch(list, term);
  expect(list).toEqual(['bạc', 'ngọc', 'vải', 'tranh', 'tượng', 'đồng']);
  expect(addRecentSearch(list, '  Đồng ')).toEqual(['Đồng', 'bạc', 'ngọc', 'vải', 'tranh', 'tượng']);
  expect(addRecentSearch(list, '   ')).toEqual(list);
  expect(removeRecentSearch(list, 'ngọc')).not.toContain('ngọc');
});

it('loads valid stored terms and tolerates corrupt or failing storage', async () => {
  await expect(loadRecentSearches()).resolves.toEqual([]);
  await AsyncStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(['gốm', 3, '  ', ' đồng ']));
  await expect(loadRecentSearches()).resolves.toEqual(['gốm', 'đồng']);
  await AsyncStorage.setItem(RECENT_SEARCH_STORAGE_KEY, '{oops');
  await expect(loadRecentSearches()).resolves.toEqual([]);
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
  await expect(persistRecentSearches(['x'])).resolves.toBe(false);
});

it('adds early terms on top of the stored list and persists changes', async () => {
  await AsyncStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(['gốm']));
  const { result } = renderHook(() => useRecentSearches());
  act(() => result.current.add('đồng'));
  await act(async () => undefined);
  expect(result.current.terms).toEqual(['đồng', 'gốm']);

  await act(async () => result.current.remove('gốm'));
  await expect(loadRecentSearches()).resolves.toEqual(['đồng']);
});
