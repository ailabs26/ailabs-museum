import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Đọc file thay vì `import` JSON: Playwright nạp test dạng ESM, import JSON phải kèm `with { type: 'json' }`.
const DICTIONARIES: Record<string, Record<string, string>> = Object.fromEntries(['en', 'fr', 'zh', 'ko', 'ja'].map((locale) =>
  [locale, JSON.parse(readFileSync(resolve(process.cwd(), 'src/core/i18n/ui-strings', `${locale}.json`), 'utf8'))]));

/**
 * Chữ giao diện khách thấy khi CMS không có key: bản trong từ điển dựng sẵn (sinh từ seed) của ngôn ngữ đó, tiếng Việt
 * thì là câu dự phòng. Dùng thay cho việc chép tay bản dịch vào test.
 */
export function uiText(locale: string, key: string, vi: string): string {
  if (locale === 'vi') return vi;
  const text = DICTIONARIES[locale]?.[key];
  if (!text) throw new Error(`Từ điển ${locale} thiếu ${key}`);
  return text;
}

/** Nhãn ô chọn ngôn ngữ ở mọi ngôn ngữ: nhãn đổi theo ngôn ngữ vừa chọn, nên tìm ô này bằng nhãn cố định sẽ trượt. */
export const LANGUAGE_LABEL = new RegExp(`^(${['Ngôn ngữ', ...Object.values(DICTIONARIES).map(d => d['ui.language.label'])].join('|')})$`);
