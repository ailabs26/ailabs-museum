import { act } from 'react';
import { z } from 'zod';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createVisitorStore } from '@/helpers/visitorPersistence';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { useVisitorStore } from './useVisitorStore';

const saved = (value: unknown) => JSON.stringify({ version: 1, value });

describe('useVisitorStore', () => {
  let dom: ReturnType<typeof installDom>;
  beforeEach(() => { dom = installDom(); });
  afterEach(cleanupHooks);

  const makeStore = () => createVisitorStore('test:count', z.number().max(5), 0);
  const storageEvent = (key: string) => Object.assign(new Event('storage'), { key });

  it('hai component cùng một store luôn thấy cùng giá trị', () => {
    const store = makeStore();
    const first = renderHook(() => useVisitorStore(store), { props: undefined }).result;
    const second = renderHook(() => useVisitorStore(store), { props: undefined }).result;
    act(() => { store.update((value) => value + 1); });
    expect([first.current.value, second.current.value]).toEqual([1, 1]);
  });

  it('tab khác lưu thì cập nhật theo; khóa không liên quan thì bỏ qua', () => {
    const { result } = renderHook(useVisitorStore<number>, { props: makeStore() });
    dom.storage.set('test:count', saved(4));
    act(() => { dom.window.dispatchEvent(storageEvent('khac')); });
    expect(result.current.value).toBe(0);
    act(() => { dom.window.dispatchEvent(storageEvent('test:count')); });
    expect(result.current.value).toBe(4);
  });

  it('vượt giới hạn → giữ giá trị cũ và báo lỗi limit cho giao diện', () => {
    const store = makeStore();
    const { result } = renderHook(() => useVisitorStore(store), { props: undefined });
    act(() => { store.update(() => 6); });
    expect(result.current).toEqual({ value: 0, error: 'limit' });
  });

  it('đọc giá trị đã lưu ngay lần render đầu', () => {
    dom.storage.set('test:count', saved(3));
    expect(renderHook(useVisitorStore<number>, { props: makeStore() }).result.current).toEqual({ value: 3, error: null });
  });
});
