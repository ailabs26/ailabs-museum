import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupHooks, installDom, renderHook } from './renderHook.testHelper';
import { useMuseumQuality } from './useMuseumQuality';

describe('useMuseumQuality', () => {
  let dom: ReturnType<typeof installDom>;
  let isCoarse: boolean;

  beforeEach(() => {
    dom = installDom();
    isCoarse = true;
    vi.stubGlobal('navigator', { hardwareConcurrency: 8, deviceMemory: 8 });
    vi.stubGlobal('matchMedia', () => ({ matches: isCoarse }));
  });
  afterEach(cleanupHooks);

  const resize = (width: number, height: number) => act(() => {
    Object.assign(dom.window, { innerWidth: width, innerHeight: height });
    dom.window.dispatchEvent(new Event('resize'));
  });
  const mount = () => renderHook(() => useMuseumQuality(), { props: undefined }).result;

  it('điện thoại xoay ngang vẫn tính theo cạnh ngắn nên giữ mức thấp', () => {
    Object.assign(dom.window, { innerWidth: 1000, innerHeight: 450 });
    expect(mount().current.tier).toBe('low');
  });

  it('cùng mức thì giữ nguyên object khi đổi cỡ, để cảnh 3D không dựng lại', () => {
    Object.assign(dom.window, { innerWidth: 1400, innerHeight: 1000 });
    const quality = mount();
    const before = quality.current;
    resize(1300, 1000);
    expect(quality.current).toBe(before);
  });

  it('đổi mức khi cửa sổ cảm ứng qua ngưỡng; máy dùng chuột không đổi', () => {
    Object.assign(dom.window, { innerWidth: 1400, innerHeight: 1000 });
    const touch = mount();
    resize(600, 1000);
    expect(touch.current.tier).toBe('low');
    isCoarse = false;
    resize(500, 1000);
    expect(touch.current.tier).toBe('balanced');
  });

  it('máy ít RAM hoặc ít nhân → mức thấp dù màn hình lớn', () => {
    isCoarse = false;
    vi.stubGlobal('navigator', { hardwareConcurrency: 8, deviceMemory: 4 });
    expect(mount().current.tier).toBe('low');
    vi.stubGlobal('navigator', { hardwareConcurrency: 2 });
    expect(mount().current.tier).toBe('low');
  });
});
