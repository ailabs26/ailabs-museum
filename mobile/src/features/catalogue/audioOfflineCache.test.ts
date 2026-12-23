import * as FileSystem from 'expo-file-system';
import { FileCache } from '@/core/cache/file-cache';
import {
  cacheableAudio,
  downloadAudio,
  findCachedAudio,
  subscribeAudioCache,
  type CacheableAudio,
} from './audioOfflineCache';

jest.mock('expo-file-system', () => jest.requireActual('@/core/cache/file-system-mock').fileSystemMock());

const fs = FileSystem as unknown as {
  __files: Map<string, string>;
  __downloads: string[];
  __setDownload: (fn: (url: string) => { status: number; body?: string } | Error) => void;
};

const VI: CacheableAudio = { key: 'media-vi', url: 'https://cdn.test/vi.mp3?sig=1', sizeBytes: 8 };
const EN: CacheableAudio = { key: 'media-en', url: 'https://cdn.test/en.mp3', sizeBytes: 8 };

let clock = 1_000;
let cache: FileCache;

beforeEach(() => {
  fs.__files.clear();
  fs.__downloads.length = 0;
  fs.__setDownload(() => ({ status: 200, body: '8-bytes!' }));
  clock = 1_000;
  cache = new FileCache({ now: () => (clock += 1) });
});

describe('cacheableAudio', () => {
  it('cần mã media an toàn và kích thước dương; thiếu thì không cache', () => {
    expect(cacheableAudio({ url: ' a.mp3 ', id: 'media-1', sizeBytes: 10 })).toEqual({ key: 'media-1', url: 'a.mp3', sizeBytes: 10 });
    expect(cacheableAudio({ url: 'a.mp3', sizeBytes: 10 })).toBeNull();
    expect(cacheableAudio({ url: 'a.mp3', id: '../x', sizeBytes: 10 })).toBeNull();
    expect(cacheableAudio({ url: 'a.mp3', id: 'media-1', sizeBytes: 0 })).toBeNull();
    expect(cacheableAudio({ url: '  ', id: 'media-1', sizeBytes: 10 })).toBeNull();
    expect(cacheableAudio(null)).toBeNull();
  });
});

describe('downloadAudio / findCachedAudio', () => {
  it('miss trước khi tải; tải một lần; sau đó hit không gọi mạng', async () => {
    expect(await findCachedAudio(VI, cache)).toBeNull();
    const progress = jest.fn();
    const uri = await downloadAudio(VI, { cache, onProgress: progress });
    expect(uri).toBe('file:///cache/aura-file-cache/audio/media-vi.mp3');
    expect(progress.mock.calls).toEqual([[0.5], [1]]);
    expect(await findCachedAudio(VI, cache)).toBe(uri);
    await downloadAudio(VI, { cache });
    expect(fs.__downloads).toEqual([VI.url]);
  });

  it('bản VI, EN và bản thu của revision mới là các file riêng', async () => {
    const vi = await downloadAudio(VI, { cache });
    expect(await findCachedAudio(EN, cache)).toBeNull();
    const en = await downloadAudio(EN, { cache });
    expect(en).not.toBe(vi);
    expect(await findCachedAudio({ ...VI, key: 'media-vi-rev2' }, cache)).toBeNull();
  });

  it('file bị hệ điều hành xóa -> miss', async () => {
    const uri = await downloadAudio(VI, { cache });
    fs.__files.delete(uri);
    expect(await findCachedAudio(VI, cache)).toBeNull();
  });

  it('kích thước khác API -> invalid, không giữ file; file cũ sai kích thước cũng bị bỏ', async () => {
    fs.__setDownload(() => ({ status: 200, body: 'short' }));
    await expect(downloadAudio(VI, { cache })).rejects.toMatchObject({ code: 'invalid' });
    expect(await cache.get('audio', VI.key)).toBeNull();

    fs.__setDownload(() => ({ status: 200, body: '8-bytes!' }));
    await downloadAudio(VI, { cache });
    expect(await findCachedAudio({ ...VI, sizeBytes: 9 }, cache)).toBeNull();
    expect(await cache.get('audio', VI.key)).toBeNull();
  });

  it('vượt hạn mức audio -> too-large trước khi gọi mạng', async () => {
    await expect(downloadAudio(VI, { cache, maxBytes: 4 })).rejects.toMatchObject({ code: 'too-large' });
    expect(fs.__downloads).toEqual([]);
  });

  it('mất mạng -> network; HTTP lỗi -> server', async () => {
    fs.__setDownload(() => new Error('offline'));
    await expect(downloadAudio(VI, { cache })).rejects.toMatchObject({ code: 'network' });
    fs.__setDownload(() => ({ status: 503 }));
    await expect(downloadAudio(VI, { cache })).rejects.toMatchObject({ code: 'server' });
  });

  it('hủy -> AbortError, không có gì trong cache', async () => {
    const controller = new AbortController();
    await expect(
      downloadAudio(VI, { cache, signal: controller.signal, onProgress: () => controller.abort() }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(await findCachedAudio(VI, cache)).toBeNull();
  });

  it('LRU theo hạn mức audio dùng chung: bản lâu không nghe bị dọn trước', async () => {
    cache = new FileCache({ now: () => (clock += 1), limits: { audio: 12 } });
    await downloadAudio(VI, { cache });
    await downloadAudio(EN, { cache });
    expect(await findCachedAudio(VI, cache)).toBeNull();
    expect(await findCachedAudio(EN, cache)).not.toBeNull();
  });

  it('xóa cache audio -> miss', async () => {
    await downloadAudio(VI, { cache });
    await cache.clear('audio');
    expect(await findCachedAudio(VI, cache)).toBeNull();
  });

  it('tải xong báo cho player kiểm lại', async () => {
    const listener = jest.fn();
    const unsubscribe = subscribeAudioCache(listener);
    await downloadAudio(VI, { cache });
    unsubscribe();
    await downloadAudio(EN, { cache });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
