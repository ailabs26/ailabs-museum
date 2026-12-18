import { expect, it } from 'vitest';
import { roomDetailSchema } from '@/validations/roomSchema';
import { publicRoomWithMediaResponse } from '../../tests/fixtures/publicRoomWithMedia';
import { mapRoomDisplays } from './mapRoomDisplays';

it('maps only the Vietnamese track and transcript, never an English fallback', () => {
  const room = roomDetailSchema.parse(structuredClone(publicRoomWithMediaResponse.data));
  const display = mapRoomDisplays(room)[0];
  expect(display.audio?.audio.url).toContain('/98d6467e-');
  expect(display.audioLocale).toBe('vi');
  expect(display.transcriptIsOriginal).toBe(false);
  room.exhibits[0].audio!.vi = null;
  room.exhibits[0].i18n!.vi.transcript = null;
  room.exhibits[0].transcript = 'English legacy text';
  expect(mapRoomDisplays(room)[0].audio).toBeNull();
  expect(mapRoomDisplays(room)[0].transcript).toBeNull();
});

it('selects English audio, subtitles and transcript in 3D tour when locale is en', () => {
  const room = roomDetailSchema.parse(structuredClone(publicRoomWithMediaResponse.data));
  const display = mapRoomDisplays(room, 'en')[0];
  expect(display.audio?.audio.url).toContain('/3d6c8cb8-');
  expect(display.audio?.subtitle?.url).toContain('/d4faebe3-');
  expect(display.audioLocale).toBe('en');
  expect(display.transcript).toBe('Narration');
  expect(display.transcriptIsOriginal).toBe(false);
  expect(display.audioTracks?.vi?.audio.url).toContain('/98d6467e-');
  expect(display.audioTracks?.en?.audio.url).toContain('/3d6c8cb8-');
});

it('uses optional locale transcript or flags fallback and preserves audio tracks for switching', () => {
  const room = roomDetailSchema.parse(structuredClone(publicRoomWithMediaResponse.data));
  const frFallback = mapRoomDisplays(room, 'fr')[0];
  expect(frFallback.audioLocale).toBe('vi');
  expect(frFallback.displayLocale).toBe('fr');
  expect(frFallback.transcript).toBe('Thuyết minh');
  expect(frFallback.transcriptIsOriginal).toBe(true);

  room.exhibits[0].i18n!.fr = { name: 'Vase', description: 'Desc', transcript: 'Narration française' };
  room.exhibits[0].audio!.vi = null;
  const frTranslated = mapRoomDisplays(room, 'fr')[0];
  expect(frTranslated.transcript).toBe('Narration française');
  expect(frTranslated.transcriptIsOriginal).toBe(false);
  expect(frTranslated.audio?.audio.url).toContain('/3d6c8cb8-');
  expect(frTranslated.audioLocale).toBe('en');
});
