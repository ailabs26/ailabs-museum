import type { AppLocale } from './locales';

/**
 * Định dạng số/ngày theo ngôn ngữ app (MOB-E10-03). Dùng Intl của Hermes; thiết bị thiếu dữ liệu
 * Intl thì rơi về định dạng đơn giản thay vì crash.
 */
const BCP47: Record<AppLocale, string> = {
  vi: 'vi-VN',
  en: 'en-US',
  fr: 'fr-FR',
  zh: 'zh-CN',
  ko: 'ko-KR',
  ja: 'ja-JP',
};

/** Mã ngôn ngữ đầy đủ cho Intl và `accessibilityLanguage`. */
export function toBcp47(locale: AppLocale): string {
  return BCP47[locale];
}

/** Ngôn ngữ viết phải-sang-trái. 6 ngôn ngữ hiện tại đều LTR; giữ hàm để thêm ar/he sau này. */
const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur']);
export function isRtlLocale(locale: string): boolean {
  return RTL_LANGUAGES.has(locale.toLowerCase().split(/[-_]/)[0] ?? '');
}

export function formatNumber(
  value: number,
  locale: AppLocale,
  options?: Intl.NumberFormatOptions,
): string {
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat(toBcp47(locale), options).format(value);
  } catch {
    return String(value);
  }
}

export function formatPercent(ratio: number, locale: AppLocale): string {
  if (!Number.isFinite(ratio)) return '—';
  try {
    return new Intl.NumberFormat(toBcp47(locale), {
      style: 'percent',
      maximumFractionDigits: 0,
    }).format(ratio);
  } catch {
    return `${Math.round(ratio * 100)}%`;
  }
}

export function formatDate(
  value: Date | string | number,
  locale: AppLocale,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(toBcp47(locale), options).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
