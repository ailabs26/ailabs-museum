import type { ExpoConfig } from 'expo/config';

const ORIGINAL_ENV = process.env;

/** Nạp lại app.config.ts với bộ biến môi trường cho trước (config đọc env lúc import). */
function loadConfig(env: Record<string, string | undefined>): ExpoConfig {
  process.env = { ...ORIGINAL_ENV, APP_ENV: undefined, EXPO_PUBLIC_API_URL: undefined, EAS_PROJECT_ID: undefined, EAS_OWNER: undefined, ...env };
  let config!: ExpoConfig;
  jest.isolateModules(() => {
    const factory = require('../../app.config').default as (ctx: { config: Partial<ExpoConfig> }) => ExpoConfig;
    config = factory({ config: {} });
  });
  return config;
}

afterEach(() => {
  process.env = ORIGINAL_ENV;
});

describe('app.config', () => {
  it('đọc API URL từ biến môi trường', () => {
    const config = loadConfig({ APP_ENV: 'staging', EXPO_PUBLIC_API_URL: 'https://staging.museum.test/api' });
    expect(config.extra?.apiUrl).toBe('https://staging.museum.test/api');
    expect(config.name).toBe('Aura Museum (Staging)');
  });

  it('báo lỗi khi build staging/production thiếu API URL thay vì dùng URL giả', () => {
    expect(() => loadConfig({ APP_ENV: 'production' })).toThrow(/Thiếu EXPO_PUBLIC_API_URL/);
  });

  it('bắt buộc https ngoài development', () => {
    expect(() => loadConfig({ APP_ENV: 'production', EXPO_PUBLIC_API_URL: 'http://10.0.2.2:3001/api' })).toThrow(/https/);
    expect(loadConfig({ EXPO_PUBLIC_API_URL: 'http://10.0.2.2:3001/api' }).extra?.apiUrl).toBe('http://10.0.2.2:3001/api');
  });

  it('khai báo lý do dùng cảm biến chuyển động cho VR', () => {
    const config = loadConfig({ EXPO_PUBLIC_API_URL: 'https://api.test' });
    const plugin = config.plugins?.find((item) => Array.isArray(item) && item[0] === 'expo-sensors');
    expect(plugin?.[1]).toMatchObject({ motionPermission: expect.stringContaining('VR') });
  });

  it('từ chối APP_ENV lạ', () => {
    expect(() => loadConfig({ APP_ENV: 'prod', EXPO_PUBLIC_API_URL: 'https://x.test/api' })).toThrow(/APP_ENV không hợp lệ/);
  });

  it.each([
    ['development', undefined, true],
    ['development', '1', false],
    ['staging', '1', true],
  ] as const)('cấu hình Viro với APP_ENV=%s, MAESTRO_2D_SMOKE=%s', (appEnv, smoke, expected) => {
    const config = loadConfig({ APP_ENV: appEnv, MAESTRO_2D_SMOKE: smoke, EXPO_PUBLIC_API_URL: 'https://api.test' });
    const linksViro = config.plugins?.some((plugin) => Array.isArray(plugin) && plugin[0] === '@reactvision/react-viro');
    expect(linksViro).toBe(expected);
  });
});

describe('app.config EAS', () => {
  it('gắn projectId/owner khi có biến môi trường', () => {
    const config = loadConfig({ EXPO_PUBLIC_API_URL: 'http://localhost:3001/api', EAS_PROJECT_ID: 'abc-123', EAS_OWNER: 'ailabs26' });
    expect(config.extra?.eas).toEqual({ projectId: 'abc-123' });
    expect(config.owner).toBe('ailabs26');
  });

  it('bỏ trống khi chưa cấu hình EAS', () => {
    const config = loadConfig({ EXPO_PUBLIC_API_URL: 'http://localhost:3001/api' });
    expect(config.extra?.eas).toBeUndefined();
    expect(config.owner).toBeUndefined();
  });
});

describe('app.config EAS Update', () => {
  it('bật OTA theo EAS project với runtime appVersion, không chặn khởi động', () => {
    const config = loadConfig({ EXPO_PUBLIC_API_URL: 'http://localhost:3001/api', EAS_PROJECT_ID: 'abc-123' });
    expect(config.runtimeVersion).toEqual({ policy: 'appVersion' });
    expect(config.updates).toMatchObject({ url: 'https://u.expo.dev/abc-123', fallbackToCacheTimeout: 0 });
  });

  it('tắt OTA khi chưa có EAS project', () => {
    const config = loadConfig({ EXPO_PUBLIC_API_URL: 'http://localhost:3001/api' });
    expect(config.updates).toEqual({ enabled: false });
    expect(config.runtimeVersion).toBeUndefined();
  });
});

describe('app.config release', () => {
  const config = () => loadConfig({ APP_ENV: 'production', EXPO_PUBLIC_API_URL: 'https://api.museum.test/api' });

  it('khai báo privacy manifest không tracking và miễn mã hóa', () => {
    expect(config().ios?.privacyManifests?.NSPrivacyTracking).toBe(false);
    expect(config().ios?.infoPlist?.ITSAppUsesNonExemptEncryption).toBe(false);
  });

  it('chặn quyền ghi âm không dùng tới trên Android', () => {
    expect(config().android?.blockedPermissions).toContain('android.permission.RECORD_AUDIO');
  });
});
