
import { formatNumber } from '@/core/i18n/format';
import type { AppLocale } from '@/core/i18n/locales';

export function formatStorageBytes(bytes: number, locale: AppLocale): string {
  if (bytes < 1024) return `${formatNumber(bytes, locale)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${formatNumber(kb, locale, { maximumFractionDigits: 0 })} KB`;
  return `${formatNumber(kb / 1024, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
}
