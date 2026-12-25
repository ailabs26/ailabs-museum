import type { ExpoConfig, ConfigContext } from 'expo/config';

/**
 * App config động theo môi trường (E1-04).
 * Chọn env qua biến `APP_ENV` (development | staging | production).
 * API base URL đọc từ `EXPO_PUBLIC_API_URL` ở MỌI môi trường: local đặt trong `.env` (xem `.env.example`),
 * build/update EAS đặt qua EAS environment variables. Không có URL mặc định trong code để build staging/production
 * không vô tình trỏ vào domain giả hoặc sai môi trường.
 */
type AppEnv = 'development' | 'staging' | 'production';

const APP_ENVS: readonly AppEnv[] = ['development', 'staging', 'production'];

function resolveAppEnv(): AppEnv {
  const value = process.env.APP_ENV ?? 'development';
  if (!APP_ENVS.includes(value as AppEnv)) {
    throw new Error(`APP_ENV không hợp lệ: "${value}". Dùng một trong: ${APP_ENVS.join(', ')}.`);
  }
  return value as AppEnv;
}

const APP_ENV = resolveAppEnv();
const is2dSmokeBuild = APP_ENV === 'development' && process.env.MAESTRO_2D_SMOKE === '1';

// Viro 2.43 supports a narrower set of CPU architectures than the CI virtual devices.
const viroPlugins: NonNullable<ExpoConfig['plugins']> = is2dSmokeBuild ? [] : [
  [
    '@reactvision/react-viro',
    {
      android: { xRMode: ['AR'] },
      ios: {
        cameraUsagePermission:
          'Aura Museum cần quyền camera để đặt và quan sát hiện vật 3D trong không gian thực (AR).',
      },
    },
  ],
];

function resolveApiUrl(): string {
  // Đọc qua biến `env`: babel-preset-expo inline `process.env.EXPO_PUBLIC_*` khi transform (Jest).
  const { env } = process;
  const url = env.EXPO_PUBLIC_API_URL?.trim();
  if (!url) {
    throw new Error(
      `Thiếu EXPO_PUBLIC_API_URL cho APP_ENV=${APP_ENV}. Local: sao chép .env.example thành .env; ` +
        'EAS: đặt biến trong EAS environment variables của môi trường tương ứng.',
    );
  }
  if (APP_ENV !== 'development' && !url.startsWith('https://')) {
    throw new Error(`EXPO_PUBLIC_API_URL cho APP_ENV=${APP_ENV} phải dùng https:// (nhận: ${url}).`);
  }
  return url;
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

/**
 * EAS project gắn qua biến môi trường (projectId không phải secret nhưng khác nhau giữa tài khoản/fork).
 * `EAS_PROJECT_ID` lấy từ `npx eas init`/expo.dev; thiếu thì bỏ trống để `eas` CLI hỏi khi build.
 */
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID?.trim();
const EAS_OWNER = process.env.EAS_OWNER?.trim();

/**
 * EAS Update (MOB-E1-07). Runtime theo `version` (policy appVersion): bản OTA chỉ đến build cùng version,
 * đổi native (thêm module, nâng SDK) thì PHẢI tăng `version` để update JS cũ không chạy trên native mới.
 * Kênh do build profile trong eas.json quyết định (preview/production). Chỉ bật khi có EAS project.
 */
function updatesConfig(): Pick<ExpoConfig, 'runtimeVersion' | 'updates'> {
  if (!EAS_PROJECT_ID) return { updates: { enabled: false } };
  return {
    runtimeVersion: { policy: 'appVersion' },
    updates: {
      url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
      checkAutomatically: 'ON_LOAD',
      // Không chặn khởi động chờ mạng: update tải nền, áp dụng ở lần mở sau.
      fallbackToCacheTimeout: 0,
    },
  };
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `Aura Museum${NAME_SUFFIX[APP_ENV]}`,
  slug: 'aura-museum-mobile',
  ...(EAS_OWNER ? { owner: EAS_OWNER } : {}),
  scheme: 'auramuseum',
  version: '0.3.0',
  ...updatesConfig(),
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    image: './assets/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#0B0907',
  },
  assetBundlePatterns: ['**/*'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.auramuseum.mobile',
    infoPlist: {
      // Chỉ dùng HTTPS/mã hóa chuẩn của hệ điều hành → miễn khai báo xuất khẩu, TestFlight không hỏi mỗi lần upload.
      ITSAppUsesNonExemptEncryption: false,
    },
    // Privacy manifest (bắt buộc khi submit App Store): lý do dùng API nhạy cảm của RN/AsyncStorage và dữ liệu
    // gửi đi. Không tracking; crash (Sentry, không PII), nội dung khách gửi (báo cáo,
    // bình luận, câu hỏi cho trợ lý) kèm tên hiển thị khi bình luận, mã khách ngẫu nhiên khi tim/bình luận, và
    // email khi đăng ký bản tin.
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
      ],
      NSPrivacyCollectedDataTypes: [
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeCrashData',
          NSPrivacyCollectedDataTypeLinked: false,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherUserContent',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeName',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeUserID',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeEmailAddress',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeDeveloperAdvertising'],
        },
      ],
    },
  },
  android: {
    package: 'com.auramuseum.mobile',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0B0907',
    },
    // expo-av tự merge RECORD_AUDIO vào manifest; app chỉ phát audio nên chặn để khớp khai báo Data safety.
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
  },
  plugins: [
    'expo-router',
    ...viroPlugins,
    // Quét mã QR hiện vật (Phase 6). Đặt sau Viro để lời xin quyền camera nêu đủ cả QR lẫn AR.
    ['expo-camera', {
      cameraPermission:
        'Aura Museum cần quyền camera để quét mã QR hiện vật và đặt hiện vật 3D trong không gian thực (AR).',
      recordAudioAndroid: false,
    }],
    // Cảm biến xoay cho chế độ VR (kính lắp điện thoại).
    ['expo-sensors', {
      motionPermission: 'Aura Museum dùng cảm biến chuyển động để hướng nhìn trong VR xoay theo đầu bạn.',
    }],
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
    ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
  },
});
