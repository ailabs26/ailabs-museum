import { describe, expect, it } from 'vitest';
import { TARGET_LOCALES } from '@/services/translations.service';
import en from './ui-strings/en.json';
import fr from './ui-strings/fr.json';
import ja from './ui-strings/ja.json';
import ko from './ui-strings/ko.json';
import zh from './ui-strings/zh.json';

const DICTIONARIES: Record<string, Record<string, string>> = { en, fr, ja, ko, zh };
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe('Từ điển giao diện dựng sẵn', () => {
  it('có đủ một từ điển cho mỗi ngôn ngữ đích', () => {
    expect(Object.keys(DICTIONARIES).sort()).toEqual(TARGET_LOCALES.map((locale) => locale.code).sort());
  });

  it.each(Object.keys(DICTIONARIES))('%s: cùng bộ khóa với tiếng Anh, không có chuỗi trống', (locale) => {
    const dictionary = DICTIONARIES[locale];
    expect(Object.keys(dictionary).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(dictionary).filter((key) => !dictionary[key].trim())).toEqual([]);
  });

  it.each(Object.keys(DICTIONARIES).filter((locale) => locale !== 'en'))('%s: giữ đúng các tham số {…} của từng câu', (locale) => {
    const source: Record<string, string> = en;
    const wrong = Object.keys(source).filter((key) =>
      placeholders(DICTIONARIES[locale][key] ?? '').join() !== placeholders(source[key]).join());
    expect(wrong).toEqual([]);
  });
});
