import { parseExhibitQr } from './parseExhibitQr';

const ID = '3f2b8c1e-9a4d-4f6b-8e2a-1c5d7e9f0a3b';

describe('parseExhibitQr', () => {
  it.each([
    [ID, { kind: 'exhibit', exhibitId: ID }],
    [`  ${ID.toUpperCase()}  `, { kind: 'exhibit', exhibitId: ID }],
    [`https://museum.example/e/${ID}`, { kind: 'exhibit', exhibitId: ID }],
    [`https://museum.example/visit/e/${ID}#top`, { kind: 'exhibit', exhibitId: ID }],
    [`https://museum.example/exhibit/${ID}?slug=phong-gom`, { kind: 'exhibit', exhibitId: ID, roomSlug: 'phong-gom' }],
    [`auramuseum://exhibit/${ID}?slug=phong-gom`, { kind: 'exhibit', exhibitId: ID, roomSlug: 'phong-gom' }],
    [`auramuseum://exhibit/${ID}?roomSlug=phong-gom&utm=qr`, { kind: 'exhibit', exhibitId: ID, roomSlug: 'phong-gom' }],
    [`AURAMUSEUM://e/${ID}`, { kind: 'exhibit', exhibitId: ID }],
    ['auramuseum://room/phong-gom', { kind: 'room', slug: 'phong-gom' }],
    [`https://museum.example/room/phong-gom?exhibitId=${ID}`, { kind: 'room', slug: 'phong-gom', exhibitId: ID }],
    [`https://museum.example/collection/phong-gom/exhibits/${ID}`, { kind: 'exhibit', exhibitId: ID, roomSlug: 'phong-gom' }],
    ['https://museum.example/posts/gom-co?utm=qr', { kind: 'post', slug: 'gom-co' }],
    ['auramuseum://posts/gom-co', { kind: 'post', slug: 'gom-co' }],
  ])('reads %s', (raw, expected) => {
    expect(parseExhibitQr(raw)).toEqual(expected);
  });

  it('ignores an invalid room hint on an exhibit link instead of rejecting the exhibit', () => {
    expect(parseExhibitQr(`auramuseum://exhibit/${ID}?slug=Not%20A%20Slug`)).toEqual({ kind: 'exhibit', exhibitId: ID });
  });

  it.each([
    '',
    '   ',
    'xin chào',
    'not-a-uuid',
    `ftp://museum.example/e/${ID}`,
    `javascript:alert(1)//e/${ID}`,
    'https://museum.example/e/not-a-uuid',
    'https://museum.example/room/Search',
    'https://museum.example/room/search',
    'https://museum.example/about',
    'https://museum.example/posts/Gốm cổ',
    'https://museum.example/collection/phong-gom/exhibits/abc',
    'https://museum.example/e/%E0%A4%A',
    `https://museum.example/e/${ID}`.padEnd(3000, 'x'),
  ])('rejects %s', (raw) => {
    expect(parseExhibitQr(raw)).toEqual({ kind: 'invalid' });
  });
});
