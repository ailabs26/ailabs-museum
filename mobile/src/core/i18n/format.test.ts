import { formatDate, formatNumber, formatPercent, isRtlLocale, toBcp47 } from './format';

const date = new Date(Date.UTC(2026, 11, 2, 12));

it('ánh xạ locale app sang BCP 47', () => {
  expect(toBcp47('vi')).toBe('vi-VN');
  expect(toBcp47('zh')).toBe('zh-CN');
});

it('định dạng số theo dấu phân cách của từng ngôn ngữ', () => {
  expect(formatNumber(1234.5, 'en')).toBe('1,234.5');
  expect(formatNumber(1234.5, 'vi')).toBe('1.234,5');
  expect(formatNumber(NaN, 'en')).toBe('—');
  expect(formatPercent(0.42, 'en')).toBe('42%');
});

it('định dạng ngày theo locale và chặn ngày không hợp lệ', () => {
  expect(
    formatDate(date, 'en', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' }),
  ).toBe('December 2, 2026');
  expect(
    formatDate(date, 'ja', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' }),
  ).toBe('2026/12/2');
  expect(formatDate('not-a-date', 'vi')).toBe('—');
});

it('rơi về định dạng đơn giản khi Intl lỗi', () => {
  const spy = jest.spyOn(Intl, 'NumberFormat').mockImplementation(() => {
    throw new RangeError('no locale data');
  });
  expect(formatNumber(12, 'ko')).toBe('12');
  spy.mockRestore();
});

it('nhận diện ngôn ngữ RTL; 6 ngôn ngữ hiện tại đều LTR', () => {
  expect(['vi', 'en', 'fr', 'zh', 'ko', 'ja'].some(isRtlLocale)).toBe(false);
  expect(isRtlLocale('ar-EG')).toBe(true);
});
