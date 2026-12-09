import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAppLocale, type AppLocale } from './locales';

/** Cùng tên key với web (`aura:visitor:locale:v1`) để dễ đối chiếu khi debug. */
export const LOCALE_STORAGE_KEY = 'aura:visitor:locale:v1';

/** Ngôn ngữ khách đã chọn trước đó; chưa chọn, dữ liệu hỏng hoặc storage lỗi → `null`. */
export async function loadStoredLocale(): Promise<AppLocale | null> {
  try {
    const raw = await AsyncStorage.getItem(LOCALE_STORAGE_KEY);
    return isAppLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Lưu lựa chọn; lỗi ghi không chặn việc đổi ngôn ngữ trong phiên hiện tại. Trả `false` nếu lỗi. */
export async function saveStoredLocale(locale: AppLocale): Promise<boolean> {
  try {
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, locale);
    return true;
  } catch {
    return false;
  }
}
