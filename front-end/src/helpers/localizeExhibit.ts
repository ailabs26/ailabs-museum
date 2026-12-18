type LocalizedCopy = { name: string | null; description: string | null; transcript?: string | null };
type HotspotCopy = { label: string | null; body: string | null };

interface LocalizableExhibit {
  name: string;
  description: string;
  i18n?: Partial<Record<string, LocalizedCopy>>;
  hotspots?: readonly { label: string; body: string; i18n?: Partial<Record<string, HotspotCopy>> }[];
}

/**
 * Tên, mô tả, hotspot theo ngôn ngữ, lấy từ revision đã xuất bản (đã qua kiểm duyệt). Bản dịch trống thì giữ nội dung
 * gốc, tức tiếng Việt rồi tiếng Anh.
 */
export function localizeExhibit<T extends LocalizableExhibit>(exhibit: T, locale: string): T {
  const copy = exhibit.i18n?.[locale];
  // Không có gì để thay thì trả đúng object cũ, để memo và cảnh 3D không phải dựng lại.
  if (locale === 'vi' || (!copy && !exhibit.hotspots?.some((hotspot) => hotspot.i18n?.[locale]))) return exhibit;
  const hotspots = exhibit.hotspots?.map((hotspot) => {
    const text = hotspot.i18n?.[locale];
    return text ? { ...hotspot, label: text.label || hotspot.label, body: text.body || hotspot.body } : hotspot;
  });
  return {
    ...exhibit,
    name: copy?.name || exhibit.name,
    description: copy?.description || exhibit.description,
    ...(hotspots ? { hotspots } : {}),
  };
}

export type AudioTrackLocale = 'vi' | 'en';
export type AudioTrackMap<T = unknown> = { vi: T | null; en: T | null };

function hasAudioUrl(track: unknown): boolean {
  if (!track || typeof track !== 'object') return false;
  if ('audio' in track) {
    const media = (track as { audio?: { url?: string | null } | null }).audio;
    return typeof media?.url === 'string' ? media.url.trim().length > 0 : Boolean(media);
  }
  return true;
}

/**
 * Ngôn ngữ audio/phụ đề sẽ phát cho khách. Hiện hệ thống chỉ thu vi/en:
 * - UI tiếng Anh và có bản thu `en` → dùng `en`.
 * - UI tiếng Việt → luôn `vi` (không tự thay bằng tiếng Anh theo AC-08).
 * - Các ngôn ngữ khác (fr/zh/ko/ja) → ưu tiên `vi` (ngôn ngữ gốc), thiếu `vi` thì dùng `en` nếu có.
 * Dùng để chọn track audio + phụ đề WebVTT đúng, và để báo khách khi đang nghe ngôn ngữ khác UI.
 */
export function resolveAudioLocale(
  audio: AudioTrackMap | null | undefined,
  locale: string,
): AudioTrackLocale {
  const hasVi = hasAudioUrl(audio?.vi);
  const hasEn = hasAudioUrl(audio?.en);
  if (locale === 'en' && hasEn) return 'en';
  if (locale !== 'vi' && !hasVi && hasEn) return 'en';
  return 'vi';
}

/** Danh sách ngôn ngữ bản thu sẵn có (có URL hợp lệ), theo thứ tự ưu tiên vi rồi en. */
export function availableAudioLocales<T>(audio: AudioTrackMap<T> | null | undefined): AudioTrackLocale[] {
  const locales: AudioTrackLocale[] = [];
  if (hasAudioUrl(audio?.vi)) locales.push('vi');
  if (hasAudioUrl(audio?.en)) locales.push('en');
  return locales;
}

/**
 * Chọn bản thu thực tế và ngôn ngữ của nó:
 * - Nếu khách chủ động chọn bản thu (`preferred`) và bản đó sẵn có → dùng bản đó.
 * - Ngược lại chọn theo `resolveAudioLocale` (riêng `vi` không tự lấy bản `en`).
 */
