import { activeCueIndex, parseWebVtt } from './webvtt';

const SOURCE = '\uFEFFWEBVTT\r\n\r\nNOTE ghi chú\r\n\r\n1\r\n00:00:01.000 --> 00:00:03.500 align:start\r\n<v An>Xin <b>chào</b>\r\nbạn &amp; mọi người\r\n\r\n01:05,000 --> 01:07,000\r\nCâu hai\r\n\r\n00:09.000 --> 00:08.000\r\nngược giờ\r\n\r\n00:10.000 --> 00:11.000\r\n';

it('parses timed text and skips notes, tags and broken cues', () => {
  expect(parseWebVtt(SOURCE)).toEqual([
    { startMillis: 1000, endMillis: 3500, text: 'Xin chào bạn & mọi người' },
    { startMillis: 65_000, endMillis: 67_000, text: 'Câu hai' },
  ]);
  expect(parseWebVtt('không phải phụ đề')).toEqual([]);
});

it('finds the spoken cue and reports silence between cues', () => {
  const cues = parseWebVtt(SOURCE);
  expect([0, 1000, 3499, 3500, 66_000, 90_000].map((at) => activeCueIndex(cues, at))).toEqual([-1, 0, 0, -1, 1, -1]);
});
