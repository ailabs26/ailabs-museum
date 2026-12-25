import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { useScrolled } from './useScrolled';

describe('useScrolled', () => {
  let dom: ReturnType<typeof installDom>;
  beforeEach(() => { dom = installDom(); });
  afterEach(cleanupHooks);

  const scrollTo = (y: number) => act(() => { dom.window.scrollY = y; dom.window.dispatchEvent(new Event('scroll')); });

  it('chỉ bật khi vượt ngưỡng, tắt lại khi cuộn về', () => {
    const { result } = renderHook((threshold: number) => useScrolled(threshold), { props: 12 });
    expect(result.current).toBe(false);
    scrollTo(12);
    expect(result.current).toBe(false);
    scrollTo(13);
    expect(result.current).toBe(true);
    scrollTo(0);
    expect(result.current).toBe(false);
  });

  it('mở trang ở vị trí đã cuộn sẵn (quay lại trang) → bật ngay, không đợi cuộn', () => {
    dom.window.scrollY = 300;
    expect(renderHook(() => useScrolled(), { props: undefined }).result.current).toBe(true);
  });

  it('đổi ngưỡng thì tính lại theo ngưỡng mới', () => {
    dom.window.scrollY = 50;
    const { result, rerender } = renderHook((threshold: number) => useScrolled(threshold), { props: 12 });
    rerender(100);
    expect(result.current).toBe(false);
  });
});
