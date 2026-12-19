
import { formatStorageBytes } from './formatStorageBytes';

it('formats 1024-based units using the current locale', () => {
  expect(formatStorageBytes(0, 'vi')).toBe('0 B');
  expect(formatStorageBytes(1023, 'en')).toBe('1,023 B');
  expect(formatStorageBytes(2048, 'en')).toBe('2 KB');
  expect(formatStorageBytes(1024 ** 2 * 1.5, 'vi')).toBe('1,5 MB');
  expect(formatStorageBytes(1024 ** 2 * 4, 'en')).toBe('4.0 MB');
});
