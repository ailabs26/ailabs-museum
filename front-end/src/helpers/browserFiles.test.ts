import { afterEach, describe, expect, it, vi } from 'vitest';
import { filenameFromDisposition, saveBlob } from './saveBlob';
import { downloadScenePhoto } from './scenePhoto';
import { supportsWebgl } from './webglSupport';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('filenameFromDisposition', () => {
  it('lấy tên trong dấu nháy; thiếu/không phải chuỗi → tên mặc định', () => {
    expect(filenameFromDisposition('attachment; filename="a b.csv"', 'x')).toBe('a b.csv');
    for (const header of [undefined, null, 5, 'attachment', 'attachment; filename=""']) expect(filenameFromDisposition(header, 'x')).toBe('x');
  });
});

describe('saveBlob', () => {
  it('gắn link tải, bấm, gỡ link và thu hồi URL sau đó', () => {
    vi.useFakeTimers();
    const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('document', { createElement: () => link, body: { appendChild: vi.fn() } });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:1');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    saveBlob(new Blob(['x']), 'a.csv');
    expect([link.href, link.download]).toEqual(['blob:1', 'a.csv']);
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.remove).toHaveBeenCalledOnce();
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:1');
  });
});

describe('downloadScenePhoto', () => {
  it('dữ liệu không phải ảnh → false, không dựng canvas', async () => {
    expect(await downloadScenePhoto(null)).toBe(false);
    expect(await downloadScenePhoto('')).toBe(false);
    expect(await downloadScenePhoto('data:text/html,<script>')).toBe(false);
  });

  it('ảnh hỏng → false thay vì treo', async () => {
    vi.stubGlobal('Image', class { onerror?: () => void; set src(_value: string) { queueMicrotask(() => this.onerror?.()); } });
    expect(await downloadScenePhoto('data:image/png;base64,AA')).toBe(false);
  });
});

describe('supportsWebgl', () => {
  const stub = (getContext: (type: string) => unknown, hasApi = true) => {
    vi.stubGlobal('document', { createElement: () => ({ getContext }) });
    vi.stubGlobal('window', { WebGLRenderingContext: hasApi ? class {} : undefined });
  };
  it('không có DOM, không có API, context null hoặc ném lỗi → false', () => {
    expect(supportsWebgl()).toBe(false);
    stub(() => ({}), false);
    expect(supportsWebgl()).toBe(false);
    stub(() => null);
    expect(supportsWebgl()).toBe(false);
    stub(() => { throw new Error('blocked'); });
    expect(supportsWebgl()).toBe(false);
  });
  it('chỉ có experimental-webgl vẫn được tính', () => {
    stub((type) => (type === 'experimental-webgl' ? {} : null));
    expect(supportsWebgl()).toBe(true);
  });
});
