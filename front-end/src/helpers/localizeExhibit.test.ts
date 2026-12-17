import { describe, expect, it } from 'vitest';
import { availableAudioLocales, hasTranslation, localizedAltText, localizedTranscript, localizeExhibit, localizeRoom, resolveAudioLocale, resolveLocalizedTranscript, selectAudioTrack } from './localizeExhibit';

const exhibit = {
  name: 'Trống đồng', description: 'Mô tả',
  i18n: { vi: { name: 'Trống đồng', description: 'Mô tả' }, en: { name: 'Bronze drum', description: null } },
};

describe('localizeExhibit', () => {
  it('en dùng bản tiếng Anh, trường trống giữ nội dung gốc; ngôn ngữ khác hoặc không có i18n giữ nguyên', () => {
    expect(localizeExhibit(exhibit, 'en')).toMatchObject({ name: 'Bronze drum', description: 'Mô tả' });
    expect(localizeExhibit(exhibit, 'vi')).toBe(exhibit);
    expect(localizeExhibit(exhibit, 'ja')).toBe(exhibit);
    const plain = { name: 'A', description: 'B' };
    expect(localizeExhibit(plain, 'en')).toBe(plain);
  });

  it('ngôn ngữ mới: dùng bản dịch, ô trống về nội dung gốc; hotspot dịch riêng từng mục', () => {
    const translated = {
      ...exhibit,
      i18n: { ...exhibit.i18n, ko: { name: '청동 북', description: '' } },
      hotspots: [
        { label: 'Mặt', body: 'Thân', i18n: { ko: { label: '면', body: null } } },
        { label: 'Quai', body: 'Mô tả quai' },
      ],
    };
    const result = localizeExhibit(translated, 'ko');
    expect(result).toMatchObject({ name: '청동 북', description: 'Mô tả' });
    expect(result.hotspots.map(({ label, body }) => [label, body])).toEqual([['면', 'Thân'], ['Quai', 'Mô tả quai']]);
  });

  it('chỉ hotspot có bản dịch vẫn được áp dụng', () => {
    const onlyHotspot = { name: 'A', description: 'B', hotspots: [{ label: 'Mặt', body: 'Thân', i18n: { ja: { label: '面', body: '胴' } } }] };
    expect(localizeExhibit(onlyHotspot, 'ja').hotspots[0]).toMatchObject({ label: '面', body: '胴' });
    expect(localizeExhibit(onlyHotspot, 'fr')).toBe(onlyHotspot);
  });
});

describe('localizedTranscript', () => {
  const copy = { name: null, description: null };
  it('bản dịch → lời của audio tiếng Việt → bản tiếng Việt → dữ liệu cũ', () => {
    const i18n = { vi: { ...copy, transcript: 'Việt' }, ko: { ...copy, transcript: '한국어' } };
    expect(localizedTranscript({ i18n, audio: { vi: { transcript: 'Audio' } } }, 'ko')).toBe('한국어');
    expect(localizedTranscript({ i18n, audio: { vi: { transcript: 'Audio' } } }, 'ja')).toBe('Audio');
    expect(localizedTranscript({ i18n }, 'ja')).toBe('Việt');
    expect(localizedTranscript({ transcript: 'Cũ' }, 'ja')).toBe('Cũ');
    expect(localizedTranscript({}, 'ja')).toBeNull();
  });

  it('resolveLocalizedTranscript ưu tiên đúng ngôn ngữ, không tự đổi tiếng Việt sang tiếng Anh nhưng fallback cho ngôn ngữ khác', () => {
    const enOnly = {
      i18n: { vi: { ...copy, transcript: null }, en: { ...copy, transcript: 'English story' } },
      audio: { vi: null, en: { transcript: 'English story' } },
    };
    expect(resolveLocalizedTranscript(enOnly, 'en')).toEqual({ text: 'English story', locale: 'en', isFallback: false });
    expect(resolveLocalizedTranscript(enOnly, 'vi')).toEqual({ text: null, locale: null, isFallback: false });
    expect(resolveLocalizedTranscript(enOnly, 'fr')).toEqual({ text: 'English story', locale: 'en', isFallback: true });
    expect(resolveLocalizedTranscript({ i18n: { vi: { ...copy, transcript: 'Bản Việt' } } }, 'fr'))
      .toEqual({ text: 'Bản Việt', locale: 'vi', isFallback: true });
  });
});

