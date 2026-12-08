import type { AppLocale } from '@/core/i18n/locales';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

export type AudioTrackLocale = 'vi' | 'en';

export function resolveAudioTrackLocale(
  audio: PublicRoomExhibitPayload['audio'],
  appLocale: AppLocale,
): AudioTrackLocale | null {
  if (appLocale === 'en' && audio?.en) return 'en';
  if (audio?.vi) return 'vi';
  return audio?.en ? 'en' : null;
}
