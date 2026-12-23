import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';
import { resolveAudioTrackLocale } from './audioLocale';

const track: PublicExhibitAudioTrack = {
  audio: { url: 'narration.mp3', mimeType: 'audio/mpeg' },
  subtitle: null,
  transcript: null,
};

it.each(['vi', 'fr', 'zh', 'ko', 'ja'] as const)('prefers VI for %s when both tracks exist', (locale) => {
  expect(resolveAudioTrackLocale({ vi: track, en: track }, locale)).toBe('vi');
});

it('prefers EN for EN when both tracks exist', () => {
  expect(resolveAudioTrackLocale({ vi: track, en: track }, 'en')).toBe('en');
});

it('falls back to the available track and returns null without audio', () => {
  expect(resolveAudioTrackLocale({ vi: null, en: track }, 'vi')).toBe('en');
  expect(resolveAudioTrackLocale({ vi: track, en: null }, 'en')).toBe('vi');
  expect(resolveAudioTrackLocale({ vi: null, en: null }, 'en')).toBeNull();
});

it('keeps the recording being heard over the app language, unless that track is gone', () => {
  expect(resolveAudioTrackLocale({ vi: track, en: track }, 'vi', 'en')).toBe('en');
  expect(resolveAudioTrackLocale({ vi: track, en: track }, 'en', 'vi')).toBe('vi');
  expect(resolveAudioTrackLocale({ vi: track, en: null }, 'vi', 'en')).toBe('vi');
  expect(resolveAudioTrackLocale({ vi: track, en: track }, 'en', null)).toBe('en');
});
