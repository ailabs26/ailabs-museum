import { resolveAltText } from './exhibit-detail';
import { hasExhibitTranslation, localizeExhibit, localizeRoom, resolveTranscript } from './localizeContent';
import type { AppLocale } from '@/core/i18n/locales';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

const translations = Object.freeze({
  vi: { name: 'Bản tiếng Việt trong map', description: 'Mô tả trong map' },
  en: { name: 'Drum', description: 'Bronze' },
  fr: { name: 'Tambour', description: null },
  zh: { name: '鼓', description: '青铜' },
  ko: { name: '  ', description: '청동' },
  ja: { name: '太鼓', description: '青銅' },
});
const exhibit = Object.freeze({
  id: 'exhibit', roomId: 'room', displayOrder: 0, name: 'Trống', description: 'Đồng',
  placeholderShape: 'box', placeholderColor: '#fff', positionX: 1, positionY: 2, positionZ: 3,
  rotation: Object.freeze({ x: 0, y: 1, z: 0 }), model: null, i18n: translations,
} satisfies PublicRoomExhibitPayload);

describe('localizeContent', () => {
  it.each<[AppLocale, string, string, boolean]>([
    ['vi', 'Trống', 'Đồng', true],
    ['en', 'Drum', 'Bronze', true],
    ['fr', 'Tambour', 'Đồng', false],
    ['zh', '鼓', '青铜', true],
    ['ko', 'Trống', '청동', false],
    ['ja', '太鼓', '青銅', true],
  ])('uses published %s copy with per-field fallback', (locale, name, description, translated) => {
    const localized = localizeExhibit(exhibit, locale);
    expect(localized).toEqual({ ...exhibit, name, description });
    expect(localized.rotation).toBe(exhibit.rotation);
    expect(localized.i18n).toBe(translations);
    expect(exhibit.name).toBe('Trống');
    expect(hasExhibitTranslation(exhibit, locale)).toBe(translated);
  });

  it('keeps source identity for legacy, blank or unchanged copy', () => {
    const legacy = Object.freeze({ ...exhibit, i18n: undefined });
    expect(localizeExhibit(exhibit, 'vi')).toBe(exhibit);
    expect(localizeExhibit(legacy, 'en')).toBe(legacy);
    expect(hasExhibitTranslation(legacy, 'en')).toBe(false);

    const room = Object.freeze({ id: 'room', name: 'Trống', description: null, i18n: translations });
    expect(localizeRoom(room, 'fr')).toEqual({ ...room, name: 'Tambour' });
    expect(localizeRoom(room, 'vi')).toBe(room);
    const unchanged = Object.freeze({
      ...room, i18n: { en: { name: 'Trống', description: '  ' } },
    });
    expect(localizeRoom(unchanged, 'en')).toBe(unchanged);
  });

  it('selects transcript and language independently of the available tracks', () => {
    const track = { audio: { url: 'https://cdn.example/audio.mp3', mimeType: 'audio/mpeg' }, subtitle: null };
    const withAudio = {
      ...exhibit,
      i18n: {
        vi: { ...translations.vi, transcript: 'Bản gốc' },
        en: { ...translations.en, transcript: 'English transcript' },
        fr: { ...translations.fr, transcript: '  ' },
      },
      audio: { vi: { ...track, transcript: 'Lời thoại' }, en: { ...track, transcript: 'English track' } },
      transcript: 'Bản nguồn',
    };
    expect(resolveTranscript(withAudio, 'en')).toEqual({ text: 'English transcript', locale: 'en' });
    expect(resolveTranscript(withAudio, 'fr')).toEqual({ text: 'Lời thoại', locale: 'vi' });
    expect(resolveTranscript({ ...withAudio, audio: { ...withAudio.audio, vi: null } }, 'fr'))
      .toEqual({ text: 'Bản gốc', locale: 'vi' });
    const englishOnly = {
      ...withAudio,
      i18n: { ...withAudio.i18n, vi: { ...translations.vi, transcript: null } },
      audio: { ...withAudio.audio, vi: null },
      transcript: 'English transcript',
    };
    expect(resolveTranscript(englishOnly, 'en')).toEqual({ text: 'English transcript', locale: 'en' });
    expect(resolveTranscript(englishOnly, 'fr')).toEqual({ text: null, locale: null });
    expect(resolveTranscript({ ...exhibit, i18n: undefined, transcript: 'Bản nguồn' }, 'ja'))
      .toEqual({ text: 'Bản nguồn', locale: 'vi' });
    expect(resolveTranscript({ ...exhibit, transcript: ' ', audio: { ...withAudio.audio, vi: null } }, 'ja'))
      .toEqual({ text: null, locale: null });
  });

  it('recognizes an English transcript retained in a legacy cached audio track', () => {
    const legacy = {
      ...exhibit,
      transcript: 'English transcript',
      audio: {
        vi: null,
        en: {
          audio: { url: 'https://cdn.example/audio.mp3', mimeType: 'audio/mpeg' },
          subtitle: null,
          transcript: 'English transcript',
        },
      },
    };
    expect(resolveTranscript(legacy, 'en')).toEqual({ text: 'English transcript', locale: 'en' });
    expect(resolveTranscript(legacy, 'fr')).toEqual({ text: null, locale: null });
  });
});

describe('resolveAltText', () => {
  const image = {
    id: 'image', url: 'https://cdn.example/drum.jpg', mimeType: 'image/jpeg',
    altText: { vi: 'Ảnh trống', en: 'Drum photo' }, localizedAltText: 'Unverified',
  };

  it('uses labeled alt copy and preserves the default VI call', () => {
    expect(resolveAltText(image)).toBe('Ảnh trống');
    expect(resolveAltText(image, 'en')).toBe('Drum photo');
    expect(resolveAltText(image, 'fr', 'Tambour')).toBe('Ảnh trống');
    expect(resolveAltText({ ...image, altText: { vi: ' ', en: 'Drum photo' } }, 'fr', 'Tambour'))
      .toBe('Drum photo');
  });

  it('uses the supplied exhibit name when alt copy is missing', () => {
    expect(resolveAltText({ ...image, altText: undefined }, 'fr', 'Tambour')).toBe('Tambour');
    expect(resolveAltText({ ...image, altText: undefined })).toBe('');
    expect(resolveAltText(null)).toBe('');
  });
});
