import type { AppLocale } from '@/core/i18n/locales';
import type { PublicRoomExhibitPayload, RoomCopy } from '@/features/scene3d/museumTypes';

type LocalizableRoom = {
  name: string;
  description: string | null;
  i18n?: Partial<Record<AppLocale, RoomCopy>>;
};

function publishedText(value: string | null | undefined): string | undefined {
  return value?.trim() ? value : undefined;
}

export function localizeRoom<T extends LocalizableRoom>(room: T, locale: AppLocale): T {
  const copy = room.i18n?.[locale];
  if (locale === 'vi' || !copy) return room;

  const name = publishedText(copy.name) ?? room.name;
  const description = publishedText(copy.description) ?? room.description;
  return name === room.name && description === room.description
    ? room
    : { ...room, name, description };
}

export function localizeExhibit<T extends PublicRoomExhibitPayload>(exhibit: T, locale: AppLocale): T {
  return localizeRoom(exhibit, locale);
}

export function resolveTranscript(
  exhibit: PublicRoomExhibitPayload,
  locale: AppLocale,
): { text: string | null; locale: AppLocale | null } {
  const translation = publishedText(exhibit.i18n?.[locale]?.transcript);
  if (translation) return { text: translation, locale };

  const source = publishedText(exhibit.audio?.vi?.transcript)
    ?? publishedText(exhibit.i18n?.vi?.transcript);
  if (source) return { text: source, locale: 'vi' };

  // Older cached DTOs omitted both transcript fields. The current API's top-level
  // value can already be an English fallback, so honor its explicit language map.
  const legacy = exhibit.i18n?.vi?.transcript === undefined && exhibit.i18n?.en?.transcript === undefined
    ? publishedText(exhibit.transcript)
    : undefined;
  if (!legacy) return { text: null, locale: null };

  // The cached English track still identifies a matching top-level fallback.
  if (legacy.trim() === exhibit.audio?.en?.transcript?.trim()) {
    return locale === 'en' ? { text: legacy, locale: 'en' } : { text: null, locale: null };
  }
  return { text: legacy, locale: 'vi' };
}

export function hasExhibitTranslation(exhibit: PublicRoomExhibitPayload, locale: AppLocale): boolean {
  if (locale === 'vi') return true;
  const copy = exhibit.i18n?.[locale];
  return Boolean(publishedText(copy?.name) &&
    (publishedText(copy?.description) || !publishedText(exhibit.description)));
}
