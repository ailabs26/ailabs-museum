import AsyncStorage from '@react-native-async-storage/async-storage';
import { createPersistedStore } from './persistedStore';
import { getVisitorId, visitorIdStore } from './visitorId';

const KEY = 'test:store';
const create = () => createPersistedStore<string[]>(KEY, [], (value) => (Array.isArray(value) ? value.map(String) : []));
beforeEach(async () => { jest.restoreAllMocks(); await AsyncStorage.clear(); });

it('replays a change made before the disk was read on top of the stored value', async () => {
  await AsyncStorage.setItem(KEY, JSON.stringify(['cũ']));
  const store = create();
  await store.update((items) => [...items, 'mới']);
  expect(store.get()).toEqual(['cũ', 'mới']);
  await expect(AsyncStorage.getItem(KEY)).resolves.toBe(JSON.stringify(['cũ', 'mới']));
});

it('starts empty from corrupt data', async () => {
  await AsyncStorage.setItem(KEY, '{hỏng');
  const store = create();
  await store.hydrate();
  expect(store.get()).toEqual([]);
});

it('keeps the value in memory when saving fails and saves it on retry', async () => {
  const store = create();
  await store.hydrate();
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('đầy'));
  await store.update(() => ['a']);
  expect(store.get()).toEqual(['a']);
  await expect(AsyncStorage.getItem(KEY)).resolves.toBeNull();
  await store.retry();
  await expect(AsyncStorage.getItem(KEY)).resolves.toBe('["a"]');
});

it('creates one visitor id the API accepts and reuses it', async () => {
  visitorIdStore.resetForTests();
  const [first, second] = await Promise.all([getVisitorId(), getVisitorId()]);
  expect(first).toMatch(/^[A-Za-z0-9-]{16,64}$/);
  expect(second).toBe(first);
  visitorIdStore.resetForTests();
  await expect(getVisitorId()).resolves.toBe(first);
});

describe('khi bộ nhớ máy lỗi lúc đọc', () => {
  beforeEach(async () => { await AsyncStorage.setItem(KEY, '["cũ"]'); });

  it('không coi là kho rỗng và không ghi đè dữ liệu cũ', async () => {
    const store = create();
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('bận'));
    await store.update((items) => [...items, 'mới']);
    expect(store.get()).toEqual(['mới']);
    await expect(AsyncStorage.getItem(KEY)).resolves.toBe('["cũ"]');
  });

  it('thử lại thì đọc lại và gộp thay đổi đang chờ', async () => {
    const store = create();
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('bận'));
    await store.update((items) => [...items, 'mới']);
    await store.retry();
    expect(store.get()).toEqual(['cũ', 'mới']);
    await expect(AsyncStorage.getItem(KEY)).resolves.toBe('["cũ","mới"]');
  });
});
