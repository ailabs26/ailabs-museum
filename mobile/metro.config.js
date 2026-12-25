// Cấu hình Metro cho Three.js, @react-three/fiber/native và tài nguyên 3D (.glb/.gltf) — MOB-E6-01.
// getSentryExpoConfig = getDefaultConfig của Expo + mã định danh để Sentry khớp sourcemap (MOB-E13-01).
// Expo SDK 52 can drop unused exports when it sees ES imports across the production graph.
// Keep Fast Refresh on the default development transformer.
process.env.EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH = '1';
process.env.EXPO_UNSTABLE_TREE_SHAKING = '1';
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getSentryExpoConfig(__dirname);

const getTransformOptions = config.transformer.getTransformOptions;
config.transformer.getTransformOptions = async (entries, options, getDependencies) => {
  const defaults = await getTransformOptions(entries, options, getDependencies);
  if (options.dev) return defaults;
  return { ...defaults, transform: { ...defaults.transform, experimentalImportSupport: true } };
};

const extraSourceExts = ['cjs', 'mjs'];
const extraAssetExts = ['glb', 'gltf', 'bin'];

config.resolver = config.resolver ?? {};
config.resolver.sourceExts = Array.from(
  new Set([...(config.resolver.sourceExts ?? []), ...extraSourceExts]),
);
config.resolver.assetExts = Array.from(
  new Set([...(config.resolver.assetExts ?? []), ...extraAssetExts]),
);

// Phần chỉ dành cho web của Sentry, app không dùng (MOB-E11-03): quay màn hình và widget góp ý.
// Tùy chọn includeWebReplay của SDK 6.10 không có tác dụng vì so tên gói cũ `@sentry/replay`.
const SENTRY_WEB_ONLY = /^@sentry-internal\/(replay|replay-canvas|feedback)$/;
// Hai file này gọi `@sentry-internal/feedback` ngay khi nạp, nên phải bỏ cùng nó.
const SENTRY_FEEDBACK_ENTRY = /^\.\/feedback(Async|Sync)\.js$/;
const SENTRY_BROWSER_DIR = /[\\/]@sentry[\\/]browser[\\/]/;

const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Fiber's native FileLoader only needs Buffer.from(base64, 'base64'). Reuse Expo's
  // existing implementation instead of shipping a second polyfill with the 3D viewer.
  if (moduleName === 'buffer' && /[\\/]@react-three[\\/]fiber[\\/]/.test(context.originModulePath)) {
    return { type: 'sourceFile', filePath: require.resolve('buffer/') };
  }
  // Three's in-memory JS Draco decoder also ships a Node-only file reader.
  if ((moduleName === 'fs' || moduleName === 'path') &&
      /[\\/]draco[\\/]gltf[\\/]draco_decoder\.js$/.test(context.originModulePath)) {
    return { type: 'empty' };
  }
  if (
    SENTRY_WEB_ONLY.test(moduleName) ||
    (SENTRY_FEEDBACK_ENTRY.test(moduleName) && SENTRY_BROWSER_DIR.test(context.originModulePath))
  ) {
    return { type: 'empty' };
  }
  // @expo/metro-runtime nạp hai bản build của cùng một polyfill; bản chính đã export đủ các lớp của bản kia.
  const name = moduleName === 'web-streams-polyfill/ponyfill/es6' ? 'web-streams-polyfill' : moduleName;
  return (upstreamResolveRequest ?? context.resolveRequest)(context, name, platform);
};

module.exports = config;
