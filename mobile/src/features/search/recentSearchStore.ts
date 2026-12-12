import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

export const RECENT_SEARCH_STORAGE_KEY = 'aura:visitor:recent-searches:v1';
export const RECENT_SEARCH_LIMIT = 6;
const MAX_TERM_LENGTH = 120;

const sameTerm = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0;

/** Đưa từ khóa lên đầu, bỏ bản trùng (không phân biệt hoa thường), giữ tối đa `RECENT_SEARCH_LIMIT`. */
export function addRecentSearch(list: readonly string[], term: string): string[] {
  const value = term.trim().slice(0, MAX_TERM_LENGTH);
  if (!value) return [...list];
  return [value, ...list.filter((item) => !sameTerm(item, value))].slice(0, RECENT_SEARCH_LIMIT);
}

export function removeRecentSearch(list: readonly string[], term: string): string[] {
  return list.filter((item) => item !== term);
}

/** Từ khóa đã lưu; chưa có, dữ liệu hỏng hoặc storage lỗi → danh sách rỗng. */
export async function loadRecentSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(RECENT_SEARCH_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim().slice(0, MAX_TERM_LENGTH))
      .slice(0, RECENT_SEARCH_LIMIT);
  } catch {
    return [];
  }
}

export async function persistRecentSearches(list: readonly string[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** Danh sách tìm kiếm gần đây cho màn Tìm kiếm; thao tác trước khi đọc xong được áp lên dữ liệu cũ. */
export function useRecentSearches() {
  const [terms, setTerms] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);
  const pending = useRef<((list: string[]) => string[])[]>([]);

  useEffect(() => {
    let alive = true;
    void loadRecentSearches().then((stored) => {
      if (!alive) return;
      const next = pending.current.reduce((list, change) => change(list), stored);
      pending.current = [];
      loaded.current = true;
      setTerms(next);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Chỉ ghi sau khi đã đọc dữ liệu cũ để không ghi đè lịch sử bằng danh sách rỗng ban đầu.
  useEffect(() => {
    if (ready) void persistRecentSearches(terms);
  }, [ready, terms]);

  const update = useCallback((change: (list: string[]) => string[]) => {
    if (!loaded.current) pending.current.push(change);
    setTerms(change);
  }, []);

  const add = useCallback((term: string) => update((list) => addRecentSearch(list, term)), [update]);
  const remove = useCallback((term: string) => update((list) => removeRecentSearch(list, term)), [update]);
  return { terms, add, remove };
}
