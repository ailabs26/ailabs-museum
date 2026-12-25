import type { DeviceRotation } from './vrHeadPose';

interface MotionModule {
  isAvailableAsync(): Promise<boolean>;
  setUpdateInterval(ms: number): void;
  addListener(listener: (sample: { rotation?: DeviceRotation | null }) => void): { remove(): void };
}

/** Nạp muộn: bản cài cũ hơn 0.3.0 chưa có native module này, và import ở đầu file sẽ làm sập cả phòng 3D. */
function loadMotionModule(): MotionModule | null {
  try {
    return (require('expo-sensors') as { DeviceMotion: MotionModule }).DeviceMotion;
  } catch {
    return null;
  }
}

/**
 * Nghe góc xoay của máy. Trả hàm dừng ngay lập tức; máy không có con quay hồi chuyển (hoặc giả lập) thì
 * `onRotation` không bao giờ được gọi và VR tiếp tục ở chế độ kéo ngón tay.
 */
export function watchDeviceRotation(onRotation: (rotation: DeviceRotation) => void): () => void {
  const motion = loadMotionModule();
  let stopped = false;
  let subscription: { remove(): void } | undefined;
  if (motion) {
    motion.isAvailableAsync().then((available) => {
      if (!available || stopped) return;
      motion.setUpdateInterval(16);
      subscription = motion.addListener(({ rotation }) => {
        if (rotation) onRotation(rotation);
      });
    }).catch(() => {});
  }
  return () => {
    stopped = true;
    subscription?.remove();
  };
}
