import { http } from '@/core/api/http-client';

/**
 * Dịch vụ quản lý bản dịch đa ngôn ngữ song song cho CMS.
 *
 * Mỗi "chuỗi nguồn" (namespace) có một bản dịch cho từng ngôn ngữ đích. Tiếng Việt
 * là ngôn ngữ nguồn (`source`). Dữ liệu lưu ở backend (bảng `translations`) qua
 * các endpoint `/translations`.
 */

export interface LocaleMeta {
  code: string;
  label: string;
  /** Cờ emoji để nhận diện nhanh trong UI. */
  flag: string;
  /** Ngôn ngữ nguồn (không cần dịch, dùng làm gốc đối chiếu). */
  source?: boolean;
}

/** Danh sách ngôn ngữ hỗ trợ — vi là nguồn, còn lại là đích. */
export const LOCALES: readonly LocaleMeta[] = [
  { code: 'vi', label: 'Tiếng Việt', flag: '🇻🇳', source: true },
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'zh', label: '中文', flag: '🇨🇳' },
  { code: 'ko', label: '한국어', flag: '🇰🇷' },
  { code: 'ja', label: '日本語', flag: '🇯🇵' },
];

/** Ngôn ngữ không bắt buộc của nội dung hiện vật: thiếu thì khách thấy tiếng Việt. */
export const OPTIONAL_CONTENT_LOCALES = ['fr', 'zh', 'ko', 'ja'] as const;
export type OptionalContentLocale = (typeof OPTIONAL_CONTENT_LOCALES)[number];

export const SOURCE_LOCALE = 'vi';
export const TARGET_LOCALES = LOCALES.filter((locale) => !locale.source);

export type TranslationCategory = 'exhibit' | 'room' | 'ui' | 'audio';

export const CATEGORY_LABELS: Record<TranslationCategory, string> = {
  exhibit: 'Hiện vật',
  room: 'Phòng trưng bày',
  ui: 'Giao diện',
  audio: 'Thuyết minh',
};

export interface TranslationEntry {
  id: string;
  /** Khóa định danh ổn định, vd 'exhibit.trong-dong.name'. */
  namespace: string;
  /** Gợi ý ngữ cảnh cho người dịch. */
  context: string;
  category: TranslationCategory;
  /** Bản dịch theo mã ngôn ngữ; khóa 'vi' là nội dung nguồn. */
  values: Record<string, string>;
  updatedAt: string;
}

export interface UpsertTranslationInput {
  namespace: string;
  context: string;
  category: TranslationCategory;
  values: Record<string, string>;
}

export interface ListTranslationsParams {
  limit: number;
  /** `nextCursor` của trang trước; bỏ trống = trang đầu. */
  cursor?: string;
  category?: TranslationCategory;
  q?: string;
  /** Mã ngôn ngữ đích: chỉ lấy chuỗi chưa có bản dịch (rỗng) cho ngôn ngữ này. */
  missing?: string;
}

/** Một trang keyset: không có tổng số trang, chỉ có cursor sang trang sau (`null` = hết). */
export interface TranslationPage {
  items: TranslationEntry[];
  nextCursor: string | null;
}

/** Tiến độ dịch toàn bảng do BE tính: tổng số chuỗi và số chuỗi đã dịch theo ngôn ngữ đích. */
export interface TranslationStats {
  total: number;
  translated: Record<string, number>;
}

export const translationsService = {
  list(params: ListTranslationsParams): Promise<TranslationPage> {
    return http.get<TranslationPage>('/translations', { params });
  },

  stats(): Promise<TranslationStats> {
    return http.get<TranslationStats>('/translations/stats');
  },

  create(input: UpsertTranslationInput): Promise<TranslationEntry> {
    return http.post<TranslationEntry>('/translations', input);
  },

  /** Cập nhật bản dịch cho các ngôn ngữ của một mục. */
  updateValues(id: string, values: Record<string, string>): Promise<TranslationEntry> {
    return http.patch<TranslationEntry>(`/translations/${id}`, { values });
  },

  remove(id: string): Promise<void> {
    return http.delete<void>(`/translations/${id}`);
  },
};
