import AsyncStorage from '@react-native-async-storage/async-storage';
import { LOCALE_STORAGE_KEY, loadStoredLocale, saveStoredLocale } from './locale-storage';

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('lưu và đọc lại ngôn ngữ đã chọn', async () => {
  await expect(loadStoredLocale()).resolves.toBeNull();
  await expect(saveStoredLocale('ko')).resolves.toBe(true);
  await expect(loadStoredLocale()).resolves.toBe('ko');
});

it('bỏ qua giá trị không hợp lệ trong storage', async () => {
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'de');
  await expect(loadStoredLocale()).resolves.toBeNull();
});

it('không ném lỗi khi storage hỏng', async () => {
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
  await expect(loadStoredLocale()).resolves.toBeNull();
  await expect(saveStoredLocale('en')).resolves.toBe(false);
});
