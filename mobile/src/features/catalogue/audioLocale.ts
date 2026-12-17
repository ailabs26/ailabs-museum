import type { AppLocale } from '@/core/i18n/locales';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

export type AudioTrackLocale = 'vi' | 'en';

/**
 * Bản thu mở sẵn khi khách chưa tự chọn trên trang: bản đang nghe dở của chính hiện vật này (`listening`)
 * nếu còn, sau đó theo ngôn ngữ app.
 */
export function resolveAudioTrackLocale(
  audio: PublicRoomExhibitPayload['audio'],
  appLocale: AppLocale,
  listening: string | null = null,
): AudioTrackLocale | null {
  if ((listening === 'vi' || listening === 'en') && audio?.[listening]) return listening;
  if (appLocale === 'en' && audio?.en) return 'en';
  if (audio?.vi) return 'vi';
  return audio?.en ? 'en' : null;
}
