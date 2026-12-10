import type { ExpoConfig, ConfigContext } from 'expo/config';

type AppEnv = 'development' | 'staging' | 'production';

function resolveAppEnv(value = 'development'): AppEnv {
  if (value === 'development' || value === 'staging' || value === 'production') return value;
  throw new Error('APP_ENV phải là development, staging hoặc production.');
}

const APP_ENV = resolveAppEnv(process.env.APP_ENV);

function resolveApiUrl(): string {
  const value = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!value) throw new Error(`Thiếu EXPO_PUBLIC_API_URL cho APP_ENV=${APP_ENV}.`);
  const url = new URL(value);
  if (url.protocol !== 'https:' && !(APP_ENV === 'development' && url.protocol === 'http:')) {
    throw new Error('API cần HTTPS. Môi trường development cũng hỗ trợ HTTP.');
  }
  if (url.username || url.password || url.search || url.hash || url.hostname.endsWith('.example')) {
    throw new Error('EXPO_PUBLIC_API_URL phải là URL gốc của API đã cấu hình.');
  }
  return value;
}

const NAME_SUFFIX: Record<AppEnv, string> = {
  development: ' (Dev)',
  staging: ' (Staging)',
  production: '',
};

const FLAG_ENV_PREFIX = 'EXPO_PUBLIC_FLAG_';

/** Gom `EXPO_PUBLIC_FLAG_*` thành `{ OFFLINE_PREFETCH: 'true' }`; `src/config/feature-flags.ts` diễn giải. */
function featureFlagOverrides(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(process.env)
      .filter((entry): entry is [string, string] => entry[0].startsWith(FLAG_ENV_PREFIX) && entry[1] !== undefined)
      .map(([key, value]) => [key.slice(FLAG_ENV_PREFIX.length), value]),
  );
}

/**
 * Plugin Sentry tải sourcemap lên lúc build release và làm build FAIL nếu thiếu cấu hình → chỉ bật khi có đủ
 * `SENTRY_ORG` + `SENTRY_PROJECT` (kèm `SENTRY_AUTH_TOKEN` ở EAS secret). SDK vẫn chạy khi không có plugin.
 */
function sentryPlugin(): [string, { organization: string; project: string }][] {
  const organization = process.env.SENTRY_ORG;
  const project = process.env.SENTRY_PROJECT;
  return organization && project ? [['@sentry/react-native/expo', { organization, project }]] : [];
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `Aura Museum${NAME_SUFFIX[APP_ENV]}`,
  slug: 'aura-museum-mobile',
  scheme: 'auramuseum',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    image: './assets/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#0F766E',
  },
  assetBundlePatterns: ['**/*'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.auramuseum.mobile',
  },
  android: {
    package: 'com.auramuseum.mobile',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0F766E',
    },
  },
  plugins: [
    'expo-router',
    [
      '@reactvision/react-viro',
      {
        android: {
          xRMode: ['AR'],
        },
        ios: {
          cameraUsagePermission:
            'Aura Museum cần quyền camera để đặt và quan sát hiện vật 3D trong không gian thực (AR).',
        },
      },
    ],
    ...sentryPlugin(),
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv: APP_ENV,
    apiUrl: resolveApiUrl(),
    // DSN Sentry đặt qua EAS secret; rỗng thì không khởi tạo Sentry (MOB-E13-01).
    sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
    featureFlagOverrides: featureFlagOverrides(),
    ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
  },
});
