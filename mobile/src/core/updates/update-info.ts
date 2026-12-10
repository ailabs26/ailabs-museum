import * as Updates from 'expo-updates';

/**
 * Nhãn kỹ thuật của bản JS đang chạy, dùng để QA ghi evidence OTA (MOB-E1-07):
 * `preview · 0.1.0 · 1a2b3c4d`. Trả null khi OTA tắt hoặc đang chạy bundle nhúng sẵn trong build
 * (chưa nhận update nào) — lúc đó phiên bản build đã đủ để nhận diện.
 */
export function describeRunningUpdate(): string | null {
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) return null;
  return [Updates.channel, Updates.runtimeVersion, Updates.updateId.slice(0, 8)].filter(Boolean).join(' · ');
}
