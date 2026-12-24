import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMMON_EXACT, COMMON_WORDS, passwordError, passwordRules, passwordScore } from './passwordPolicy';

describe('passwordPolicy (FE)', () => {
  it('khớp quy tắc back-end: độ dài theo ký tự, 72 byte, chữ + số, không chứa email/tên (bỏ dấu)', () => {
    expect(passwordError('hoangth12')).toBe('Mật khẩu tối thiểu 10 ký tự');
    expect(passwordError('chicochuthoi')).toBe('Mật khẩu phải có cả chữ và số');
    expect(passwordError(`a1${'x'.repeat(71)}`)).toBe('Mật khẩu quá dài (tối đa 72 byte)');
    expect(passwordError('xyz-thang-77x', { displayName: 'Nguyễn Văn Thắng' })).toBe('Mật khẩu không được chứa email hoặc tên');
    expect(passwordError('hoa-binh-sen-7x', { email: 'thang@aura.local', displayName: 'Nguyễn Văn Thắng' })).toBeNull();
  });

  it('danh sách quy tắc trả trạng thái đạt/chưa đạt từng mục', () => {
    expect(passwordRules('abc').map((r) => [r.id, r.ok])).toEqual([
      ['length', false], ['bytes', true], ['letterDigit', false], ['common', false], ['personal', true],
    ]);
  });

  it('điểm: chưa đạt quy tắc ≤ 30; đạt thì tăng theo độ dài và độ đa dạng, tối đa 100', () => {
    expect(passwordScore('')).toBe(0);
    expect(passwordScore('abc1')).toBeLessThanOrEqual(30);
    const base = passwordScore('hoabinhsen7');
    expect(base).toBeGreaterThanOrEqual(40);
    expect(passwordScore('Hoa-Binh-Sen-Ven-Ho-7')).toBeGreaterThan(base);
    expect(passwordScore('Hoa-Binh-Sen-Ven-Ho-Tay-7!')).toBe(100);
    // Phần chữ chỉ là một chữ cái lặp lại: back-end coi là phổ biến, nên FE không được chấm cao.
    expect(passwordScore('Aa1!'.repeat(15))).toBeLessThanOrEqual(30);
  });

  it('mật khẩu phổ biến bị chặn ngay khi gõ và thanh đo không chấm Mạnh (issue #385)', () => {
    for (const password of ['Password2024!', 'matkhau123456', 'MậtKhẩu123456', '1q2w3e4r5t', 'aaaaaaaaaa1', 'x123456789']) {
      expect(passwordError(password), password).toBe('Mật khẩu quá phổ biến, dễ bị đoán');
      expect(passwordScore(password), password).toBeLessThanOrEqual(30);
    }
    expect(passwordError('hoa-binh-sen-7x')).toBeNull();
  });

  it('hai danh sách mật khẩu phổ biến khớp với back-end', () => {
    const source = readFileSync(new URL('../../../back-end/src/common/security/password-policy.ts', import.meta.url), 'utf8');
    const listOf = (name: string) => {
      const body = source.match(new RegExp(`const ${name} = new Set\\(\\[([\\s\\S]*?)\\]\\);`))?.[1] ?? '';
      return [...body.matchAll(/'([^']*)'/g)].map((match) => match[1]).sort();
    };
    expect(listOf('COMMON_WORDS')).toEqual([...COMMON_WORDS].sort());
    expect(listOf('COMMON_EXACT')).toEqual([...COMMON_EXACT].sort());
    expect(COMMON_WORDS.size).toBeGreaterThan(50);
  });
});
