import { responsiveFields } from '@/shared/components/media/responsive-image';
import type { RoomDetail } from '@/validations/roomSchema';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { isDisplayOutsideRoom } from './isDisplayOutsideRoom';
import { localizedAltText, localizeExhibit, resolveLocalizedTranscript, selectAudioTrack } from './localizeExhibit';
import { collectMediaCredits } from './mediaCredits';
import { snapDisplaysToSlots } from './gallerySlots';

/** Backend coordinates anchor the existing display group, in metres / Y up. */
export function mapRoomDisplays<Room extends Pick<RoomDetail, 'id' | 'exhibits'>>(room: Room, locale = 'vi'): MuseumDisplay[] {
  const exhibits = [...room.exhibits].sort((left, right) =>
    left.displayOrder - right.displayOrder || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  const hasModels = exhibits.some(exhibit => exhibit.model);
  const columns = hasModels ? Math.min(4, Math.ceil(Math.sqrt(exhibits.length))) : Math.ceil(Math.sqrt(exhibits.length));
  const rows = Math.ceil(exhibits.length / columns);
  // Tọa độ khớp bục (lệch ≤ 5 cm) được đưa về đúng tâm bục; phòng legacy giữ nguyên.
  return snapDisplaysToSlots(exhibits.map((source, index) => {
    const exhibit = localizeExhibit(source, locale);
    const { track: audio, trackLocale: audioLocale } = selectAudioTrack(exhibit.audio, locale);
    const transcriptInfo = resolveLocalizedTranscript(exhibit, locale);
    const display: MuseumDisplay = {
      id: exhibit.id,
      revisionId: exhibit.revisionId,
      roomId: room.id,
      rotation: exhibit.rotation && [exhibit.rotation.x, exhibit.rotation.y, exhibit.rotation.z],
      title: exhibit.name,
      description: exhibit.description,
      transcript: transcriptInfo.text,
      transcriptIsOriginal: transcriptInfo.isFallback,
      transcriptLocale: transcriptInfo.locale,
      audioTracks: exhibit.audio,
      audio,
      audioLocale,
      displayLocale: locale,
      ...(exhibit.image ? { imageId: exhibit.image.id, image: {
        url: exhibit.image.url, alt: localizedAltText(exhibit.image.altText, locale, exhibit.name), ...responsiveFields(exhibit.image),
      } } : {}),
      hotspots: [...exhibit.hotspots].sort((left, right) => left.displayOrder - right.displayOrder
        || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
        .map(({ id, label, body, positionX, positionY, positionZ }) => ({ id, label, body, position: [positionX, positionY, positionZ] })),
      position: exhibit.positionX !== undefined && exhibit.positionY !== undefined && exhibit.positionZ !== undefined
        ? [exhibit.positionX, exhibit.positionY, exhibit.positionZ]
        : hasModels ? [((index % columns) - (columns - 1) / 2) * 3.6, 0, (Math.floor(index / columns) - (rows - 1) / 2) * 3.6]
        : [columns === 1 ? 0 : -5.3 + (index % columns) * 10.6 / (columns - 1), 0,
          rows === 1 ? 0 : -5.1 + Math.floor(index / columns) * 10.2 / (rows - 1)],
      shape: exhibit.placeholderShape === 'box' ? 'cube' : exhibit.placeholderShape,
      color: exhibit.placeholderColor,
      ...(exhibit.model ? { model: exhibit.model } : {}),
      credits: collectMediaCredits(exhibit),
    };
    return { ...display, isOutsideRoom: isDisplayOutsideRoom(display) };
  }));
}
