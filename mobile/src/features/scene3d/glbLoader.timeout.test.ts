import { GlbLoadError, loadGlbModel } from './glbLoader';

const MB = 1024 * 1024;
const cache = { getBuffer: async () => null, putBuffer: async () => {}, remove: async () => {} };

/** Máy chủ không bao giờ trả xong; chỉ dừng khi app tự hủy. */
const hangingFetch = ((_url: string, init?: RequestInit) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  })) as typeof fetch;

function load(sizeBytes: number) {
  const sha = 'a'.repeat(64);
  const onError = jest.fn();
  void loadGlbModel({
    model: {
      id: '10000000-0000-4000-8000-000000000001', storageKey: 'models/a.glb', sizeBytes, checksumSha256: sha,
      url: `/rooms/demo/exhibits/10000000-0000-4000-8000-000000000001/model?version=${sha}`,
    },
    apiBaseUrl: 'https://api.example.test/api',
    cache: cache as never,
    fetchImpl: hangingFetch,
  }).catch(onError);
  return onError;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it.each([
  ['tệp nhỏ vẫn dừng sau 25 giây', 0.5 * MB, 25_000],
  ['tệp 10 MB được chờ đủ cho mạng yếu', 10 * MB, 102_400],
  ['tệp rất lớn không chờ quá 5 phút', 100 * MB, 300_000],
])('%s', async (_name, size, expected) => {
  const onError = load(size);
  await jest.advanceTimersByTimeAsync(expected - 1);
  expect(onError).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(onError).toHaveBeenCalledWith(expect.any(GlbLoadError));
  expect(onError.mock.calls[0][0]).toMatchObject({ category: 'timeout' });
});
