/**
 * Gập chữ cho tìm kiếm công khai: bỏ dấu tiếng Việt và vài chữ Latin có dấu hay gặp (é, ü, ç, ñ...), để khách gõ
 * "thap dong" vẫn ra "Thạp đồng" (issue #391).
 *
 * Một bảng ký tự cố định dùng chung cho cột generated `public_search_text` (qua `translate`, hàm IMMUTABLE của
 * Postgres) và cho từ khóa khách gõ, nên hai bên luôn gập giống nhau. Bảng có cả chữ hoa để không phụ thuộc locale
 * của database. Không đụng chữ Hàn, Nhật, Trung (vd dấu dakuten của tiếng Nhật giữ nguyên).
 */
const GROUPS: Record<string, string> = {
  a: 'àáạảãâầấậẩẫăằắặẳẵäå',
  e: 'èéẹẻẽêềếệểễë',
  i: 'ìíịỉĩîï',
  o: 'òóọỏõôồốộổỗơờớợởỡö',
  u: 'ùúụủũưừứựửữûü',
  y: 'ỳýỵỷỹÿ',
  d: 'đ',
  c: 'ç',
  n: 'ñ',
};

const PAIRS: [string, string][] = Object.entries(GROUPS).flatMap(([base, variants]) =>
  [...variants].flatMap((char): [string, string][] => [[char, base], [char.toUpperCase(), base]]));

/** Tham số `from`/`to` của `translate()` trong SQL; cùng độ dài, mỗi vị trí một ký tự. */
export const SEARCH_FOLD_FROM = PAIRS.map(([char]) => char).join('');
export const SEARCH_FOLD_TO = PAIRS.map(([, base]) => base).join('');

const FOLD = new Map(PAIRS);

/** Từ khóa khách gõ → cùng dạng với `public_search_text`: NFC, chữ thường, bỏ dấu theo bảng trên. */
export function foldSearchText(value: string): string {
  return [...value.normalize('NFC').toLowerCase()].map((char) => FOLD.get(char) ?? char).join('');
}
