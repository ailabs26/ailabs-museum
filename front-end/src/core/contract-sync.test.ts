import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_SCOPES } from '@/services/apiKeys.service';
import { LOCALES, OPTIONAL_CONTENT_LOCALES } from '@/services/translations.service';
import { PERMISSIONS } from './auth/permissions';

/** Hằng số chép tay ở FE phải khớp back-end; đọc thẳng mã nguồn BE để lệch là test đỏ. */
const backEnd = (path: string) => readFileSync(resolve(__dirname, '../../../back-end/src', path), 'utf8');
const stringsIn = (source: string, start: string, end: string) => {
  const from = source.indexOf(start);
  expect(from, `không thấy "${start}"`).toBeGreaterThanOrEqual(0);
  return [...source.slice(from, source.indexOf(end, from)).matchAll(/'([^']+)'/g)].map((match) => match[1]);
};

describe('Hằng số FE đồng bộ với BE', () => {
  it('mọi permission FE dùng đều tồn tại ở BE', () => {
    const codes = stringsIn(backEnd('common/constants/permissions.constant.ts'), 'export const PERMISSIONS', '} as const');
    expect(Object.values(PERMISSIONS).filter((code) => !codes.includes(code))).toEqual([]);
  });

  it('scope API key và danh sách ngôn ngữ trùng khớp', () => {
    expect(API_SCOPES.map((scope) => scope.value)).toEqual(stringsIn(backEnd('modules/partner-api-keys/constants/scopes.ts'), 'API_SCOPES = [', ']'));
    const locales = backEnd('modules/translations/constants/locales.ts');
    expect(LOCALES.map((locale) => locale.code)).toEqual(stringsIn(locales, 'SUPPORTED_LOCALES = [', ']'));
    expect([...OPTIONAL_CONTENT_LOCALES]).toEqual(stringsIn(locales, 'OPTIONAL_CONTENT_LOCALES = [', ']'));
  });
});
