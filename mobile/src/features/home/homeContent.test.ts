import { detail, exhibit, firstRoom, image, rooms, secondRoom, track } from './homeFixtures';
import { selectHomeContent } from './homeContent';

it('preserves API room order and selects three exhibits with a stable tie-break', () => {
  const exhibits = Object.freeze([...detail.exhibits]);
  const selected = selectHomeContent(Object.freeze([...rooms]), { ...detail, exhibits });
  expect(selected.rooms).toEqual([firstRoom, secondRoom]);
  expect(selected.firstRoom).toBe(firstRoom);
  expect(selected.featured.map((item) => item.exhibit.id)).toEqual(['a', 'c', 'b']);
  expect(selected.featured.every((item) => item.roomSlug === firstRoom.slug)).toBe(true);
  expect(selected.hero?.exhibit.id).toBe('c');
  expect(selected.audio?.exhibit.id).toBe('b');
  expect(exhibits.map((item) => item.id)).toEqual(['b', 'c', 'a', 'd']);
});

it('ignores detail when there is no first room or its identity differs', () => {
  for (const [list, roomDetail] of [
    [undefined, detail], [[], detail], [rooms, { ...detail, ...secondRoom }],
    [rooms, { ...detail, id: secondRoom.id }], [rooms, { ...detail, slug: secondRoom.slug }],
  ] as const) {
    expect(selectHomeContent(list, roomDetail)).toMatchObject({ featured: [], hero: undefined, audio: undefined });
  }
});

it('ignores blank media and does not scan beyond the first three exhibits', () => {
  const blank = { ...track, audio: { ...track.audio, url: '  ' } };
  const exhibits = [
    exhibit('a', 0, { image: null, audio: { vi: blank, en: null } }),
    exhibit('b', 1, { image: { ...image, url: ' ' } }),
    exhibit('c', 2),
    exhibit('d', 3, { image, audio: { vi: track, en: null } }),
  ];
  expect(selectHomeContent(rooms, { ...detail, exhibits })).toMatchObject({ hero: undefined, audio: undefined });
  const english = exhibit('en', 0, { audio: { vi: blank, en: track } });
  expect(selectHomeContent(rooms, { ...detail, exhibits: [english] }).audio?.exhibit).toBe(english);
});
