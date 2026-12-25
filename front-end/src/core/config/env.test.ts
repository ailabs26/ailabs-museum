import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadEnv(values: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  vi.resetModules();
  return (await import('./env')).env;
}

describe('env', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    [undefined, 4], ['', 4], ['   ', 4], ['abc', 4], ['Infinity', 4],
    ['5', 5], [' 7.5 ', 7.5], ['2', 2], ['60', 60], ['0', 2], ['-3', 2], ['600', 60],
  ])('VITE_HOME_GALLERY_INTERVAL_SECONDS=%j → %d giây', async (raw, expected) => {
    const env = await loadEnv({ VITE_HOME_GALLERY_INTERVAL_SECONDS: raw });
    expect(env.homeGalleryIntervalSeconds).toBe(expected);
  });

  it('địa chỉ lấy từ biến môi trường; thiếu thì dùng máy dev, riêng trang khách để trống', async () => {
    expect(await loadEnv({
      VITE_API_BASE_URL: 'https://api.example.test/api', VITE_MEDIA_BASE_URL: 'https://api.example.test/media', VITE_PUBLIC_SITE_URL: 'https://example.test',
    })).toMatchObject({ apiBaseUrl: 'https://api.example.test/api', mediaBaseUrl: 'https://api.example.test/media', publicSiteUrl: 'https://example.test' });
    expect(await loadEnv({ VITE_API_BASE_URL: undefined, VITE_MEDIA_BASE_URL: undefined, VITE_PUBLIC_SITE_URL: undefined }))
      .toMatchObject({ apiBaseUrl: 'http://localhost:3001/api', mediaBaseUrl: 'http://localhost:3001/media', publicSiteUrl: '' });
  });
});
