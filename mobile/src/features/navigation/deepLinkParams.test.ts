import { parseExhibitId, parseExhibitIntent, parseRoomIntent, parseRoomSlug } from './deepLinkParams';

const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const hotspot = '11111111-2222-4333-8444-555555555555';

it.each(['search', '../ceramics', 'a/b', 'a%2Fb', 'a?b', 'a#b', 'A', 'a--b', ' a', 'a\n', 'a'.repeat(121), ['ceramics']].map((value) => [value]))(
  'rejects a room slug outside the public route contract (%j)',
  (slug) => expect(parseRoomSlug(slug)).toBeUndefined(),
);

it('normalizes UUIDs and rejects arrays, whitespace and non-UUIDs', () => {
  expect(parseExhibitId(id.toUpperCase())).toBe(id);
  for (const invalid of [id + '\n', [id], 'ceramics', null]) expect(parseExhibitId(invalid)).toBeUndefined();
});

it('performs lookup only when both slug parameters are absent', () => {
  expect(parseExhibitIntent({ exhibitId: id, revisionId: hotspot })).toEqual({ kind: 'lookup', exhibitId: id });
  expect(parseExhibitIntent({ exhibitId: id, slug: '' })).toEqual({ kind: 'invalid' });
  expect(parseExhibitIntent({ exhibitId: id, slug: ['ceramics'] })).toEqual({ kind: 'invalid' });
  expect(parseExhibitIntent({ exhibitId: id, slug: 'ceramics', roomSlug: 'history' })).toEqual({ kind: 'invalid' });
  expect(parseExhibitIntent({ exhibitId: id, slug: 'ceramics', roomSlug: null })).toEqual({ kind: 'invalid' });
  for (const slugs of [{ roomSlug: 'ceramics' }, { slug: 'ceramics', roomSlug: 'ceramics' }]) {
    expect(parseExhibitIntent({ exhibitId: id, ...slugs })).toEqual({ kind: 'explicit', exhibitId: id, slug: 'ceramics' });
  }
});

it('omits an invalid room target but keeps the valid subset', () => {
  expect(parseRoomIntent({ slug: ['ceramics'] })).toEqual({ kind: 'invalid' });
  expect(parseRoomIntent({ slug: 'ceramics', hotspotId: hotspot })).toEqual({
    kind: 'valid', slug: 'ceramics', invalidTarget: true,
  });
  expect(parseRoomIntent({ slug: 'ceramics', exhibitId: id, hotspotId: [hotspot] })).toEqual({
    kind: 'valid', slug: 'ceramics', exhibitId: id, invalidTarget: true,
  });
  expect(parseRoomIntent({ slug: 'ceramics', exhibitId: id, hotspotId: hotspot })).toEqual({
    kind: 'valid', slug: 'ceramics', exhibitId: id, hotspotId: hotspot, invalidTarget: false,
  });
});
