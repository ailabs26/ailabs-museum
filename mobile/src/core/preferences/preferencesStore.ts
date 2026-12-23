import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

/** Chế độ chất lượng 3D mặc định (cùng giá trị với `QualityMode` của scene3d). */
export type QualityPreference = 'auto' | 'high' | 'balanced' | 'low';

export interface VisitorPreferences {
  /** Rung nhẹ khi chọn hiện vật/hotspot (vẫn tắt khi hệ thống bật Giảm chuyển động). */
  haptics: boolean;
  /** Chất lượng 3D khi mở phòng; khách vẫn đổi được trong phòng cho phiên hiện tại. */
  quality: QualityPreference;
}

export const PREFERENCES_STORAGE_KEY = 'aura:visitor:preferences:v1';
export const DEFAULT_PREFERENCES: VisitorPreferences = { haptics: true, quality: 'auto' };
const QUALITIES: readonly QualityPreference[] = ['auto', 'high', 'balanced', 'low'];

let current: VisitorPreferences = DEFAULT_PREFERENCES;
let hydration: Promise<void> | null = null;
let touched = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function sanitize(value: unknown): VisitorPreferences {
  const input = typeof value === 'object' && value ? value as Partial<Record<keyof VisitorPreferences, unknown>> : {};
  return {
    haptics: typeof input.haptics === 'boolean' ? input.haptics : DEFAULT_PREFERENCES.haptics,
    quality: QUALITIES.includes(input.quality as QualityPreference)
      ? input.quality as QualityPreference : DEFAULT_PREFERENCES.quality,
  };
}

/** Tùy chọn hiện tại (đồng bộ) cho code ngoài React như `haptics.ts`. */
export function getPreferences(): VisitorPreferences {
  return current;
}

export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Đọc tùy chọn đã lưu một lần; lựa chọn khách vừa đổi trước khi đọc xong được giữ nguyên. */
export function hydratePreferences(): Promise<void> {
  hydration ??= (async () => {
    try {
      const raw = await AsyncStorage.getItem(PREFERENCES_STORAGE_KEY);
      if (!raw || touched) return;
      current = sanitize(JSON.parse(raw));
      emit();
    } catch {
      // Dữ liệu hỏng / storage lỗi: giữ mặc định.
    }
  })();
  return hydration;
}

export function setPreference<K extends keyof VisitorPreferences>(key: K, value: VisitorPreferences[K]): void {
  touched = true;
  current = { ...current, [key]: value };
  emit();
  void AsyncStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(current)).catch(() => undefined);
}

/** Hook cho màn Cài đặt / phòng 3D: tự đọc dữ liệu đã lưu khi mount lần đầu. */
export function usePreferences(): VisitorPreferences {
  useEffect(() => {
    void hydratePreferences();
  }, []);
  return useSyncExternalStore(subscribePreferences, getPreferences, getPreferences);
}

/** Chỉ dùng trong test: trả kho về mặc định và cho phép đọc lại storage. */
export function resetPreferencesForTests(): void {
  current = DEFAULT_PREFERENCES;
  hydration = null;
  touched = false;
  emit();
}
