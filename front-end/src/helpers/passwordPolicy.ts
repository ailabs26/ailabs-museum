/**
 * Bản phía FE của chính sách mật khẩu (back-end/src/common/security/password-policy.ts) để báo ngay khi gõ.
 * Back-end là chốt chặn thật. Hai danh sách mật khẩu phổ biến dưới đây phải giữ khớp với back-end;
 * `passwordPolicy.test.ts` đọc file back-end để kiểm điều đó.
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_BYTES = 72;

export interface PasswordContext {
  email?: string | null;
  displayName?: string | null;
}

export interface PasswordRule {
  id: 'length' | 'bytes' | 'letterDigit' | 'common' | 'personal';
  label: string;
  ok: boolean;
}

/** Từ gốc hay gặp: mật khẩu bỏ hết số/ký tự mà chỉ còn một trong các từ này (vd "Password2024!") là phổ biến. */
export const COMMON_WORDS = new Set([
  'password', 'passw', 'passwd', 'pass', 'admin', 'administrator', 'root', 'user', 'login', 'welcome', 'qwerty',
  'qwertyuiop', 'asdf', 'asdfgh', 'asdfghjkl', 'zxcvbn', 'abc', 'abcd', 'abcde', 'abcdef', 'abcdefg', 'abcdefgh',
  'iloveyou', 'letmein', 'monkey', 'dragon', 'master', 'secret', 'sunshine', 'princess', 'football', 'baseball',
  'superman', 'batman', 'trustno', 'changeme', 'default', 'test', 'testing', 'guest', 'hello', 'freedom', 'whatever',
  'matkhau', 'mk', 'anhyeuem', 'emyeuanh', 'yeuem', 'iloveu', 'vietnam', 'hanoi', 'saigon', 'baotang', 'aura',
  'auramuseum', 'museum', 'cms', 'qw', 'qwe', 'qwer', 'qwert',
]);

/** Chuỗi bàn phím / dãy hay gặp, so nguyên chuỗi (lowercase). */
export const COMMON_EXACT = new Set([
  '1q2w3e4r5t', '1q2w3e4r5t6y', '1qaz2wsx3edc', '1qaz2wsx', 'zaq12wsx', 'zaq1zaq1', 'qazwsx123', 'qwe123qwe123',
  'q1w2e3r4t5', 'q1w2e3r4t5y6', 'a1b2c3d4e5', 'a1b2c3d4e5f6', 'abc123abc123', 'abcd1234abcd', '1234qwer', '1234qwerasdf',
  'qwer1234qwer', 'asdf1234asdf', 'pass1234word',
]);

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** Cùng điều kiện với `password_common` ở back-end. */
function isCommon(password: string): boolean {
  const lower = fold(password);
  const letters = lower.replace(/[^\p{L}]/gu, '');
  return COMMON_EXACT.has(lower) || COMMON_WORDS.has(letters) || /^(.)\1*$/u.test(letters) || /^(.)\1+$/u.test(lower);
}

function containsPersonal(password: string, context: PasswordContext): boolean {
  const tokens = [context.email?.split('@')[0] ?? '', ...(context.displayName ?? '').split(/\s+/)]
    .map((token) => fold(token).replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((token) => token.length >= 3);
  const alnum = fold(password).replace(/[^\p{L}\p{N}]/gu, '');
  return tokens.some((token) => alnum.includes(token));
}

export function passwordRules(password: string, context: PasswordContext = {}): PasswordRule[] {
  return [
    { id: 'length', label: `Tối thiểu ${PASSWORD_MIN_LENGTH} ký tự`, ok: [...password].length >= PASSWORD_MIN_LENGTH },
    { id: 'bytes', label: 'Không quá 72 byte (khoảng 72 ký tự không dấu)', ok: new TextEncoder().encode(password).length <= PASSWORD_MAX_BYTES },
    { id: 'letterDigit', label: 'Có cả chữ và số', ok: /\p{L}/u.test(password) && /\p{N}/u.test(password) },
    { id: 'common', label: 'Không phải mật khẩu phổ biến', ok: !isCommon(password) },
    { id: 'personal', label: 'Không chứa email hoặc tên', ok: !containsPersonal(password, context) },
  ];
}

/** Lỗi đầu tiên cho form (null = đạt các quy tắc phía FE). */
export function passwordError(password: string, context: PasswordContext = {}): string | null {
  const failed = passwordRules(password, context).find((rule) => !rule.ok);
  if (!failed) return null;
  return {
    length: `Mật khẩu tối thiểu ${PASSWORD_MIN_LENGTH} ký tự`,
    bytes: `Mật khẩu quá dài (tối đa ${PASSWORD_MAX_BYTES} byte)`,
    letterDigit: 'Mật khẩu phải có cả chữ và số',
    common: 'Mật khẩu quá phổ biến, dễ bị đoán',
    personal: 'Mật khẩu không được chứa email hoặc tên',
  }[failed.id];
}

/** Điểm 0–100 cho thanh đo: đạt quy tắc + thưởng độ dài và độ đa dạng ký tự. */
export function passwordScore(password: string, context: PasswordContext = {}): number {
  if (!password) return 0;
  const rules = passwordRules(password, context);
  if (rules.some((rule) => !rule.ok)) return Math.min(30, [...password].length * 3);
  const length = [...password].length;
  const variety = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u].filter((re) => re.test(password)).length;
  return Math.min(100, 40 + (length - PASSWORD_MIN_LENGTH) * 4 + variety * 8);
}
