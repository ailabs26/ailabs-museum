import { formatDate, formatNumber, formatPercent, isRtlLocale, toBcp47 } from './format';

const date = new Date(Date.UTC(2026, 11, 2, 12));

afterEach(() => jest.restoreAllMocks());

it.each([
  ['vi', 'vi-VN', '1.234,5', '42%', '2 tháng 12, 2026'],
  ['en', 'en-US', '1,234.5', '42%', 'December 2, 2026'],
  ['fr', 'fr-FR', '1\u202f234,5', '42\u00a0%', '2 décembre 2026'],
  ['zh', 'zh-CN', '1,234.5', '42%', '2026年12月2日'],
  ['ko', 'ko-KR', '1,234.5', '42%', '2026년 12월 2일'],
  ['ja', 'ja-JP', '1,234.5', '42%', '2026年12月2日'],
] as const)('formats numbers, percentages and dates in %s', (locale, tag, number, percent, day) => {
  expect(toBcp47(locale)).toBe(tag);
  expect(formatNumber(1234.5, locale)).toBe(number);
  expect(formatPercent(0.42, locale)).toBe(percent);
  expect(formatDate(date, locale, {
    timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric',
  })).toBe(day);
  expect(isRtlLocale(locale)).toBe(false);
});

it('uses a dash for invalid numbers, ratios and dates', () => {
  expect(formatNumber(NaN, 'en')).toBe('—');
  expect(formatPercent(Infinity, 'en')).toBe('—');
  expect(formatDate('not-a-date', 'vi')).toBe('—');
});

it('rơi về định dạng đơn giản khi Intl lỗi', () => {
  jest.spyOn(Intl, 'NumberFormat').mockImplementation(() => {
    throw new RangeError('no locale data');
  });
  jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
    throw new RangeError('no locale data');
  });
  expect(formatNumber(12, 'ko')).toBe('12');
  expect(formatPercent(2, 'ko')).toBe('200%');
  expect(formatDate(date, 'ko')).toBe('2026-12-02');
});

it('nhận diện ngôn ngữ RTL', () => {
  expect(isRtlLocale('ar-EG')).toBe(true);
});
