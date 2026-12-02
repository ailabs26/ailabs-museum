import {
  detectLocale,
  fillParams,
  isAppLocale,
  LOCALES,
  readDeviceLanguages,
  SOURCE_LOCALE,
} from './locales';

it('hỗ trợ đúng 6 ngôn ngữ như web, tiếng Việt là nguồn', () => {
  expect(LOCALES.map((locale) => locale.code)).toEqual(['vi', 'en', 'fr', 'zh', 'ko', 'ja']);
  expect(SOURCE_LOCALE).toBe('vi');
  expect(isAppLocale('ja')).toBe(true);
  expect(isAppLocale('de')).toBe(false);
  expect(isAppLocale(undefined)).toBe(false);
});

it('nhận diện ngôn ngữ máy theo mã gốc và rơi về tiếng Việt', () => {
  expect(detectLocale(['ko-KR'])).toBe('ko');
  expect(detectLocale(['zh-Hans-CN'])).toBe('zh');
  expect(detectLocale(['en_US'])).toBe('en');
  expect(detectLocale(['de-DE', 'fr-CA'])).toBe('fr');
  expect(detectLocale(['de-DE'])).toBe('vi');
  expect(detectLocale([])).toBe('vi');
});

it('đọc ngôn ngữ máy qua Intl và không ném lỗi', () => {
  expect(Array.isArray(readDeviceLanguages())).toBe(true);
  const spy = jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
    throw new Error('no Intl');
  });
  expect(readDeviceLanguages()).toEqual([]);
  spy.mockRestore();
});

it('điền tham số {name} và giữ nguyên tham số thiếu', () => {
  expect(fillParams('Điểm {current} / {total}', { current: 1, total: 3 })).toBe('Điểm 1 / 3');
  expect(fillParams('Xin chào {name}', {})).toBe('Xin chào {name}');
  expect(fillParams('Không tham số')).toBe('Không tham số');
});
