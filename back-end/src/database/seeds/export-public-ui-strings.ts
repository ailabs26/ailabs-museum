import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TARGET_LOCALES, type TargetLocale } from '../../modules/translations/constants/locales';
import { PUBLIC_UI_STRINGS, type PublicUiString } from './public-ui-strings';

/** Nơi web đọc từ điển dựng sẵn (front-end/src/core/i18n/ui-strings/<ngôn ngữ>.json). */
export const FRONT_END_DICTIONARY_DIR = join(__dirname, '../../../../front-end/src/core/i18n/ui-strings');

/**
 * Từ điển chuỗi giao diện theo ngôn ngữ đích, sinh từ seed. Web dùng khi chuỗi CMS chưa tải xong, không tải được
 * hoặc DB chưa chạy seed, thay cho câu tiếng Việt viết trong code. Không có bản tiếng Việt: câu dự phòng trong
 * `t(key, 'câu tiếng Việt')` đã là bản Việt (test seed kiểm khớp).
 */
export function publicUiDictionaries(
  strings: readonly PublicUiString[] = PUBLIC_UI_STRINGS,
): Record<TargetLocale, Record<string, string>> {
  // So sánh mã ký tự (không theo ICU của máy) để file sinh ra giống nhau ở mọi nơi.
  const sorted = [...strings].sort((left, right) => (left.namespace < right.namespace ? -1 : 1));
  return Object.fromEntries(TARGET_LOCALES.map((locale) => [
    locale,
    Object.fromEntries(sorted.map((item) => [item.namespace, item.values[locale]])),
  ])) as Record<TargetLocale, Record<string, string>>;
}

export function dictionaryJson(dictionary: Record<string, string>): string {
  return `${JSON.stringify(dictionary, null, 2)}\n`;
}

/** Chạy sau mỗi lần sửa chuỗi giao diện trong seed: `npm run i18n:export` (ở back-end). */
if (require.main === module) {
  mkdirSync(FRONT_END_DICTIONARY_DIR, { recursive: true });
  for (const [locale, dictionary] of Object.entries(publicUiDictionaries())) {
    writeFileSync(join(FRONT_END_DICTIONARY_DIR, `${locale}.json`), dictionaryJson(dictionary));
  }
  console.log(`Đã sinh từ điển ${TARGET_LOCALES.join(', ')} (${PUBLIC_UI_STRINGS.length} chuỗi) vào front-end.`);
}
