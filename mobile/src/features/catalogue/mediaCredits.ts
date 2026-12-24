import type { Translator } from '@/core/i18n/I18nProvider';
import type { MediaRights } from '@/features/scene3d/glbSchema';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

export interface MediaCredit { label: string; author: string; source: string; license: string }

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Ghi công cho mọi media công khai của hiện vật (mô hình, ảnh, bản thu, phụ đề); bỏ mục không có thông tin. */
export function collectMediaCredits(exhibit: PublicRoomExhibitPayload, t: Translator): MediaCredit[] {
  const sources: { label: string; rights?: Partial<MediaRights> | null }[] = [
    { label: t('ui.credits.model', 'Mô hình 3D'), rights: exhibit.model?.rights },
    { label: t('ui.credits.image', 'Hình ảnh'), rights: exhibit.image?.rights },
    { label: t('ui.credits.audio-vi', 'Thuyết minh tiếng Việt'), rights: exhibit.audio?.vi?.audio.rights },
    { label: t('ui.credits.subtitle-vi', 'Phụ đề tiếng Việt'), rights: exhibit.audio?.vi?.subtitle?.rights },
    { label: t('ui.credits.audio-en', 'Thuyết minh tiếng Anh'), rights: exhibit.audio?.en?.audio.rights },
    { label: t('ui.credits.subtitle-en', 'Phụ đề tiếng Anh'), rights: exhibit.audio?.en?.subtitle?.rights },
  ];
  return sources.flatMap(({ label, rights }) => {
    const credit = { label, author: text(rights?.author), source: text(rights?.source), license: text(rights?.license) };
    return credit.author || credit.source || credit.license ? [credit] : [];
  });
}
