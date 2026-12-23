import * as FileSystem from 'expo-file-system';
import { FileCache, stableUrl } from './file-cache';

jest.mock('expo-file-system', () => jest.requireActual('./file-system-mock').fileSystemMock());
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  // Băm giả ổn định: đủ để kiểm khóa theo URL (không cần SHA-256 thật).
  digestStringAsync: jest.fn(async (_alg: string, value: string) =>
    Buffer.from(value).toString('hex').slice(-64),
  ),
}));

const fs = FileSystem as unknown as {
  __files: Map<string, string>;
  __downloads: string[];
  __setDownload: (fn: (url: string) => { status: number; body?: string } | Error) => void;
};

const GLB_URL = 'https://cdn.example/models/vase.glb';

describe('FileCache', () => {
  let clock: number;
  let cache: FileCache;

  beforeEach(() => {
    fs.__files.clear();
    fs.__downloads.length = 0;
    fs.__setDownload(() => ({ status: 200, body: 'glb-bytes' }));
    clock = 1_000;
    cache = new FileCache({ now: () => clock });
  });

  it('tải một lần, lần sau đọc từ cache (không gọi mạng)', async () => {
    const first = await cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'sha-vase' });
    expect(first).toMatchObject({ fromCache: false, sizeBytes: 9, uri: 'file:///cache/aura-file-cache/glb/sha-vase.glb' });
    expect(fs.__files.get(first.uri)).toBe('glb-bytes');

    const second = await cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'sha-vase' });
    expect(second).toMatchObject({ fromCache: true, uri: first.uri });
    expect(fs.__downloads).toEqual([GLB_URL]);
  });

  it('khóa mặc định bỏ query: URL presigned đổi chữ ký vẫn trúng cache', async () => {
    await cache.getOrDownload('https://cdn.example/audio/guide-vi.mp3?X-Amz-Signature=aaa', { kind: 'audio' });
    const again = await cache.getOrDownload('https://cdn.example/audio/guide-vi.mp3?X-Amz-Signature=bbb', { kind: 'audio' });
    expect(again.fromCache).toBe(true);
    expect(again.uri).toMatch(/\/audio\/[0-9a-f]+\.mp3$/);
    expect(stableUrl('https://x/a.mp3?sig=1#t')).toBe('https://x/a.mp3');
  });

  it('nhiều lời gọi cùng lúc chỉ tải một lần', async () => {
    const results = await Promise.all([1, 2, 3].map(() => cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'k1' })));
    expect(fs.__downloads).toHaveLength(1);
    expect(new Set(results.map((r) => r.uri)).size).toBe(1);
    expect(await cache.list()).toHaveLength(1);
  });

  it('cache sống qua lần khởi động lại (index lưu trên đĩa)', async () => {
    await cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'k1' });
    const restarted = new FileCache({ now: () => clock });
    await expect(restarted.getOrDownload(GLB_URL, { kind: 'glb', key: 'k1' })).resolves.toMatchObject({ fromCache: true });
    expect(fs.__downloads).toHaveLength(1);
  });

  it('get cập nhật thời điểm dùng (cho dọn LRU)', async () => {
    await cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'k1' });
    clock = 5_000;
    await cache.get('glb', 'k1');
    expect((await cache.list())[0]?.lastAccessedAt).toBe(5_000);
  });

  it('HTTP lỗi -> ApiException theo status, không để lại file tải dở', async () => {
    fs.__setDownload(() => ({ status: 404, body: 'not found' }));
    await expect(cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'k1' })).rejects.toMatchObject({ status: 404 });
    expect([...fs.__files.keys()].filter((k) => !k.endsWith('index.v1.json'))).toEqual([]);
    expect(await cache.list()).toEqual([]);
  });

  it('mất mạng -> ApiException status 0', async () => {
    fs.__setDownload(() => new Error('Network request failed'));
    await expect(cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'k1' })).rejects.toMatchObject({
      status: 0,
      isNetworkError: true,
    });
  });

  it('file bị hệ điều hành xóa -> coi như chưa cache và tải lại', async () => {
    const first = await cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'k1' });
    fs.__files.delete(first.uri);
    await expect(cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'k1' })).resolves.toMatchObject({ fromCache: false });
    expect(fs.__downloads).toHaveLength(2);
  });

  it('remove / clear theo loại / clear toàn bộ; getUsage cộng đúng', async () => {
    await cache.getOrDownload(GLB_URL, { kind: 'glb', key: 'g1' });
    await cache.getOrDownload('https://cdn.example/b.glb', { kind: 'glb', key: 'g2' });
    await cache.getOrDownload('https://cdn.example/a.mp3', { kind: 'audio', key: 'a1' });
    expect(await cache.getUsage()).toEqual({ glb: { count: 2, bytes: 18 }, audio: { count: 1, bytes: 9 } });

    await cache.remove('glb', 'g1');
    expect((await cache.list('glb')).map((e) => e.key)).toEqual(['g2']);

    await cache.clear('audio');
    expect(await cache.getUsage()).toEqual({ glb: { count: 1, bytes: 9 }, audio: { count: 0, bytes: 0 } });
    expect([...fs.__files.keys()].some((k) => k.includes('/audio/'))).toBe(false);

    await cache.clear();
    expect(fs.__files.size).toBe(0);
    expect(await cache.list()).toEqual([]);
  });

  it('từ chối khóa có ký tự đường dẫn (chống ghi ra ngoài thư mục cache)', async () => {
    await expect(cache.getOrDownload(GLB_URL, { kind: 'glb', key: '../../etc/x' })).rejects.toThrow('Khóa cache không hợp lệ');
    expect(fs.__downloads).toEqual([]);
  });

  it('không có file system (web) -> trả URL gốc, không tải', async () => {
    const web = new FileCache({ rootDir: null });
    await expect(web.getOrDownload(GLB_URL, { kind: 'glb' })).resolves.toMatchObject({ uri: GLB_URL, fromCache: false });
    expect(web.enabled).toBe(false);
    expect(fs.__downloads).toEqual([]);
  });

  describe('tải có tiến độ / hủy', () => {
    const AUDIO_URL = 'https://cdn.example/audio/guide.mp3';

    it('báo tiến độ theo byte rồi lưu như tải thường', async () => {
      fs.__setDownload(() => ({ status: 200, body: 'audio-bytes' }));
      const onProgress = jest.fn();
      const file = await cache.getOrDownload(AUDIO_URL, { kind: 'audio', key: 'media-1', onProgress });
      expect(onProgress.mock.calls).toEqual([[5, 11], [11, 11]]);
      expect(file).toMatchObject({ fromCache: false, sizeBytes: 11, uri: 'file:///cache/aura-file-cache/audio/media-1.mp3' });
      // Đã có trong cache: không tải lại, không báo tiến độ.
      onProgress.mockClear();
      await expect(cache.getOrDownload(AUDIO_URL, { kind: 'audio', key: 'media-1', onProgress })).resolves.toMatchObject({ fromCache: true });
      expect(onProgress).not.toHaveBeenCalled();
    });

    it('hủy giữa chừng -> AbortError, không để lại file hay mục index', async () => {
      const controller = new AbortController();
      const run = cache.getOrDownload(AUDIO_URL, {
        kind: 'audio', key: 'media-1', signal: controller.signal, onProgress: () => controller.abort(),
      });
      await expect(run).rejects.toMatchObject({ name: 'AbortError' });
      expect([...fs.__files.keys()].filter((k) => k.includes('/audio/'))).toEqual([]);
      expect(await cache.get('audio', 'media-1')).toBeNull();
    });

    it('đã hủy trước khi tải -> không gọi mạng', async () => {
      const controller = new AbortController();
      controller.abort();
      await expect(cache.getOrDownload(AUDIO_URL, { kind: 'audio', key: 'media-1', signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
      expect(fs.__downloads).toEqual([]);
    });

    describe('tải lại ngay khi lượt vừa hủy chưa dừng hẳn', () => {
      /** Bắt đầu tải, hủy giữa chừng rồi gọi `next` ngay lúc lượt cũ còn đang dừng. */
      const cancelThen = <T>(next: () => T) => {
        const controller = new AbortController();
        return new Promise<{ cancelled: Promise<unknown>; next: T }>((resolve) => {
          const cancelled: Promise<unknown> = cache.getOrDownload(AUDIO_URL, {
            kind: 'audio', key: 'media-1', signal: controller.signal,
            onProgress: () => {
              if (controller.signal.aborted) return;
              controller.abort();
              const started = next();
              // Lượt cũ còn chạy: `cancelled` chỉ có giá trị sau khi hàm gọi trả về.
              void Promise.resolve().then(() => resolve({ cancelled, next: started }));
            },
          });
          cancelled.catch(() => undefined);
        });
      };
      const again = (signal?: AbortSignal) =>
        cache.getOrDownload(AUDIO_URL, { kind: 'audio', key: 'media-1', signal: signal ?? new AbortController().signal });

      it('lượt mới tải riêng và lưu được, không nhận AbortError của lượt cũ', async () => {
        const { cancelled, next } = await cancelThen(() => again());
        await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
        await expect(next).resolves.toMatchObject({ fromCache: false, sizeBytes: 9 });
        expect(fs.__downloads).toEqual([AUDIO_URL, AUDIO_URL]);
        expect([...fs.__files.keys()].filter((k) => k.includes('/audio/'))).toEqual(['file:///cache/aura-file-cache/audio/media-1.mp3']);
      });

      it('các lời gọi sau đó dùng chung lượt mới, kể cả khi lượt cũ vừa dừng xong', async () => {
        const { cancelled, next } = await cancelThen(() => Promise.all([again(), again()]));
        await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
        await again();
        await next;
        expect(fs.__downloads).toHaveLength(2);
      });

      it('hủy tiếp lượt mới khi nó còn chờ -> AbortError, không gọi mạng thêm', async () => {
        const second = new AbortController();
        const { next } = await cancelThen(() => {
          const run = again(second.signal);
          second.abort();
          return expect(run).rejects.toMatchObject({ name: 'AbortError' });
        });
        await next;
        expect(fs.__downloads).toHaveLength(1);
        expect(await cache.get('audio', 'media-1')).toBeNull();
      });
    });

    it('mất mạng -> ApiException status 0', async () => {
      fs.__setDownload(() => new Error('offline'));
      await expect(cache.getOrDownload(AUDIO_URL, { kind: 'audio', key: 'media-1', onProgress: jest.fn() })).rejects.toMatchObject({ status: 0 });
    });
  });
});
