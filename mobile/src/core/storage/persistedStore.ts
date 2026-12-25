import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Kho nhỏ lưu trên máy (AsyncStorage) dùng được cả trong và ngoài React. Đọc đĩa một lần, ghi tuần tự;
 * thay đổi của khách trước khi đọc xong được áp lại lên dữ liệu vừa đọc nên không mất dữ liệu cũ.
 */
export function createPersistedStore<T>(key: string, initial: T, sanitize: (value: unknown) => T) {
  let state = { value: initial, status: 'idle' as SaveStatus, ready: false };
  let hydration: Promise<void> | null = null;
  let pending: ((value: T) => T)[] = [];
  let queue: Promise<void> = Promise.resolve();
  let revision = 0;
  const listeners = new Set<() => void>();

  const set = (next: Partial<typeof state>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };

  function save(): Promise<void> {
    const mine = ++revision;
    set({ status: 'saving' });
    queue = queue.then(async () => {
      // Chỉ bản mới nhất cần ghi; các bản trung gian bị bỏ qua.
      if (mine !== revision) return;
      try {
        await AsyncStorage.setItem(key, JSON.stringify(state.value));
        if (mine === revision) set({ status: 'saved' });
      } catch {
        if (mine === revision) set({ status: 'error' });
      }
    });
    return queue;
  }

  function hydrate(): Promise<void> {
    hydration ??= (async () => {
      let raw: string | null;
      try {
        raw = await AsyncStorage.getItem(key);
      } catch {
        // Chưa biết trên máy có gì: không ghi để khỏi đè dữ liệu cũ, giữ thay đổi và cho đọc lại.
        hydration = null;
        set({ status: 'error' });
        return;
      }
      let value = initial;
      try {
        if (raw) value = sanitize(JSON.parse(raw));
      } catch {
        // Dữ liệu hỏng: bắt đầu lại từ mặc định.
      }
      const changes = pending;
      pending = [];
      set({ value: changes.reduce((current, change) => change(current), value), status: 'idle', ready: true });
      if (changes.length) await save();
    })();
    return hydration;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  return {
    get: () => state.value,
    hydrate,
    async update(change: (value: T) => T): Promise<void> {
      if (!state.ready) {
        pending.push(change);
        set({ value: change(state.value) });
        return hydrate();
      }
      set({ value: change(state.value) });
      return save();
    },
    /** Thử lại sau khi báo lỗi: đọc lại nếu chưa đọc được, ngược lại ghi lại. */
    retry: (): Promise<void> => (state.ready ? save() : hydrate()),
    /** Đọc kho trong component; tự nạp dữ liệu đã lưu ở lần dùng đầu. */
    useStore() {
      useEffect(() => { void hydrate(); }, []);
      return useSyncExternalStore(subscribe, () => state, () => state);
    },
    resetForTests() {
      hydration = null;
      pending = [];
      revision += 1;
      set({ value: initial, status: 'idle', ready: false });
    },
  };
}
