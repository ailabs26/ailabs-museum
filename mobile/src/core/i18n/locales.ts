/**
 * 6 ngôn ngữ dùng chung với web (`front-end/src/services/translations.service.ts`) — MOB-E10-01.
 * `vi` là ngôn ngữ nguồn; chuỗi UI các ngôn ngữ lấy từ CMS (loại `ui`), thiếu thì dùng chữ dự phòng.
 */
export const LOCALES = [
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'zh', label: '中文' },
  { code: 'ko', label: '한국어' },
  { code: 'ja', label: '日本語' },
] as const;

export type AppLocale = (typeof LOCALES)[number]['code'];

export const SOURCE_LOCALE: AppLocale = 'vi';

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && LOCALES.some((locale) => locale.code === value);
}

/**
 * Ngôn ngữ đầu tiên của máy mà app hỗ trợ (`ko-KR` → `ko`, `zh-Hans-CN` → `zh`); không khớp thì
 * tiếng Việt. Cùng quy tắc `detectPublicLocale` của web.
 */
export function detectLocale(languages: readonly string[]): AppLocale {
  for (const language of languages) {
    const code = language.toLowerCase().split(/[-_]/)[0];
    if (isAppLocale(code)) return code;
  }
  return SOURCE_LOCALE;
}

/** Ngôn ngữ hệ điều hành qua Intl (Hermes hỗ trợ); lỗi thì trả mảng rỗng → tiếng Việt. */
export function readDeviceLanguages(): string[] {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    return locale ? [locale] : [];
  } catch {
    return [];
  }
}

export type TranslationParams = Record<string, string | number>;

/** Thay `{name}` bằng giá trị tương ứng; tham số không có thì giữ nguyên để dễ thấy khi thiếu. */
export function fillParams(text: string, params?: TranslationParams): string {
  return params
    ? text.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match))
    : text;
}