export function selectAudioTrack<T>(
  audio: AudioTrackMap<T> | null | undefined,
  locale: string,
  preferred?: AudioTrackLocale | null,
): { track: T | null; trackLocale: AudioTrackLocale } {
  if (preferred && hasAudioUrl(audio?.[preferred])) {
    return { track: audio![preferred]!, trackLocale: preferred };
  }
  const trackLocale = resolveAudioLocale(audio, locale);
  const candidate = audio?.[trackLocale] ?? null;
  return { track: hasAudioUrl(candidate) ? candidate : null, trackLocale };
}

function nonEmptyText(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/**
 * Thuyết minh kèm ngôn ngữ thực tế và cờ dự phòng:
 * - Ưu tiên bản dịch đúng `locale` (và track `audio.en.transcript` khi `locale === 'en'`).
 * - Thiếu thì dùng lời audio tiếng Việt → bản tiếng Việt → (với ngôn ngữ khác `vi`) bản tiếng Anh.
 */
export function resolveLocalizedTranscript(
  exhibit: {
    transcript?: string | null;
    i18n?: Partial<Record<string, LocalizedCopy>>;
    audio?: { vi: { transcript: string | null } | null; en?: { transcript: string | null } | null } | null;
  },
  locale: string,
): { text: string | null; locale: string | null; isFallback: boolean } {
  const direct = nonEmptyText(exhibit.i18n?.[locale]?.transcript)
    ?? (locale === 'en' ? nonEmptyText(exhibit.audio?.en?.transcript) : null);
  if (direct) return { text: direct, locale, isFallback: false };

  const viText = nonEmptyText(exhibit.audio?.vi?.transcript)
    ?? (exhibit.i18n ? nonEmptyText(exhibit.i18n.vi?.transcript) : nonEmptyText(exhibit.transcript));
  if (viText) return { text: viText, locale: 'vi', isFallback: locale !== 'vi' };

  if (locale !== 'vi') {
    const enText = nonEmptyText(exhibit.audio?.en?.transcript) ?? nonEmptyText(exhibit.i18n?.en?.transcript);
    if (enText) return { text: enText, locale: 'en', isFallback: locale !== 'en' };
  }
  return { text: null, locale: null, isFallback: false };
}

/** Thuyết minh theo ngôn ngữ; thiếu thì dùng lời của audio tiếng Việt, rồi bản tiếng Việt. */
export function localizedTranscript(
  exhibit: {
    transcript?: string | null;
    i18n?: Partial<Record<string, LocalizedCopy>>;
    audio?: { vi: { transcript: string | null } | null; en?: { transcript: string | null } | null } | null;
  },
  locale: string,
): string | null {
  return resolveLocalizedTranscript(exhibit, locale).text;
}

/** Alt text ảnh theo ngôn ngữ; thiếu thì tiếng Việt, rồi tên hiện vật. */
export function localizedAltText(altText: Partial<Record<string, string | null>>, locale: string, fallback: string): string {
  return altText[locale] || altText.vi || fallback;
}

/** Tên hiện vật đã có bản dịch cho ngôn ngữ này chưa; tiếng Việt là ngôn ngữ gốc nên luôn có. */
export function hasTranslation(exhibit: { i18n?: Partial<Record<string, LocalizedCopy>> }, locale: string): boolean {
  return locale === 'vi' || !!exhibit.i18n?.[locale]?.name;
}

/** Tên và mô tả phòng theo ngôn ngữ; thiếu thì giữ tiếng Việt. Không có gì để thay thì trả đúng object cũ. */
export function localizeRoom<T extends { name: string; description: string | null; i18n?: Partial<Record<string, { name: string | null; description: string | null }>> }>(
  room: T,
  locale: string,
): T {
  const copy = locale === 'vi' ? undefined : room.i18n?.[locale];
  if (!copy) return room;
  return { ...room, name: copy.name || room.name, description: copy.description || room.description };
}