describe('resolveAudioLocale', () => {
  const both = { vi: {}, en: {} };
  it('UI tiếng Anh + có bản en → en', () => {
    expect(resolveAudioLocale(both, 'en')).toBe('en');
  });
  it('UI tiếng Anh nhưng thiếu bản en → vi', () => {
    expect(resolveAudioLocale({ vi: {}, en: null }, 'en')).toBe('vi');
  });
  it('fr/zh/ko/ja và vi đều về vi (ngôn ngữ gốc)', () => {
    for (const locale of ['vi', 'fr', 'zh', 'ko', 'ja']) expect(resolveAudioLocale(both, locale)).toBe('vi');
  });
  it('không có audio → vi', () => {
    expect(resolveAudioLocale(null, 'en')).toBe('vi');
    expect(resolveAudioLocale(undefined, 'ko')).toBe('vi');
  });
  it('chỉ có bản en: vi không tự fallback, ngôn ngữ khác (fr/zh/ko/ja) dùng bản en', () => {
    const enOnly = { vi: null, en: { audio: { url: 'https://cdn/en.mp3' } } };
    expect(resolveAudioLocale(enOnly, 'vi')).toBe('vi');
    expect(resolveAudioLocale(enOnly, 'fr')).toBe('en');
    expect(resolveAudioLocale(enOnly, 'ja')).toBe('en');
  });
  it('availableAudioLocales và selectAudioTrack hỗ trợ chuyển bản thu thủ công', () => {
    const tracks = {
      vi: { audio: { url: 'https://cdn/vi.mp3' } },
      en: { audio: { url: 'https://cdn/en.mp3' } },
    };
    expect(availableAudioLocales(tracks)).toEqual(['vi', 'en']);
    expect(availableAudioLocales({ vi: tracks.vi, en: null })).toEqual(['vi']);
    expect(selectAudioTrack(tracks, 'fr')).toEqual({ track: tracks.vi, trackLocale: 'vi' });
    expect(selectAudioTrack(tracks, 'fr', 'en')).toEqual({ track: tracks.en, trackLocale: 'en' });
    expect(selectAudioTrack({ vi: tracks.vi, en: null }, 'fr', 'en')).toEqual({ track: tracks.vi, trackLocale: 'vi' });
  });
});

describe('localizedAltText và hasTranslation', () => {
  it('alt text: bản dịch → tiếng Việt → tên hiện vật', () => {
    expect(localizedAltText({ vi: 'Ảnh', ja: '写真' }, 'ja', 'Tên')).toBe('写真');
    expect(localizedAltText({ vi: 'Ảnh', ja: null }, 'ja', 'Tên')).toBe('Ảnh');
    expect(localizedAltText({ vi: null }, 'ja', 'Tên')).toBe('Tên');
  });

  it('tiếng Việt luôn coi là có; ngôn ngữ khác phải có tên đã dịch', () => {
    const i18n = { ko: { name: '북', description: null }, ja: { name: null, description: null } };
    expect(hasTranslation({}, 'vi')).toBe(true);
    expect(hasTranslation({ i18n }, 'ko')).toBe(true);
    expect(hasTranslation({ i18n }, 'ja')).toBe(false);
  });
});

describe('localizeRoom', () => {
  const room = { name: 'Phòng gốm', description: 'Mô tả', i18n: { ko: { name: '도자기실', description: null }, ja: { name: null, description: null } } };

  it('dùng bản dịch, ô thiếu giữ tiếng Việt; không có gì để thay thì trả đúng object cũ', () => {
    expect(localizeRoom(room, 'ko')).toMatchObject({ name: '도자기실', description: 'Mô tả' });
    expect(localizeRoom(room, 'ja')).toMatchObject({ name: 'Phòng gốm', description: 'Mô tả' });
    expect(localizeRoom(room, 'vi')).toBe(room);
    expect(localizeRoom(room, 'fr')).toBe(room);
  });
});
