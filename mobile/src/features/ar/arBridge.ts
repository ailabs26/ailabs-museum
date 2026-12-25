import type { ComponentType } from 'react';

/**
 * Cầu nối tải lười `@reactvision/react-viro` (MOB-E9-01).
 * Giúp mọi màn hình vẫn đóng gói và chạy an toàn trên Expo Go, Simulator và Jest mà không crash
 * khi thiếu binary native ViroKit / ARCore.
 */
export type ArTrackingQuality = 'initializing' | 'normal' | 'limited' | 'unavailable';

/** Tình trạng nhận diện không gian; câu chữ cho khách nằm ở `arMessages.ts`. */
export type ArTrackingHint = 'stable' | 'slow-down' | 'low-detail' | 'calibrating' | 'no-camera' | 'starting' | 'scanning';

export interface ViroRuntimeComponents {
  ViroARSceneNavigator: ComponentType<Record<string, unknown>>;
  ViroARScene: ComponentType<Record<string, unknown>>;
  ViroARPlaneSelector: ComponentType<Record<string, unknown>>;
  ViroNode: ComponentType<Record<string, unknown>>;
  ViroBox: ComponentType<Record<string, unknown>>;
  ViroSphere: ComponentType<Record<string, unknown>>;
  Viro3DObject: ComponentType<Record<string, unknown>>;
  ViroText: ComponentType<Record<string, unknown>>;
  ViroAmbientLight: ComponentType<Record<string, unknown>>;
  ViroDirectionalLight: ComponentType<Record<string, unknown>>;
  ViroMaterials?: {
    createMaterials: (materials: Record<string, Record<string, unknown>>) => void;
  };
}

/** Ánh xạ mã trạng thái tracking của ARKit/ARCore (ViroTrackingStateConstants) sang trạng thái UI. */
export function mapViroTrackingState(state: number, reason?: number): {
  quality: ArTrackingQuality;
  hint: ArTrackingHint;
} {
  // Theo chuẩn ViroTrackingStateConstants: 1 = UNAVAILABLE, 2 = LIMITED, 3 = NORMAL.
  if (state === 3) {
    return { quality: 'normal', hint: 'stable' };
  }
  if (state === 2) {
    return { quality: 'limited', hint: reason === 2 ? 'slow-down' : reason === 3 ? 'low-detail' : 'calibrating' };
  }
  if (state === 1) {
    return { quality: 'unavailable', hint: 'no-camera' };
  }
  return { quality: 'initializing', hint: 'starting' };
}

/** Tải động `@reactvision/react-viro` và trả `null` nếu runtime không khả dụng. */
export function loadViroRuntime(): ViroRuntimeComponents | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@reactvision/react-viro') as Partial<ViroRuntimeComponents>;
    if (!mod.ViroARSceneNavigator || !mod.ViroARScene) {
      return null;
    }
    return mod as ViroRuntimeComponents;
  } catch {
    return null;
  }
}
